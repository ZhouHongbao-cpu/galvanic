# Technical Design Document — Code Vivisector Engine (`code-vivisector-engine`)

## 1. Compiler & Hermetic Sandbox Pipeline

```mermaid
sequenceDiagram
  participant UI as GothicCodeEditor
  participant SA as StaticAutopsy (Sucrase + Acorn)
  participant AI as ASTInstrumenter (Astring)
  participant SR as SandboxRunner (Main Thread)
  participant WK as sandbox.worker.ts (Isolated Thread)

  UI->>SA: Submit TS / JS Source
  SA-->>UI: OrganNodes + DeadCode Lines + McCabe Scores
  SA->>AI: Valid Program AST
  AI-->>SR: Instrumented JS (Probe + Loop Budget Guards)
  SR->>WK: postMessage({ runId, instrumentedCode, maxSteps: 20000 })
  alt Normal Completion or Soft Step Budget Trip
    WK-->>SR: { evaluationOutput, rawFrames, haltedByWatchdog }
  else Hard Timeout (> 1500ms)
    SR->>WK: worker.terminate()
    SR-->>UI: Synthesize FATAL_SEIZURE Frame (UI stays 60fps)
  end
```

## 2. Semantic-Preserving AST Rewrite Rules

1. **Concise Arrow Function Expansion**:
   `const f = (x) => x * 2;` is rewritten into a block body with explicit `return` wrapping the original expression in parentheses so operator precedence and return value remain invariant:
   ```js
   const f = (x) => {
     __g_probe("fn_f", "ENTER_NODE", 1);
     try {
       return (x * 2);
     } finally {
       __g_probe("fn_f", "EXIT_NODE", 1);
     }
   };
   ```
2. **Loop Body Guard Injection**:
   Single-statement loop bodies (`while (cond) stmt;`) are normalized into `BlockStatement` nodes prepended with `__g_loop("loop_3", 3);`, guaranteeing deterministic step accounting without altering loop condition side-effects.
3. **Auto-Invocation Entrypoint Discovery**:
   When user code defines functions without a top-level call expression, `AST_Instrumenter` appends a guarded invocation of the primary function with inferred scalar/array arguments so judges pasting pure function declarations immediately witness live dynamic telemetry.

## 3. Formal Correctness Properties & PBT Mapping

### Property 4: AST Instrumentation Evaluation Equivalence
- **Formal Statement**: *For any* generated pure arithmetic, conditional, and bounded-loop JavaScript function $f$ and integer inputs $(a, b) \in [-50, 50]^2$ synthesized via `fast-check` combinators, executing `instrumentAndRunSync(f, [a, b])` SHALL return a value `Object.is`-identical to native uninstrumented evaluation `f(a, b)` while recording $\ge 1$ valid `TelemetryFrame`.
- **Validates**: Requirement `2.1`
- **Automated Verification**: `tests/properties/vivisector.property.test.ts` (`fast-check`, `numRuns: 120`)

### Property 5: Deterministic Halting Under Unbounded Loops and Dead-Code Detection
- **Formal Statement**: *For any* generated function containing unreachable statements immediately after an unconditional `return` or `throw`, `analyzeSourceStatic` SHALL flag at least one `calcified` necrotic node with exact line coordinates; and *for any* generated unbounded `while` or mutual-recursion snippet exceeding `maxSteps`, sandbox execution SHALL terminate deterministically with `haltedByWatchdog === true` and emit a `FATAL_SEIZURE` frame.
- **Validates**: Requirements `1.1`, `2.3`
- **Automated Verification**: `tests/properties/vivisector.property.test.ts` (`fast-check`, `numRuns: 120`)

### Property 6: Built-in & Automated Defibrillation Monotonic Health Improvement
- **Formal Statement**: *For all* curated paired specimens in `codeSpecimens` and *for any* generated function containing injected post-return dead tissue purified by `purifyCodeAst`, running `computeDefibrillationDiff` SHALL yield `cured.vitalityScore > pathological.vitalityScore`, `cured.maxCyclomatic <= pathological.maxCyclomatic`, and `cured.necroticNodeCount === 0`.
- **Validates**: Requirements `3.1`, `3.2`
- **Automated Verification**: `tests/properties/vivisector.property.test.ts` (`fast-check`, `numRuns: 120`)
