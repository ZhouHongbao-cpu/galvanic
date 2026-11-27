import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { analyzeSourceStatic } from '../../src/engines/ast-vivisector/staticAutopsy';
import { purifyCodeAst } from '../../src/engines/ast-vivisector/astInstrumenter';
import { runVivisectorAutopsyAsync, runVivisectorAutopsySync } from '../../src/engines/ast-vivisector/sandboxRunner';
import { computeDefibrillationDiffSync } from '../../src/engines/ast-vivisector/defibrillatorDiff';
import { CODE_SPECIMENS } from '../../src/specimens/codeSpecimens';

describe('Kiro Spec 2 — Code Vivisector Engine Correctness Properties', () => {
  it('Property 4: AST Instrumentation Evaluation Equivalence + const/async/Class fidelity (120 runs)', async () => {
    const pureFnSpecArb = fc.record({
      op: fc.constantFrom('+', '-', '*'),
      k1: fc.integer({ min: -20, max: 20 }),
      k2: fc.integer({ min: 1, max: 9 }),
      loopBound: fc.integer({ min: 0, max: 12 }),
      useArrow: fc.boolean(),
      useConstCapture: fc.boolean(),
      argA: fc.integer({ min: -40, max: 40 }),
      argB: fc.integer({ min: -40, max: 40 }),
    });

    fc.assert(
      fc.property(
        pureFnSpecArb,
        ({ op, k1, k2, loopBound, useArrow, useConstCapture, argA, argB }) => {
          const fnSource = useArrow
            ? `
              const helper = (v) => v ${op} ${k1};
              const compute = (a, b) => {
                let acc = helper(a) + b * ${k2};
                for (let i = 0; i < ${loopBound}; i++) {
                  acc = acc + (i % 2 === 0 ? i : -i);
                }
                return acc;
              };
            `
            : `
              function compute(a, b) {
                let acc = (a ${op} ${k1}) + b * ${k2};
                for (let i = 0; i < ${loopBound}; i++) {
                  if (i % 2 === 0) acc += i;
                  else acc -= i;
                }
                return acc;
              }
            `;

          const invocation = `compute(${argA}, ${argB})`;
          const nativeResult = new Function(`${fnSource}\nreturn (${invocation});`)();

          const fullCode = useConstCapture
            ? `${fnSource}\nconst capturedAns = ${invocation};`
            : `${fnSource}\n${invocation};`;

          const autopsy = runVivisectorAutopsySync(fullCode);
          expect(autopsy.fatalError).toBeUndefined();
          expect(Object.is(autopsy.rawReturnValue, nativeResult)).toBe(true);
          expect(autopsy.frames.length).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 120 },
    );

    // Verify async function resolution & ES6 Class MethodDefinition nodeId alignment
    const asyncSnippet = `
      class TelemetryValve {
        scale(v: number): number {
          return v * 3;
        }
      }
      async function loadTelemetry(x: number): Promise<number> {
        const valve = new TelemetryValve();
        return valve.scale(x) + 97;
      }
      loadTelemetry(1);
    `;
    const asyncAutopsy = await runVivisectorAutopsyAsync(asyncSnippet);
    expect(asyncAutopsy.evaluationOutput).toBe('100');
    const methodNode = asyncAutopsy.nodes.find((n) => n.label === 'scale()');
    expect(methodNode).toBeDefined();
    expect(asyncAutopsy.frames.some((f) => f.activeNodeId === methodNode!.id)).toBe(true);

    // R2-P1-2: Verify 200KB string output is safely truncated (~600 chars) without flooding DOM
    const hugeOut = runVivisectorAutopsySync(`const s = 'x'.repeat(200000);`);
    expect(hugeOut.evaluationOutput!.length).toBeLessThan(700);
    expect(hugeOut.evaluationOutput).toContain('[truncated, total 200000 chars]');

    // R2-P1-3(a): Verify generator early return maintains 0 ENTER/EXIT stack imbalance
    const genCode = `
      function* genSeq(n: number) {
        if (n > 2) return;
        yield n;
      }
      Array.from(genSeq(5));
    `;
    const genAutopsy = runVivisectorAutopsySync(genCode);
    const enters = genAutopsy.frames.filter((f) => f.eventKind === 'ENTER_NODE').length;
    const exits = genAutopsy.frames.filter((f) => f.eventKind === 'EXIT_NODE').length;
    expect(enters).toBeGreaterThanOrEqual(1);
    expect(enters).toBe(exits);

    // R2-P1-3(b): Verify top-level array/object destructuring captures bound values
    const destructAutopsy = runVivisectorAutopsySync(
      `function pair(){ return [11, 22]; }\nconst [alpha, beta] = pair();`,
    );
    expect(destructAutopsy.evaluationOutput).toContain('"alpha":11');
    expect(destructAutopsy.evaluationOutput).toContain('"beta":22');

    // R2-P1-3(c): Verify uncaught exception maps FATAL_SEIZURE to real crashing organ (zero orphan "fn_root")
    const crashAutopsy = runVivisectorAutopsySync(
      `function boom(){ throw new TypeError("nope"); }\nboom();`,
    );
    const validIds = new Set(crashAutopsy.nodes.map((n) => n.id));
    for (const f of crashAutopsy.frames) {
      expect(validIds.has(f.activeNodeId)).toBe(true);
      expect(f.activeNodeId).not.toBe('fn_root');
    }
  });

  it('Property 5: Deterministic Halting Under Unbounded Loops and Dead-Code Detection (120 runs)', () => {
    const pathologyArb = fc.record({
      earlyReturnVal: fc.integer({ min: 1, max: 999 }),
      deadConstVal: fc.integer({ min: 10, max: 500 }),
      terminatorKind: fc.constantFrom('return', 'throw'),
      stepBudget: fc.integer({ min: 60, max: 250 }),
      runawayStyle: fc.constantFrom('while-true', 'mutual-recursion'),
    });

    fc.assert(
      fc.property(
        pathologyArb,
        ({ earlyReturnVal, deadConstVal, terminatorKind, stepBudget, runawayStyle }) => {
          const terminatorLine =
            terminatorKind === 'return'
              ? `return ${earlyReturnVal};`
              : `throw new Error("halt_${earlyReturnVal}");`;

          const deadSnippet = `
            function inspectTissue(x) {
              if (x > -9999) {
                ${terminatorLine}
                const unreachablePhantom = ${deadConstVal};
                return unreachablePhantom + 1;
              }
              return 0;
            }
          `;

          const staticRes = analyzeSourceStatic(deadSnippet);
          expect(staticRes.ok).toBe(true);
          expect(staticRes.necroticNodeCount).toBeGreaterThanOrEqual(1);
          expect(staticRes.deadCodeLines.length).toBeGreaterThanOrEqual(1);
          expect(staticRes.nodes.some((n) => n.healthClass === 'calcified')).toBe(true);

          const runawayCode =
            runawayStyle === 'while-true'
              ? `function spinForever(n) { while (n >= 0) { n = n + 1; } return n; }\nspinForever(1);`
              : `function ping(n) { return pong(n + 1); }\nfunction pong(n) { return ping(n + 1); }\nping(1);`;

          const runawaySession = runVivisectorAutopsySync(runawayCode, { maxSteps: stepBudget });
          expect(runawaySession.metrics.haltedByWatchdog).toBe(true);
          expect(runawaySession.frames[runawaySession.frames.length - 1]?.eventKind).toBe(
            'FATAL_SEIZURE',
          );
        },
      ),
      { numRuns: 120 },
    );
  });

  it('Property 6: Specimen Defibrillation Monotonic Health & Exact Return Equivalence (120 runs)', () => {
    // 6A: Monotonic health improvement across all 4 curated specimens
    for (const sp of CODE_SPECIMENS) {
      const diff = computeDefibrillationDiffSync(sp.pathologicalCode, sp.curedCode, sp.title);
      expect(diff.cured.metrics.vitalityScore).toBeGreaterThan(
        diff.pathological.metrics.vitalityScore,
      );
      expect(diff.cured.metrics.maxCyclomatic).toBeLessThanOrEqual(
        diff.pathological.metrics.maxCyclomatic,
      );
      expect(diff.cured.metrics.necroticNodeCount).toBe(0);
    }

    // 6B: Formal Object.is billing equivalence proof for Specimen #02 across randomized OrderLedgers!
    const spec02 = CODE_SPECIMENS[1];
    const stripDefaultCall = (src: string) => src.replace(/settle(?:Cursed|Vital)Order\(\{[\s\S]*?\}\);/m, '');
    const cursedDefs = stripDefaultCall(spec02.pathologicalCode);
    const curedDefs = stripDefaultCall(spec02.curedCode);

    const orderArb = fc.record({
      active: fc.boolean(),
      region: fc.constantFrom('EU', 'UK', 'US', 'CA', 'APAC', 'LATAM', ''),
      subtotal: fc.double({ min: -50, max: 600, noNaN: true }),
      vipRank: fc.integer({ min: 0, max: 6 }),
      couponCode: fc.option(fc.constantFrom('GALVANIC15', 'NONE', 'VIP'), { nil: undefined }),
      rushDispatch: fc.option(fc.boolean(), { nil: undefined }),
    });

    fc.assert(
      fc.property(orderArb, (order) => {
        const argJson = JSON.stringify(order);
        const leftRun = runVivisectorAutopsySync(`${cursedDefs}\nsettleCursedOrder(${argJson});`);
        const rightRun = runVivisectorAutopsySync(`${curedDefs}\nsettleVitalOrder(${argJson});`);
        expect(Object.is(leftRun.rawReturnValue, rightRun.rawReturnValue)).toBe(true);
      }),
      { numRuns: 120 },
    );

    // 6C: Randomized AST dead-tissue purification monotonic improvement
    const pollutedFnArb = fc.record({
      a: fc.integer({ min: 1, max: 50 }),
      b: fc.integer({ min: 1, max: 50 }),
      deadOps: fc.integer({ min: 1, max: 5 }),
    });

    fc.assert(
      fc.property(pollutedFnArb, ({ a, b, deadOps }) => {
        const deadLines = Array.from(
          { length: deadOps },
          (_, idx) => `const zombie_${idx} = ${a} + ${idx};`,
        ).join('\n');

        const dirtyCode = `
          function dirtyCalc(x) {
            if (x > 0) {
              return x + ${a};
            } else {
              return ${b};
              ${deadLines}
            }
          }
          dirtyCalc(10);
        `;

        const purified = purifyCodeAst(dirtyCode);
        const diff = computeDefibrillationDiffSync(dirtyCode, purified, 'Randomized');

        expect(diff.cured.metrics.necroticNodeCount).toBe(0);
        expect(diff.cured.metrics.vitalityScore).toBeGreaterThan(
          diff.pathological.metrics.vitalityScore,
        );
      }),
      { numRuns: 120 },
    );
  });
});
