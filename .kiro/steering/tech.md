---
inclusion: always
---

# Technical Stack & Cross-Platform Engineering Standards

## Core Stack
- **Frontend Runtime**: React 19 + TypeScript 5 (`strict: true`, `noUnusedLocals: true`) + Vite 6 (`base: './'` for portable static hosting on GitHub Pages or edge CDNs).
- **Engine 1 — WebAssembly**: Hand-written `.wat` (`src/wasm/galvanic_physics.wat`) compiled via `wabt` (`scripts/compile-wasm.mjs`) to `public/wasm/galvanic_physics.wasm` plus embedded binary fallback.
- **Engine 2 — Compiler & Chaos**: `sucrase` (TypeScript type erasure) + `acorn` + `acorn-walk` + `astring` + isolated Web Worker (`sandbox.worker.ts`) + Mulberry32 deterministic discrete-event simulator.
- **Engine 3 — Graphics**: Raw `WebGL2RenderingContext` (`#version 300 es`) paired with a high-precision `CanvasRenderingContext2D` copperplate fallback (`?renderer=canvas2d`).
- **Engine 4 — Audio**: Native `WebAudio API` (`OscillatorNode`, `BiquadFilterNode`, procedural `ConvolverNode`, `AnalyserNode`)—zero external MP3/WAV files.
- **Engine 5 — Agent Protocol**: Autonomous local Node.js ES Module stdio server (`mcp-server/index.mjs`) implementing MCP JSON-RPC 2.0.
- **Verification**: `Vitest` + `fast-check` (`numRuns: 120` across all 8 formal Correctness Properties) + `@playwright/test`.

## Cross-Platform Script Execution Rule
All `package.json` scripts and `.kiro/hooks/` commands MUST invoke `node ./scripts/...` or standard cross-platform binaries without relying on OS-specific shell wrappers, ensuring identical behavior across Windows, macOS, and Linux CI runners.
