---
inclusion: fileMatch
fileMatchPattern: "src/{wasm,engines}/**/*"
---

# Real-Time WASM, WebGL2 Shader, and WebAudio DSP Guardrails

When modifying files under `src/wasm/` or `src/engines/`, enforce these real-time engineering invariants:

1. **Zero Per-Frame Heap Churn**: Inside `requestAnimationFrame` loops (`webglOrganRenderer.ts`, `canvas2dFallbackRenderer.ts`, `CathodeOscilloscope.tsx`), reuse pre-allocated `Float32Array` and `Uint8Array` buffers. Never allocate transient arrays per node or edge on every 16.6ms frame.
2. **Coordinate Safety & NaN Immunity**: Every spatial position transferred between `Wasm_Physics_Kernel` and GPU uniforms MUST be finite and clamped within `[-0.88, +0.88]`. Guard divisions against zero distance using `max(distSq, 0.0025)`.
3. **WebGL Context Loss Resilience**: Always attach `webglcontextlost` and `webglcontextrestored` listeners on `<canvas>`, automatically activating `canvas2dFallbackRenderer` if WebGL2 initialization returns `null` or loses context.
4. **Click-Free WebAudio Envelopes & Autoplay Policy**:
   - Never instantiate or unmute `AudioContext` prior to an explicit user gesture.
   - Never assign `GainNode.gain.value` or `OscillatorNode.frequency.value` abruptly while playing; always schedule smooth transitions via `setTargetAtTime(target, ctx.currentTime, 0.015)` or `exponentialRampToValueAtTime`.
5. **Hermetic Worker Watchdog**: Any dynamic code execution MUST enforce both the inner loop/probe step counter (`MAX_STEPS = 20000`) and the outer host watchdog (`1500ms` -> `worker.terminate()`).
