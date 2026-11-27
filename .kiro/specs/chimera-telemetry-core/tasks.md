# Implementation Plan — Chimera Telemetry Core (`chimera-telemetry-core`)

- [x] 1. Define unified Chimera telemetry data contracts
  - [x] 1.1 Create `src/chimera-core/types.ts` defining `OrganNode`, `SynapseEdge`, `TelemetryFrame`, `DiagnosticFinding`, `AutopsyMetrics`, and `ChimeraAutopsySession`
    - _Requirements: 1.1, 3.1_
- [x] 2. Author and compile the WebAssembly physics & entropy kernel
  - [x] 2.1 Write `src/wasm/galvanic_physics.wat` implementing `step_organ_layout` (Coulomb repulsion, Hooke springs, damping, `[-0.88, 0.88]` clamp) and `compute_shannon_entropy`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 2.2 Build `scripts/compile-wasm.mjs` using `wabt` to emit `public/wasm/galvanic_physics.wasm` and synchronous embedded binary module `src/wasm/wasmEmbedded.ts`
    - _Requirements: 1.1, 1.4_
  - [x] 2.3 Implement `src/wasm/wasmBridge.ts` with pre-allocated `Float32Array` / `Int32Array` views over WebAssembly linear memory and TypeScript parity fallback
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
- [x] 3. Implement peak-preserving timeline store and zero-backend permalink codec
  - [x] 3.1 Implement `src/chimera-core/timelineStore.ts` with monotonic frame indexing, playback speed multipliers, and peak-preserving downsampling
    - _Requirements: 3.1, 3.2_
  - [x] 3.2 Implement `src/chimera-core/permalinkCodec.ts` with UTF-8 binary framing, FNV-1a checksum validation, and URI-safe Base64URL encoding
    - _Requirements: 2.1, 2.2, 2.3_
- [x] 4. Verify Correctness Properties 1, 2, and 3 with `fast-check`
  - [x] 4.1 Implement `tests/properties/core-chimera.property.test.ts` running 120 randomized trials per property (360+ runs) against the compiled WebAssembly instance, permalink codec, and downsampler
    - _Requirements: 1.2, 1.3, 2.1, 2.2, 2.3, 3.1, 3.2_
