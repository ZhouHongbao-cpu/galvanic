import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CHAOS_SCENARIOS } from '../../src/specimens/chaosScenarios';
import { simulateChaosRequiem } from '../../src/engines/chaos-requiem/chaosSimulator';
import { handleJsonRpcMessage, handleMcpToolCall } from '../../mcp-server/index.mjs';

describe('Kiro Spec 3 — Chaos Requiem & MCP Server Correctness Properties', () => {
  it('Property 7: Circuit Breaker Cascading Failure Suppression (120 runs)', () => {
    const chaosTrialArb = fc.record({
      scenarioIdx: fc.integer({ min: 0, max: CHAOS_SCENARIOS.length - 1 }),
      seed: fc.integer({ min: 1, max: 0x7fffffff }),
      faultIntensity: fc.double({ min: 0.5, max: 0.98, noNaN: true }),
      retryCount: fc.integer({ min: 2, max: 5 }),
    });

    fc.assert(
      fc.property(chaosTrialArb, ({ scenarioIdx, seed, faultIntensity, retryCount }) => {
        const scenario = CHAOS_SCENARIOS[scenarioIdx];
        const unguarded = simulateChaosRequiem(scenario, {
          seed,
          faultIntensity,
          retryCount,
          enableResilienceWards: false,
          steps: 120,
        });
        const warded = simulateChaosRequiem(scenario, {
          seed,
          faultIntensity,
          retryCount,
          enableResilienceWards: true,
          steps: 120,
        });

        expect(warded.totalUpstreamFailures).toBeLessThan(unguarded.totalUpstreamFailures);
        expect(warded.session.metrics.vitalityScore).toBeGreaterThan(
          unguarded.session.metrics.vitalityScore,
        );
      }),
      { numRuns: 120 },
    );
  });

  it('Property 8: MCP Diagnostic Determinism and Schema Completeness (120 runs)', () => {
    const mcpInputArb = fc.record({
      fnName: fc.constantFrom('alpha Organ', 'computeRate', 'dispatchPulse', 'reconcileSpan'),
      branchVal: fc.integer({ min: 1, max: 100 }),
      includeDeadLine: fc.boolean(),
      scenarioId: fc.constantFrom(
        'requiem-01-stampede',
        'requiem-02-retry-apocalypse',
        'requiem-03-poison-flood',
      ),
      wards: fc.boolean(),
    });

    fc.assert(
      fc.property(mcpInputArb, ({ fnName, branchVal, includeDeadLine, scenarioId, wards }) => {
        const safeIdent = fnName.replace(/\s+/g, '_');
        const snippet = `
          function ${safeIdent}(x: number): number {
            if (x > ${branchVal}) {
              return x * 2;
              ${includeDeadLine ? 'const unreachableVal = 42;' : ''}
            }
            return x + 1;
          }
        `;

        const firstCodeDiag = handleMcpToolCall('galvanic_autopsy_code', { code: snippet });
        const secondCodeDiag = handleMcpToolCall('galvanic_autopsy_code', { code: snippet });
        expect(firstCodeDiag).toEqual(secondCodeDiag);
        expect(firstCodeDiag.vitalityScore).toBeGreaterThanOrEqual(0);
        expect(firstCodeDiag.vitalityScore).toBeLessThanOrEqual(100);
        expect(firstCodeDiag.surgicalPrescriptions.length).toBeGreaterThanOrEqual(1);
        if (includeDeadLine) {
          expect(firstCodeDiag.deadCodeLines.length).toBeGreaterThanOrEqual(1);
        }

        const firstChaos = handleMcpToolCall('galvanic_simulate_chaos', {
          scenarioId,
          enableResilienceWards: wards,
        });
        const secondChaos = handleMcpToolCall('galvanic_simulate_chaos', {
          scenarioId,
          enableResilienceWards: wards,
        });
        expect(firstChaos).toEqual(secondChaos);
        expect(firstChaos.availabilityPct).toBeGreaterThanOrEqual(0);
        expect(firstChaos.availabilityPct).toBeLessThanOrEqual(100);

        const rpcReply = handleJsonRpcMessage({
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: { name: 'galvanic_autopsy_code', arguments: { code: snippet } },
        });
        expect(rpcReply?.result?.isError).toBe(false);
        expect(rpcReply?.result?.content?.[0]?.text).toContain('vitalityScore');
      }),
      { numRuns: 120 },
    );
  });
});
