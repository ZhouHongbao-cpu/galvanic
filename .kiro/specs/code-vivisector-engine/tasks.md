# Implementation Plan — Code Vivisector Engine (`code-vivisector-engine`)

- [x] 1. Build TypeScript-aware static AST autopsy analyzer
  - [x] 1.1 Implement `src/engines/ast-vivisector/staticAutopsy.ts` with `sucrase` TS type stripping, `acorn` parsing, McCabe cyclomatic complexity calculation, call-edge extraction, and post-terminator dead-code detection
    - _Requirements: 1.1, 1.2_
- [x] 2. Build semantic-preserving AST instrumenter and isolated sandbox runner
  - [x] 2.1 Implement `src/engines/ast-vivisector/astInstrumenter.ts` supporting function `try/finally` enter/exit probes, loop heat probes, auto-entrypoint invocation, and AST dead-code purifier `purifyCodeAst`
    - _Requirements: 2.1, 3.2_
  - [x] 2.2 Implement `src/engines/ast-vivisector/sandbox.worker.ts` and `src/engines/ast-vivisector/sandboxRunner.ts` with `MAX_STEPS = 20,000` soft guard, `1,500ms` hard worker termination watchdog, and `runId` concurrency safety
    - _Requirements: 2.1, 2.2, 2.3_
- [x] 3. Implement surgical defibrillation diff engine and curated amber specimens
  - [x] 3.1 Create `src/specimens/codeSpecimens.ts` containing 4 paired pathological/cured specimens (`Exponential Plague`, `Necrotic Monolith`, `Infinite Seizure`, `Quadratic Thrombosis`)
    - _Requirements: 3.1, 3.2_
  - [x] 3.2 Implement `src/engines/ast-vivisector/defibrillatorDiff.ts` computing vitality, complexity, step-count, stack-depth, and WASM entropy deltas
    - _Requirements: 3.1, 3.2_
- [x] 4. Verify Correctness Properties 4, 5, and 6 with `fast-check`
  - [x] 4.1 Implement `tests/properties/vivisector.property.test.ts` executing 120 randomized trials per property (360+ runs) across generated AST functions, dead-code blocks, and runaway loops
    - _Requirements: 1.1, 2.1, 2.3, 3.1, 3.2_
