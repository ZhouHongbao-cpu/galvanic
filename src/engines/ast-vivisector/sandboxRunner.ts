import type {
  AutopsyMetrics,
  ChimeraAutopsySession,
  DiagnosticFinding,
  TelemetryFrame,
} from '../../chimera-core/types';
import {
  computeNodeVisitHistogram,
  downsampleTelemetryFrames,
  MAX_RENDER_FRAMES,
} from '../../chimera-core/timelineStore';
import { getGalvanicPhysicsKernelSync } from '../../wasm/wasmBridge';
import { analyzeSourceStatic } from './staticAutopsy';
import { instrumentProgramAst } from './astInstrumenter';
import {
  executeInstrumentedInHermeticScope,
  executeInstrumentedInHermeticScopeAsync,
  type WorkerRunRequest,
  type WorkerRunResponse,
} from './sandbox.worker';

export const DEFAULT_MAX_STEPS = 20000;
export const HARD_WATCHDOG_TIMEOUT_MS = 1500;

let globalRunCounter = 0;

function computeVitalityScore(params: {
  maxCyclomatic: number;
  necroticNodeCount: number;
  totalSteps: number;
  peakStackDepth: number;
  haltedByWatchdog: boolean;
  hasFatalError: boolean;
}): number {
  if (params.haltedByWatchdog) return 8;
  if (params.hasFatalError) return 18;

  let score = 100;
  score -= Math.max(0, params.maxCyclomatic - 2) * 3.8;
  score -= params.necroticNodeCount * 18;
  if (params.totalSteps > 40) {
    score -= Math.min(26, Math.log2(params.totalSteps / 20) * 4.2);
  }
  if (params.peakStackDepth > 6) {
    score -= Math.min(18, (params.peakStackDepth - 6) * 2.1);
  }
  return Math.max(4, Math.min(100, Math.round(score)));
}

function assembleSessionFromExecution(
  title: string,
  staticRes: ReturnType<typeof analyzeSourceStatic>,
  execRes: WorkerRunResponse,
): ChimeraAutopsySession {
  const downsampled = downsampleTelemetryFrames(execRes.frames, MAX_RENDER_FRAMES);
  const kernel = getGalvanicPhysicsKernelSync();
  const runtimeFailure = Boolean(execRes.haltedByWatchdog || execRes.fatalError);
  const visitedNodeIds = new Set(downsampled.map((f) => f.activeNodeId));

  const sessionNodes = runtimeFailure
    ? staticRes.nodes.map((n) =>
        visitedNodeIds.has(n.id) || staticRes.nodes.length <= 3
          ? {
              ...n,
              healthClass: (n.healthClass === 'calcified' ? 'calcified' : 'necrotic') as typeof n.healthClass,
              complexityScore: Math.max(n.complexityScore, 88),
              pulseEnergy: 1.0,
            }
          : n,
      )
    : staticRes.nodes;

  const sessionEdges = runtimeFailure
    ? staticRes.edges.map((e) => ({
        ...e,
        isPathological: true,
        arcIntensity: 0.95,
      }))
    : staticRes.edges;

  const histogram = computeNodeVisitHistogram(sessionNodes, downsampled);
  const entropyBits = Number(kernel.computeShannonEntropy(histogram).toFixed(3));

  // Warm up spatial coordinates with 18 deterministic WASM physics iterations
  const agitation = execRes.haltedByWatchdog ? 0.95 : Math.min(0.85, (staticRes.maxCyclomatic - 1) * 0.06);
  for (let i = 0; i < 18; i++) {
    kernel.stepOrganLayout(sessionNodes, sessionEdges, 0.016, agitation);
  }

  const findings: DiagnosticFinding[] = runtimeFailure
    ? staticRes.findings.filter((f) => f.id !== 'finding-vital-clean')
    : [...staticRes.findings];
  if (execRes.haltedByWatchdog) {
    findings.unshift({
      id: 'finding-watchdog-seizure',
      severity: 'critical',
      title: 'Runaway Seizure Halted by Isolated Worker Watchdog',
      locationLabel: 'Runtime Sandbox',
      sourceLine: downsampled[downsampled.length - 1]?.sourceLine ?? 1,
      explanation:
        execRes.fatalError ??
        'Execution exceeded safety step/time budget and was deterministically terminated before UI lockup.',
      surgicalPrescription:
        'Enforce a strictly decreasing termination invariant or explicit bounded depth guard on recursive/looping paths.',
    });
  } else if (execRes.fatalError) {
    findings.unshift({
      id: 'finding-runtime-exception',
      severity: 'critical',
      title: 'Uncaught Runtime Exception During Autopsy',
      locationLabel: 'Runtime Sandbox',
      sourceLine: downsampled[downsampled.length - 1]?.sourceLine ?? 1,
      explanation: execRes.fatalError,
      surgicalPrescription: 'Add defensive null/type guards around dynamic inputs.',
    });
  }

  const vitalityScore = computeVitalityScore({
    maxCyclomatic: staticRes.maxCyclomatic,
    necroticNodeCount: staticRes.necroticNodeCount,
    totalSteps: execRes.totalSteps,
    peakStackDepth: execRes.peakStackDepth,
    haltedByWatchdog: execRes.haltedByWatchdog,
    hasFatalError: Boolean(execRes.fatalError),
  });

  const metrics: AutopsyMetrics = {
    vitalityScore,
    maxCyclomatic: staticRes.maxCyclomatic,
    necroticNodeCount: staticRes.necroticNodeCount,
    totalExecutionSteps: execRes.totalSteps,
    peakStackOrQueueDepth: execRes.peakStackDepth,
    shannonEntropyBits: entropyBits,
    haltedByWatchdog: execRes.haltedByWatchdog,
  };

  return {
    sessionId: `viv_${++globalRunCounter}`,
    domain: 'vivisector',
    title,
    nodes: sessionNodes,
    edges: sessionEdges,
    frames: downsampled,
    metrics,
    findings,
    deadCodeLines: staticRes.deadCodeLines,
    lineComplexityMap: staticRes.lineComplexityMap,
    evaluationOutput: execRes.formattedOutput,
    fatalError: execRes.fatalError,
  };
}

/**
 * Synchronous deterministic autopsy runner (used by fast-check PBT, MCP server, and fallback).
 */
export function runVivisectorAutopsySync(
  sourceCode: string,
  options: {
    title?: string;
    explicitInvocation?: string;
    maxSteps?: number;
  } = {},
): ChimeraAutopsySession & { rawReturnValue?: unknown } {
  const title = options.title ?? 'Code Vivisector Autopsy';
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const staticRes = analyzeSourceStatic(sourceCode);

  if (!staticRes.ok || !staticRes.ast) {
    return {
      sessionId: `viv_syntax_${++globalRunCounter}`,
      domain: 'vivisector',
      title,
      nodes: staticRes.nodes,
      edges: staticRes.edges,
      frames: [],
      metrics: {
        vitalityScore: 0,
        maxCyclomatic: 0,
        necroticNodeCount: 0,
        totalExecutionSteps: 0,
        peakStackOrQueueDepth: 0,
        shannonEntropyBits: 0,
        haltedByWatchdog: false,
      },
      findings: staticRes.findings,
      deadCodeLines: [],
      lineComplexityMap: {},
      syntaxError: staticRes.syntaxError,
      fatalError: staticRes.syntaxError?.message,
    };
  }

  const instrumented = instrumentProgramAst(staticRes.ast, options.explicitInvocation);
  const execRes = executeInstrumentedInHermeticScope(++globalRunCounter, instrumented.runnableScript, maxSteps);
  const session = assembleSessionFromExecution(title, staticRes, execRes);
  return { ...session, rawReturnValue: execRes.rawReturnValue };
}

/**
 * Asynchronous Web Worker isolated autopsy runner with hard 1,500ms terminate() watchdog.
 */
export async function runVivisectorAutopsyAsync(
  sourceCode: string,
  options: {
    title?: string;
    explicitInvocation?: string;
    maxSteps?: number;
    timeoutMs?: number;
  } = {},
): Promise<ChimeraAutopsySession> {
  const title = options.title ?? 'Code Vivisector Autopsy';
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const timeoutMs = options.timeoutMs ?? HARD_WATCHDOG_TIMEOUT_MS;

  const staticRes = analyzeSourceStatic(sourceCode);
  if (!staticRes.ok || !staticRes.ast) {
    return runVivisectorAutopsySync(sourceCode, options);
  }

  const supportsWorker = typeof Worker !== 'undefined' && typeof window !== 'undefined';
  const instrumented = instrumentProgramAst(staticRes.ast, options.explicitInvocation);
  const runId = ++globalRunCounter;

  if (!supportsWorker) {
    const asyncExec = await executeInstrumentedInHermeticScopeAsync(
      runId,
      instrumented.runnableScript,
      maxSteps,
      timeoutMs,
    );
    return assembleSessionFromExecution(title, staticRes, asyncExec);
  }

  return new Promise<ChimeraAutopsySession>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;

    try {
      worker = new Worker(new URL('./sandbox.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      void executeInstrumentedInHermeticScopeAsync(runId, instrumented.runnableScript, maxSteps, timeoutMs).then(
        (res) => resolve(assembleSessionFromExecution(title, staticRes, res)),
      );
      return;
    }

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      const seizureFrame: TelemetryFrame = {
        stepIndex: maxSteps,
        timestampMs: timeoutMs,
        activeNodeId: staticRes.nodes[0]?.id ?? 'fn_root',
        eventKind: 'FATAL_SEIZURE',
        stackDepth: 64,
        loopHeat: 1,
        instabilityIndex: 1,
        sourceLine: staticRes.nodes[0]?.sourceLineStart ?? 1,
        note: `Hard Worker Watchdog terminated unresponsive thread at ${timeoutMs}ms`,
      };
      const syntheticExec: WorkerRunResponse = {
        runId,
        formattedOutput: `⚠ Hard Worker Watchdog terminated runaway execution (${timeoutMs}ms)`,
        logs: [],
        frames: [seizureFrame],
        totalSteps: maxSteps,
        peakStackDepth: 64,
        haltedByWatchdog: true,
        fatalError: `Hard Worker Watchdog terminated unresponsive thread (${timeoutMs}ms)`,
      };
      resolve(assembleSessionFromExecution(title, staticRes, syntheticExec));
    }, timeoutMs);

    worker.onmessage = (ev: MessageEvent<WorkerRunResponse>) => {
      if (settled || ev.data.runId !== runId) return;
      settled = true;
      window.clearTimeout(timer);
      worker?.terminate();
      resolve(assembleSessionFromExecution(title, staticRes, ev.data));
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker?.terminate();
      void executeInstrumentedInHermeticScopeAsync(runId, instrumented.runnableScript, maxSteps, timeoutMs).then(
        (res) => resolve(assembleSessionFromExecution(title, staticRes, res)),
      );
    };

    const req: WorkerRunRequest = {
      runId,
      runnableScript: instrumented.runnableScript,
      maxSteps,
    };
    worker.postMessage(req);
  });
}
