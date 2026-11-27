import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CHAOS_SCENARIOS } from '../../src/specimens/chaosScenarios';
import { simulateChaosRequiem } from '../../src/engines/chaos-requiem/chaosSimulator';
import { analyzeSourceStatic } from '../../src/engines/ast-vivisector/staticAutopsy';
import { handleJsonRpcMessage, handleMcpToolCall } from '../../mcp-server/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..', '..');

function runMcpStdioSubprocess(inputPayload: string, cwdOverride?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['./mcp-server/index.mjs'], {
      cwd: cwdOverride ?? projectRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`MCP exited with ${code}: ${stderr}`));
      } else {
        resolve(stdout);
      }
    });
    child.stdin.write(inputPayload);
    child.stdin.end();
  });
}

describe('Kiro Spec 3 — Chaos Requiem & MCP Server Correctness Properties', () => {
  it('Property 7: Circuit Breaker Cascading Failure Suppression & ~99.8% SLA Alignment (120 runs)', () => {
    // Verify default Requiem #02 warded SLA aligns tightly with ~99.8%
    const defaultReq2 = simulateChaosRequiem(CHAOS_SCENARIOS[1], {
      enableResilienceWards: true,
    });
    expect(defaultReq2.availabilityPct).toBeGreaterThanOrEqual(99.65);
    expect(defaultReq2.availabilityPct).toBeLessThanOrEqual(99.95);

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

  it('Property 8: MCP Determinism, Frontend/MCP Parity & Real Subprocess stdio Handshake (120 runs)', async () => {
    const mcpInputArb = fc.record({
      fnName: fc.constantFrom('alphaOrgan', 'computeRate', 'dispatchPulse', 'reconcileSpan'),
      branchVal: fc.integer({ min: 1, max: 100 }),
      nestedBranch: fc.boolean(),
      includeSwitchDead: fc.boolean(),
      scenarioId: fc.constantFrom(
        'requiem-01-stampede',
        'requiem-02-retry-apocalypse',
        'requiem-03-poison-flood',
      ),
      wards: fc.boolean(),
    });

    fc.assert(
      fc.property(
        mcpInputArb,
        ({ fnName, branchVal, nestedBranch, includeSwitchDead, scenarioId, wards }) => {
          const snippet = `
            function ${fnName}(x: number): number {
              const innerHelper = (z: number) => (${nestedBranch ? 'z > 0 ? z : -z' : 'z + 1'});
              switch (x) {
                case ${branchVal}:
                  return innerHelper(x);
                  ${includeSwitchDead ? 'const deadSwitch = 99;' : ''}
                default:
                  return x + 1;
              }
            }
          `;

          const firstCodeDiag = handleMcpToolCall('galvanic_autopsy_code', { code: snippet });
          const secondCodeDiag = handleMcpToolCall('galvanic_autopsy_code', { code: snippet });
          const frontendStatic = analyzeSourceStatic(snippet);

          expect(firstCodeDiag).toEqual(secondCodeDiag);
          // Zero split-brain: MCP and Frontend must agree 100% on maxCyclomatic and deadCodeLines!
          expect(firstCodeDiag.maxCyclomatic).toBe(frontendStatic.maxCyclomatic);
          expect(firstCodeDiag.deadCodeLines).toEqual(frontendStatic.deadCodeLines);

          const firstChaos = handleMcpToolCall('galvanic_simulate_chaos', {
            scenarioId,
            enableResilienceWards: wards,
          });
          const secondChaos = handleMcpToolCall('galvanic_simulate_chaos', {
            scenarioId,
            enableResilienceWards: wards,
          });
          expect(firstChaos).toEqual(secondChaos);

          const rpcReply = handleJsonRpcMessage({
            jsonrpc: '2.0',
            id: 7,
            method: 'tools/call',
            params: { name: 'galvanic_autopsy_code', arguments: { code: snippet } },
          });
          expect(rpcReply?.result?.isError).toBe(false);
        },
      ),
      { numRuns: 120 },
    );

    // Real child_process.spawn stdio verification (including lowercase Windows drive letter cwd!)
    const lowerDriveCwd =
      projectRoot[1] === ':'
        ? projectRoot[0].toLowerCase() + projectRoot.slice(1)
        : projectRoot;

    const batchRpc = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'galvanic_autopsy_code',
          arguments: { code: 'function demo(a){ if(a>1){ return a; const dead=0; } return 0; }' },
        },
      }),
    ].join('\n'); // Intentionally NO trailing newline to verify stdin 'end' flush!

    const stdout = await runMcpStdioSubprocess(batchRpc, lowerDriveCwd);
    const replies = stdout
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));

    expect(replies).toHaveLength(3);
    expect(replies[0].result.serverInfo.name).toBe('galvanic-forensic-mcp');
    expect(replies[1].result.tools).toHaveLength(3);
    expect(replies[2].result.content[0].text).toContain('"deadCodeLines"');

    // R2-P1-4: Prove 100% zero split-brain between Frontend Chaos Simulator & MCP across all 6 scenario*ward combinations!
    for (const sc of CHAOS_SCENARIOS) {
      for (const enableWards of [false, true]) {
        const feOut = simulateChaosRequiem(sc, { enableResilienceWards: enableWards });
        const mcpOut = handleMcpToolCall('galvanic_simulate_chaos', {
          scenarioId: sc.id,
          enableResilienceWards: enableWards,
        });
        expect(mcpOut.availabilityPct).toBe(feOut.availabilityPct);
        expect(mcpOut.circuitBreakerTrips).toBe(feOut.circuitTripCount);
        expect(mcpOut.peakQueueBacklog).toBe(feOut.peakQueueBacklog);
        expect(mcpOut.failedRequests).toBe(feOut.totalUpstreamFailures);
      }
    }
  });
});
