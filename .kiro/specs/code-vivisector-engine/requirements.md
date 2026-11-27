# Requirements Document — Code Vivisector Engine (`code-vivisector-engine`)

## Introduction

`Code_Vivisector` transforms raw JavaScript or TypeScript source code into living, inspectable bio-electric telemetry. It combines static AST pathology detection (McCabe cyclomatic complexity and calcified dead-code identification), semantic-preserving AST probe instrumentation, isolated Web Worker time-travel execution with dual watchdog circuit-breakers, and side-by-side surgical defibrillation diffing.

## Glossary

- **`Static_Autopsy_Engine`**: Compiler frontend (`src/engines/ast-vivisector/staticAutopsy.ts`) using `sucrase` type erasure + `acorn` + `acorn-walk` to extract call graphs, cyclomatic scores, and unreachable code ranges.
- **`AST_Instrumenter`**: Lossless AST transformer (`src/engines/ast-vivisector/astInstrumenter.ts`) injecting `__g_probe` and `__g_loop` telemetry hooks and regenerating valid JS via `astring`.
- **`Sandbox_Runner`**: Isolated execution host (`src/engines/ast-vivisector/sandboxRunner.ts` + `sandbox.worker.ts`) enforcing `MAX_STEPS = 20,000` soft step budget and `1,500ms` hard worker termination.
- **`Defibrillator_Engine`**: Comparative analyzer (`src/engines/ast-vivisector/defibrillatorDiff.ts`) quantifying health deltas between pathological code and refactored cures (including automated AST dead-code excision for custom snippets).

---

## Requirements

### Requirement 1: TypeScript-Ready Static Complexity and Necrotic Dead-Code Autopsy

**User Story:** As a full-stack engineer pasting production TypeScript or JavaScript functions, I want instant static identification of cyclomatic complexity tumors and unreachable dead code without manual build configuration.

#### Acceptance Criteria

1. **Event-Driven (`WHEN ... SHALL`)**: WHEN JavaScript or TypeScript source code is submitted, THE `Static_Autopsy_Engine` SHALL strip optional TypeScript type annotations while preserving line mappings, parse the AST via `acorn`, compute exact per-function McCabe cyclomatic complexity, and flag unreachable sibling statements following unconditional `return`, `throw`, `break`, or `continue` transfers as `calcified` dead tissue.
2. **Unwanted Behavior (`IF ... THEN`)**: IF submitted source code contains syntax errors, THEN THE `Static_Autopsy_Engine` SHALL return a structured `SyntaxPathologyReport` with exact 1-based line and column coordinates while keeping the active organ viewport alive without crashing.

### Requirement 2: Semantic-Preserving AST Instrumentation and Dual-Watchdog Sandbox

**User Story:** As a developer diagnosing runaway recursion or quadratic loops, I want code executed safely with full step-by-step telemetry so that expression return values remain 100% accurate and infinite loops never freeze my browser tab.

#### Acceptance Criteria

1. **Event-Driven (`WHEN ... SHALL`)**: WHEN valid side-effect-free JavaScript functions are instrumented by `AST_Instrumenter`, THE `Sandbox_Runner` SHALL evaluate them to the exact same return value (`Object.is`) as uninstrumented native evaluation while emitting non-empty `TelemetryFrame[]` events.
2. **State-Driven (`WHILE ... SHALL`)**: WHILE instrumented user code executes inside `sandbox.worker.ts`, THE `Sandbox_Runner` SHALL shadow external network globals (`fetch`, `XMLHttpRequest`, `WebSocket`) to guarantee hermetic client-side isolation.
3. **Unwanted Behavior (`IF ... THEN`)**: IF instrumented execution exceeds `20,000` telemetry steps or `1,500ms` wall-clock budget, THEN THE `Sandbox_Runner` SHALL deterministically halt execution, terminate any unresponsive Web Worker, set `haltedByWatchdog = true`, and append a `FATAL_SEIZURE` terminal frame.

### Requirement 3: Surgical Defibrillation Side-by-Side Comparison

**User Story:** As an engineer validating a refactoring, I want a one-click side-by-side bio-electric and quantitative comparison between pathological code and its refactored counterpart.

#### Acceptance Criteria

1. **Optional Feature (`WHERE ... SHALL`)**: WHERE Surgical Defibrillation Mode is enabled, THE `Defibrillator_Engine` SHALL execute full static and dynamic autopsies on both the left (pathological) and right (cured) chambers and compute exact deltas for `vitalityScore`, `maxCyclomatic`, `totalExecutionSteps`, `peakStackOrQueueDepth`, and `shannonEntropyBits`.
2. **Ubiquitous (`THE ... SHALL`)**: THE `Defibrillator_Engine` SHALL provide curated refactored cures for all 4 built-in specimens and an automated AST dead-code & guard-clause purifier when users inspect custom ad-hoc snippets.
