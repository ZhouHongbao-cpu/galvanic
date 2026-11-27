import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { analyzeSourceStatic } from '../../src/engines/ast-vivisector/staticAutopsy';
import { purifyCodeAst } from '../../src/engines/ast-vivisector/astInstrumenter';
import { runVivisectorAutopsySync } from '../../src/engines/ast-vivisector/sandboxRunner';
import { computeDefibrillationDiffSync } from '../../src/engines/ast-vivisector/defibrillatorDiff';
import { CODE_SPECIMENS } from '../../src/specimens/codeSpecimens';

describe('Kiro Spec 2 — Code Vivisector Engine Correctness Properties', () => {
  it('Property 4: AST Instrumentation Evaluation Equivalence (120 runs)', () => {
    const pureFnSpecArb = fc.record({
      op: fc.constantFrom('+', '-', '*'),
      k1: fc.integer({ min: -20, max: 20 }),
      k2: fc.integer({ min: 1, max: 9 }),
      loopBound: fc.integer({ min: 0, max: 12 }),
      useArrow: fc.boolean(),
      argA: fc.integer({ min: -40, max: 40 }),
      argB: fc.integer({ min: -40, max: 40 }),
    });

    fc.assert(
      fc.property(pureFnSpecArb, ({ op, k1, k2, loopBound, useArrow, argA, argB }) => {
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
        const autopsy = runVivisectorAutopsySync(fnSource, { explicitInvocation: invocation });

        expect(autopsy.fatalError).toBeUndefined();
        expect(Object.is(autopsy.rawReturnValue, nativeResult)).toBe(true);
        expect(autopsy.frames.length).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: 120 },
    );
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

  it('Property 6: Built-in & Automated Defibrillation Monotonic Improvement (120 runs)', () => {
    // 6A: Deterministically prove all 4 curated specimens improve monotonically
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

    // 6B: Randomized functions with injected post-return dead tissue purified automatically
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
        expect(diff.cured.metrics.maxCyclomatic).toBeLessThanOrEqual(
          diff.pathological.metrics.maxCyclomatic,
        );
      }),
      { numRuns: 120 },
    );
  });
});
