import type {
  AutopsyMetrics,
  ChimeraAutopsySession,
  DefibrillationComparison,
  DiagnosticFinding,
  OrganNode,
  SynapseEdge,
  TelemetryFrame,
  TissueHealthClass,
} from '../../chimera-core/types';
import { computeNodeVisitHistogram } from '../../chimera-core/timelineStore';
import { getGalvanicPhysicsKernelSync } from '../../wasm/wasmBridge';
import type { ChaosScenarioDefinition, CircuitBreakerState } from './topologyModels';

export interface ChaosSimulationOptions {
  readonly seed?: number;
  readonly faultIntensity?: number; // 0..1
  readonly retryCount?: number; // 1..5
  readonly enableResilienceWards: boolean;
  readonly steps?: number;
}

export interface ChaosSimulationOutput {
  readonly session: ChimeraAutopsySession;
  readonly totalRequests: number;
  readonly totalUpstreamFailures: number;
  readonly availabilityPct: number;
  readonly circuitTripCount: number;
  readonly peakQueueBacklog: number;
}

/**
 * Deterministic Mulberry32 PRNG — guarantees identical outcomes for identical seeds.
 */
export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulateChaosRequiem(
  scenario: ChaosScenarioDefinition,
  options: ChaosSimulationOptions,
): ChaosSimulationOutput {
  const seed = options.seed ?? scenario.defaultSeed;
  const faultIntensity = Math.max(0, Math.min(1, options.faultIntensity ?? scenario.defaultFaultIntensity));
  const retryCount = Math.max(1, Math.min(6, Math.round(options.retryCount ?? scenario.defaultRetryCount)));
  const wards = Boolean(options.enableResilienceWards);
  const totalSteps = Math.max(40, Math.min(360, options.steps ?? 240));
  const rand = createMulberry32(seed);

  interface NodeRuntime {
    blueprint: ChaosScenarioDefinition['nodes'][number];
    backlog: number;
    peakBacklog: number;
    errorRateEma: number;
    circuit: CircuitBreakerState;
    cooldownRemaining: number;
  }

  const runtimes = new Map<string, NodeRuntime>();
  for (const nb of scenario.nodes) {
    runtimes.set(nb.id, {
      blueprint: nb,
      backlog: 0,
      peakBacklog: 0,
      errorRateEma: 0,
      circuit: 'CLOSED',
      cooldownRemaining: 0,
    });
  }

  const frames: TelemetryFrame[] = [];
  let totalRequests = 0;
  let totalUpstreamFailures = 0;
  let circuitTripCount = 0;
  let globalPeakBacklog = 0;

  const faultStartStep = Math.floor(totalSteps * 0.14);
  const faultEndStep = Math.floor(totalSteps * 0.86);

  for (let step = 0; step < totalSteps; step++) {
    const jitter = 0.88 + rand() * 0.24;
    const incomingBatch = Math.max(10, Math.round((scenario.ingressQps / 20) * jitter));
    totalRequests += incomingBatch;

    const inFaultWindow = step >= faultStartStep && step <= faultEndStep;
    const effectiveFault = inFaultWindow ? faultIntensity : faultIntensity * 0.05;

    let stepFailedRequests = 0;
    let activeNodeId = scenario.nodes[0].id;
    let activeEdgeId: string | undefined = scenario.edges[0]?.id;
    let eventKind: TelemetryFrame['eventKind'] = 'ENTER_NODE';
    let stepNote: string | undefined;

    for (const rt of runtimes.values()) {
      const nb = rt.blueprint;
      if (nb.isFaultTarget && inFaultWindow) {
        // Advance circuit breaker state machine when Resilience Wards are active
        if (wards) {
          if (rt.circuit === 'OPEN') {
            rt.cooldownRemaining--;
            if (rt.cooldownRemaining <= 0) {
              rt.circuit = 'HALF_OPEN';
            }
          } else if (rt.circuit === 'HALF_OPEN') {
            const probeFailProb = effectiveFault * 0.35;
            if (rand() < probeFailProb) {
              rt.circuit = 'OPEN';
              rt.cooldownRemaining = 14;
              circuitTripCount++;
              eventKind = 'CIRCUIT_TRIP';
              activeNodeId = nb.id;
            } else {
              rt.circuit = 'CLOSED';
              rt.errorRateEma *= 0.4;
            }
          } else if (rt.errorRateEma > 0.4) {
            rt.circuit = 'OPEN';
            rt.cooldownRemaining = 16;
            circuitTripCount++;
            eventKind = 'CIRCUIT_TRIP';
            activeNodeId = nb.id;
            stepNote = `Circuit Breaker tripped OPEN on ${nb.label}`;
          }
        }
      }
    }

    // Domain-specific physics of the 3 classic distributed outage archetypes
    if (scenario.faultPattern === 'cache-stampede') {
      const cacheRt = findTargetRuntime(runtimes);
      const dbRt = Array.from(runtimes.values()).find((r) => r.blueprint.kind === 'database') ?? cacheRt;

      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards) {
          // Singleflight request coalescing + Stale-While-Revalidate: only 1 leader query hits origin DB
          const singleflightMisses = 1;
          dbRt.backlog = Math.max(0, dbRt.backlog * 0.65 + singleflightMisses);
          cacheRt.errorRateEma = cacheRt.errorRateEma * 0.8 + 0.02;
          stepFailedRequests = rand() < 0.015 * effectiveFault ? 1 : 0;
          activeNodeId = cacheRt.blueprint.id;
        } else {
          // Unguarded stampede: 100% miss storm + retries slam primary database pool
          const amplifiedDbLoad = incomingBatch * (1 + (retryCount - 1) * effectiveFault);
          const dbStepCapacity = Math.max(8, dbRt.blueprint.capacityQps / 20);
          dbRt.backlog = Math.min(2500, dbRt.backlog * 0.88 + Math.max(0, amplifiedDbLoad - dbStepCapacity));
          const overloadRatio = Math.min(1, dbRt.backlog / (dbStepCapacity * 6));
          const dropFraction = Math.min(0.96, effectiveFault * (0.45 + 0.52 * overloadRatio));
          stepFailedRequests = Math.round(incomingBatch * dropFraction);
          dbRt.errorRateEma = dbRt.errorRateEma * 0.7 + dropFraction * 0.3;
          cacheRt.errorRateEma = dbRt.errorRateEma;
          activeNodeId = dbRt.blueprint.id;
          activeEdgeId = scenario.edges[scenario.edges.length - 1]?.id;
          if (overloadRatio > 0.75) eventKind = 'FATAL_SEIZURE';
        }
      } else {
        dbRt.backlog = Math.max(0, dbRt.backlog * 0.55);
      }
    } else if (scenario.faultPattern === 'cascading-retry') {
      const targetRt = findTargetRuntime(runtimes);
      const ingressRt = runtimes.get(scenario.nodes[0].id)!;

      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards && (targetRt.circuit === 'OPEN' || targetRt.errorRateEma > 0.4)) {
          // Fast-fail bulkhead fallback protects checkout orchestrator & gateway threads
          targetRt.backlog = Math.max(0, targetRt.backlog * 0.5);
          ingressRt.backlog = Math.max(0, ingressRt.backlog * 0.6);
          stepFailedRequests = Math.round(incomingBatch * 0.015 * effectiveFault);
          activeNodeId = targetRt.blueprint.id;
        } else if (wards) {
          // Initial detection window before circuit trips (< 3 steps)
          targetRt.errorRateEma = targetRt.errorRateEma * 0.45 + effectiveFault * 0.65;
          targetRt.backlog = Math.min(120, targetRt.backlog + incomingBatch * 0.25);
          stepFailedRequests = Math.round(incomingBatch * effectiveFault * 0.18);
          activeNodeId = targetRt.blueprint.id;
        } else {
          // Unguarded synchronous retry storm amplifies load by retryCount
          const amplifiedCalls = incomingBatch * (1 + retryCount * effectiveFault);
          const cap = Math.max(10, targetRt.blueprint.capacityQps / 20);
          targetRt.backlog = Math.min(3000, targetRt.backlog * 0.9 + Math.max(0, amplifiedCalls - cap));
          ingressRt.backlog = Math.min(2400, ingressRt.backlog * 0.88 + targetRt.backlog * 0.42);
          const saturation = Math.min(1, targetRt.backlog / (cap * 5));
          const failRate = Math.min(0.97, effectiveFault * (0.48 + 0.49 * saturation));
          targetRt.errorRateEma = failRate;
          ingressRt.errorRateEma = failRate * 0.9;
          stepFailedRequests = Math.round(incomingBatch * failRate);
          activeNodeId = saturation > 0.6 ? ingressRt.blueprint.id : targetRt.blueprint.id;
          activeEdgeId = scenario.edges[1]?.id ?? scenario.edges[0]?.id;
          if (saturation > 0.75) eventKind = 'FATAL_SEIZURE';
        }
      } else {
        targetRt.backlog = Math.max(0, targetRt.backlog * 0.55);
        ingressRt.backlog = Math.max(0, ingressRt.backlog * 0.55);
      }
    } else {
      // poison-backpressure
      const queueRt = findTargetRuntime(runtimes);
      const dlqRt = Array.from(runtimes.values()).find((r) => r.blueprint.isQuarantineVault) ?? queueRt;

      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards) {
          // Poison Quarantine isolates toxic message to Dead-Letter Crypt after 2 attempts + Token Bucket
          dlqRt.backlog = Math.min(80, dlqRt.backlog * 0.9 + 2);
          queueRt.backlog = Math.max(0, queueRt.backlog * 0.65 + incomingBatch * 0.04);
          queueRt.errorRateEma = 0.02 * effectiveFault;
          stepFailedRequests = Math.round(incomingBatch * 0.012 * effectiveFault);
          activeNodeId = dlqRt.blueprint.id;
        } else {
          // Head-of-line poison redelivery blocks consumer guild and overflows broker memory
          const blockedConsumers = incomingBatch * (0.55 + 0.45 * effectiveFault) * (retryCount * 0.5);
          queueRt.backlog = Math.min(3200, queueRt.backlog * 0.93 + blockedConsumers);
          const memPressure = Math.min(1, queueRt.backlog / 900);
          const failRate = Math.min(0.95, effectiveFault * (0.42 + 0.53 * memPressure));
          queueRt.errorRateEma = failRate;
          stepFailedRequests = Math.round(incomingBatch * failRate);
          activeNodeId = queueRt.blueprint.id;
          if (memPressure > 0.72) eventKind = 'FATAL_SEIZURE';
        }
      } else {
        queueRt.backlog = Math.max(0, queueRt.backlog * 0.6);
      }
    }

    totalUpstreamFailures += Math.min(incomingBatch, stepFailedRequests);

    let stepMaxBacklog = 0;
    for (const rt of runtimes.values()) {
      if (rt.backlog > rt.peakBacklog) rt.peakBacklog = rt.backlog;
      if (rt.backlog > stepMaxBacklog) stepMaxBacklog = rt.backlog;
      if (rt.backlog > globalPeakBacklog) globalPeakBacklog = rt.backlog;
    }

    const stepFailRatio = incomingBatch > 0 ? stepFailedRequests / incomingBatch : 0;
    const queueDepthScaled = Math.min(48, Math.max(1, Math.round(1 + stepMaxBacklog / 55)));
    const loopHeat = Number(Math.min(1, stepMaxBacklog / 1200 + stepFailRatio * 0.35).toFixed(3));
    const instability = Number(Math.min(1, stepFailRatio * 0.75 + loopHeat * 0.25).toFixed(3));

    frames.push({
      stepIndex: step,
      timestampMs: step * 50,
      activeNodeId,
      activeEdgeId,
      eventKind,
      stackDepth: queueDepthScaled,
      loopHeat,
      instabilityIndex: instability,
      note: stepNote,
    });
  }

  const availabilityPct = Number(
    Math.max(0, Math.min(100, ((totalRequests - totalUpstreamFailures) / Math.max(1, totalRequests)) * 100)).toFixed(2),
  );

  const nodes: OrganNode[] = scenario.nodes.map((nb) => {
    const rt = runtimes.get(nb.id)!;
    let health: TissueHealthClass = 'vital';
    if (nb.isQuarantineVault && wards && rt.peakBacklog > 0) {
      health = 'strained';
    } else if (rt.circuit === 'OPEN' || rt.circuit === 'HALF_OPEN') {
      health = 'strained';
    } else if (rt.errorRateEma > 0.35 || rt.peakBacklog > 450) {
      health = 'necrotic';
    } else if (rt.errorRateEma > 0.12 || rt.peakBacklog > 140) {
      health = 'strained';
    }

    const complexityScore = Math.min(
      100,
      Math.round(rt.errorRateEma * 65 + Math.min(35, rt.peakBacklog / 40)),
    );

    return {
      id: nb.id,
      label: nb.label,
      kind: nb.kind,
      complexityScore,
      cyclomaticRaw: Math.max(1, Math.round(rt.peakBacklog / 50) + 1),
      healthClass: health,
      circuitState: nb.isFaultTarget ? rt.circuit : 'CLOSED',
      x: nb.x,
      y: nb.y,
      vx: 0,
      vy: 0,
      pulseEnergy: health === 'necrotic' ? 0.9 : 0.35,
    };
  });

  const edges: SynapseEdge[] = scenario.edges.map((eb) => {
    const dst = runtimes.get(eb.targetId);
    const isHot = !wards && Boolean(dst && (dst.errorRateEma > 0.3 || dst.peakBacklog > 350));
    return {
      id: eb.id,
      sourceId: eb.sourceId,
      targetId: eb.targetId,
      weight: eb.retryMultiplier,
      isPathological: isHot,
      arcIntensity: isHot ? 0.92 : 0.38,
    };
  });

  const kernel = getGalvanicPhysicsKernelSync();
  const histogram = computeNodeVisitHistogram(nodes, frames);
  const entropyBits = Number(kernel.computeShannonEntropy(histogram).toFixed(3));
  const layoutAgitation = wards ? 0.12 : Math.min(0.92, faultIntensity * 0.85);
  for (let i = 0; i < 10; i++) {
    kernel.stepOrganLayout(nodes, edges, 0.016, layoutAgitation);
  }

  const necroticCount = nodes.filter((n) => n.healthClass === 'necrotic').length;
  const vitalityScore = Math.max(
    5,
    Math.min(100, Math.round(availabilityPct * 0.86 + (wards ? 12 : 0) - necroticCount * 8)),
  );

  const findings: DiagnosticFinding[] = wards
    ? [
        {
          id: `chaos-ward-active-${scenario.id}`,
          severity: 'info',
          title: `Resilience Wards Contained Outage (${availabilityPct}% SLA)`,
          locationLabel: `${circuitTripCount} Breaker Transition(s)`,
          explanation: `Adaptive Circuit Breaker, Singleflight coalescing, and Bulkhead isolation prevented retry amplification (${totalUpstreamFailures} dropped of ${totalRequests} reqs).`,
          surgicalPrescription: scenario.wardPrescription,
        },
      ]
    : [
        {
          id: `chaos-meltdown-${scenario.id}`,
          severity: 'critical',
          title: `Cascading Cluster Meltdown (${availabilityPct}% SLA · Peak Queue ${Math.round(globalPeakBacklog)})`,
          locationLabel: scenario.codeName,
          explanation: scenario.pathologySummary,
          surgicalPrescription: scenario.wardPrescription,
        },
      ];

  const metrics: AutopsyMetrics = {
    vitalityScore,
    maxCyclomatic: retryCount * 3,
    necroticNodeCount: necroticCount,
    totalExecutionSteps: totalSteps,
    peakStackOrQueueDepth: Math.round(globalPeakBacklog),
    shannonEntropyBits: entropyBits,
    haltedByWatchdog: !wards && availabilityPct < 55,
    availabilityPct,
  };

  return {
    session: {
      sessionId: `chaos_${scenario.id}_${wards ? 'warded' : 'unguarded'}_${seed}`,
      domain: 'requiem',
      title: `${scenario.codeName} (${wards ? 'Resilience Wards Active' : 'Unguarded Meltdown'})`,
      nodes,
      edges,
      frames,
      metrics,
      findings,
      evaluationOutput: `SLA Availability: ${availabilityPct}% | Peak Queue: ${Math.round(globalPeakBacklog)} | Breaker Trips: ${circuitTripCount}`,
    },
    totalRequests,
    totalUpstreamFailures,
    availabilityPct,
    circuitTripCount,
    peakQueueBacklog: Math.round(globalPeakBacklog),
  };
}

export function compareChaosResilience(
  scenario: ChaosScenarioDefinition,
  seed?: number,
  faultIntensity?: number,
  retryCount?: number,
): DefibrillationComparison {
  const unguarded = simulateChaosRequiem(scenario, {
    seed,
    faultIntensity,
    retryCount,
    enableResilienceWards: false,
  });
  const warded = simulateChaosRequiem(scenario, {
    seed,
    faultIntensity,
    retryCount,
    enableResilienceWards: true,
  });

  const queueDeltaPct =
    unguarded.peakQueueBacklog > 0
      ? Number(
          (((warded.peakQueueBacklog - unguarded.peakQueueBacklog) / unguarded.peakQueueBacklog) * 100).toFixed(1),
        )
      : 0;

  return {
    pathological: unguarded.session,
    cured: warded.session,
    curedSourceCode: scenario.wardPrescription,
    delta: {
      vitalityDelta: warded.session.metrics.vitalityScore - unguarded.session.metrics.vitalityScore,
      cyclomaticDeltaPct: 0,
      stepsDeltaPct: queueDeltaPct,
      stackDeltaPct: queueDeltaPct,
      entropyDeltaBits: Number(
        (warded.session.metrics.shannonEntropyBits - unguarded.session.metrics.shannonEntropyBits).toFixed(3),
      ),
      necroticCleared: Math.max(
        0,
        unguarded.session.metrics.necroticNodeCount - warded.session.metrics.necroticNodeCount,
      ),
    },
  };
}

function findTargetRuntime<T extends { blueprint: { isFaultTarget?: boolean } }>(
  map: Map<string, T>,
): T {
  for (const rt of map.values()) {
    if (rt.blueprint.isFaultTarget) return rt;
  }
  return map.values().next().value!;
}
