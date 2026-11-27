import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { getGalvanicPhysicsKernelSync } from '../../src/wasm/wasmBridge';
import { decodePermalink, encodePermalink } from '../../src/chimera-core/permalinkCodec';
import { downsampleTelemetryFrames } from '../../src/chimera-core/timelineStore';
import type { OrganNode, SynapseEdge, TelemetryFrame, WorkspacePermalinkState } from '../../src/chimera-core/types';

describe('Kiro Spec 1 — Chimera Telemetry Core Correctness Properties', () => {
  it('Property 1: WebAssembly Spatial Boundedness and Entropy Non-Negativity (120 runs)', () => {
    const kernel = getGalvanicPhysicsKernelSync();
    expect(kernel.backend).toBe('wasm-binary');

    const graphArb = fc.record({
      coords: fc.array(
        fc.record({
          x: fc.float({ min: -5, max: 5, noDefaultInfinity: false }),
          y: fc.float({ min: -5, max: 5, noDefaultInfinity: false }),
          vx: fc.float({ min: -10, max: 10, noDefaultInfinity: false }),
          vy: fc.float({ min: -10, max: 10, noDefaultInfinity: false }),
          complexity: fc.integer({ min: 0, max: 100 }),
        }),
        { minLength: 1, maxLength: 32 },
      ),
      edgePairs: fc.array(fc.tuple(fc.nat(31), fc.nat(31), fc.boolean()), { maxLength: 48 }),
      dt: fc.double({ min: 0.001, max: 0.05, noNaN: true }),
      agitation: fc.double({ min: 0, max: 1, noNaN: true }),
      histogram: fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 64 }),
    });

    fc.assert(
      fc.property(graphArb, ({ coords, edgePairs, dt, agitation, histogram }) => {
        const nodes: OrganNode[] = coords.map((c, idx) => ({
          id: `n_${idx}`,
          label: `Node_${idx}`,
          kind: 'function',
          complexityScore: c.complexity,
          cyclomaticRaw: 1,
          healthClass: 'vital',
          x: c.x,
          y: c.y,
          vx: c.vx,
          vy: c.vy,
          pulseEnergy: 0.5,
        }));

        const edges: SynapseEdge[] = edgePairs.map(([s, d, patho], idx) => ({
          id: `e_${idx}`,
          sourceId: `n_${s % nodes.length}`,
          targetId: `n_${d % nodes.length}`,
          weight: 1,
          isPathological: patho,
          arcIntensity: 0.5,
        }));

        kernel.stepOrganLayout(nodes, edges, dt, agitation);

        for (const n of nodes) {
          expect(Number.isFinite(n.x)).toBe(true);
          expect(Number.isFinite(n.y)).toBe(true);
          expect(n.x).toBeGreaterThanOrEqual(-0.88001);
          expect(n.x).toBeLessThanOrEqual(0.88001);
          expect(n.y).toBeGreaterThanOrEqual(-0.88001);
          expect(n.y).toBeLessThanOrEqual(0.88001);
        }

        const H = kernel.computeShannonEntropy(histogram);
        const upperBound = Math.log2(histogram.length) + 1e-3;
        expect(Number.isFinite(H)).toBe(true);
        expect(H).toBeGreaterThanOrEqual(0);
        expect(H).toBeLessThanOrEqual(upperBound);
      }),
      { numRuns: 120 },
    );
  });

  it('Property 2: Permalink Serialization Round-Trip Identity and Corruption Resilience (120 runs)', () => {
    const stateArb: fc.Arbitrary<WorkspacePermalinkState> = fc.record({
      domain: fc.constantFrom('vivisector', 'requiem'),
      specimenId: fc.string({ minLength: 1, maxLength: 40 }),
      customCode: fc.option(fc.string({ maxLength: 400 }), { nil: undefined }),
      surgicalMode: fc.boolean(),
      chaosScenarioId: fc.option(fc.string({ minLength: 1, maxLength: 32 }), { nil: undefined }),
      resilienceWards: fc.option(fc.boolean(), { nil: undefined }),
      faultIntensity: fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined }),
    });

    fc.assert(
      fc.property(stateArb, fc.string({ maxLength: 120 }), (validState, corruptedGarbage) => {
        const encoded = encodePermalink(validState);
        const decoded = decodePermalink(encoded);
        expect(decoded).toEqual(validState);

        // Mutating checksum or feeding arbitrary random strings must never throw
        const tampered = encoded.slice(0, 4) + (encoded[4] === 'a' ? 'b' : 'a') + encoded.slice(5);
        expect(decodePermalink(tampered)).toBeNull();
        expect(() => decodePermalink(corruptedGarbage)).not.toThrow();
      }),
      { numRuns: 120 },
    );
  });

  it('Property 3: Peak-Preserving Trace Downsampling Invariant (120 runs)', () => {
    const traceArb = fc.record({
      rawDepths: fc.array(fc.integer({ min: 1, max: 90 }), { minLength: 25, maxLength: 260 }),
      maxCap: fc.integer({ min: 8, max: 24 }),
    });

    fc.assert(
      fc.property(traceArb, ({ rawDepths, maxCap }) => {
        const frames: TelemetryFrame[] = rawDepths.map((depth, idx) => ({
          stepIndex: idx,
          timestampMs: idx * 5,
          activeNodeId: `n_${idx % 5}`,
          eventKind: idx === rawDepths.length - 2 ? 'FATAL_SEIZURE' : 'ENTER_NODE',
          stackDepth: depth,
          loopHeat: 0.2,
          instabilityIndex: depth / 90,
        }));

        const maxDepthBefore = Math.max(...frames.map((f) => f.stackDepth));
        const sampled = downsampleTelemetryFrames(frames, maxCap);

        expect(sampled.length).toBeLessThanOrEqual(maxCap);
        expect(sampled[0].stepIndex).toBe(frames[0].stepIndex);
        expect(sampled[sampled.length - 1].stepIndex).toBe(frames[frames.length - 1].stepIndex);

        for (let i = 1; i < sampled.length; i++) {
          expect(sampled[i].stepIndex).toBeGreaterThan(sampled[i - 1].stepIndex);
        }

        const maxDepthAfter = Math.max(...sampled.map((f) => f.stackDepth));
        expect(maxDepthAfter).toBe(maxDepthBefore);
      }),
      { numRuns: 120 },
    );
  });
});
