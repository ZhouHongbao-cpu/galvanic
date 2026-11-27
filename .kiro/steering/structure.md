---
inclusion: always
---

# Repository Architecture & Unidirectional Dependency Law

## Layer Hierarchy
1. **`src/wasm/`**: Low-level `.wat` kernel and typed-array bridge. Zero imports from React or domain engines.
2. **`src/chimera-core/`**: Domain-agnostic data contracts (`types.ts`), peak-preserving timeline state (`timelineStore.ts`), and checksummed URL hash codec (`permalinkCodec.ts`). Depends only on `src/wasm/`.
3. **`src/engines/`**:
   - `ast-vivisector/`: Compiler analysis, AST instrumentation, Worker watchdog, surgical diffing.
   - `chaos-requiem/`: Microservice topologies, Mulberry32 PRNG traffic storms, three-state circuit breakers.
   - `bio-shader/`: WebGL2 GLSL shaders, Canvas2D engraving fallback, `OrganViewport.tsx`.
   - `audio-stethoscope/`: Cathedral impulse synthesis, 4-voice telemetry synth, `CathodeOscilloscope.tsx`.
   *Rule*: Engines depend on `src/chimera-core/` and `src/wasm/`, never on UI layout shells.
4. **`src/specimens/` & `src/exporter/`**: Curated paired code specimens, chaos scenarios, and SVG/PNG forensic certificate generator.
5. **`src/components/` & `src/App.tsx`**: Victorian studio chrome, CodeMirror 6 integration, keyboard shortcuts (`Space`, `M`, `D`), and responsive layout orchestration.
6. **`.kiro/`**: First-class tracked specification, steering, hook, and MCP configuration assets. `.gitignore` MUST explicitly preserve `!.kiro/` and `!.kiro/**`.
