# Requirements Document — Chimera Telemetry Core (`chimera-telemetry-core`)

## Introduction

`Chimera_Core` is the domain-agnostic mathematical, topological, and state-serialization backbone of **GALVANIC**. It decouples real-time WebAssembly force-directed physics, Shannon entropy quantification, peak-preserving time-travel telemetry buffering, and zero-backend URL-hash permalink encoding from domain-specific diagnostic frontends (`Code Vivisector` and `Chaos Requiem`).

## Glossary

- **`Chimera_Core`**: The shared TypeScript + WebAssembly telemetry substrate located under `src/chimera-core/` and `src/wasm/`.
- **`Wasm_Physics_Kernel`**: The hand-authored WebAssembly module (`src/wasm/galvanic_physics.wat` -> `public/wasm/galvanic_physics.wasm`) executing Coulomb repulsion, Hooke spring tension, viewport clamping, and Shannon entropy calculations in linear memory.
- **`Permalink_Codec`**: Deterministic URI-safe serializer/deserializer (`src/chimera-core/permalinkCodec.ts`) encoding workspace state into `#g1:...` URL fragments with zero external credentials or backend storage.
- **`Timeline_Store`**: Pure functional telemetry cursor, downsampler, and playback controller (`src/chimera-core/timelineStore.ts`).

---

## Requirements

### Requirement 1: WebAssembly Spatial Physics and Shannon Entropy Kernel

**User Story:** As a software diagnostician inspecting dense call graphs or microservice topologies, I want node positions and execution entropy computed at 60fps in a deterministic WebAssembly binary module so that bio-electric visualizations remain bounded, responsive, and mathematically rigorous.

#### Acceptance Criteria

1. **Ubiquitous (`THE ... SHALL`)**: THE `Chimera_Core` SHALL execute force-directed bio-organ layout (`step_organ_layout`) and Shannon entropy calculation (`compute_shannon_entropy`) inside a compiled WebAssembly binary module (`galvanic_physics.wasm`) with a byte-identical embedded Base64 fallback and deterministic TypeScript parity verification.
2. **Event-Driven (`WHEN ... SHALL`)**: WHEN `step_organ_layout` is invoked with any valid graph of $N \in [1, 64]$ organ nodes, arbitrary synapse edges, time delta $\Delta t \in (0.001, 0.05]$, and agitation factor $\alpha \in [0, 1]$, THE `Wasm_Physics_Kernel` SHALL update every node coordinate $(x_i, y_i)$ strictly within the normalized `[-0.88, +0.88]` viewport bounds without emitting `NaN` or `Infinity`.
3. **Event-Driven (`WHEN ... SHALL`)**: WHEN `compute_shannon_entropy` processes any non-empty telemetry visit histogram across $K \ge 1$ active buckets, THE `Wasm_Physics_Kernel` SHALL return a finite information entropy value $H$ in bits satisfying $0 \le H \le \log_2(K) + 10^{-4}$.
4. **Unwanted Behavior (`IF ... THEN`)**: IF asynchronous fetching of `./wasm/galvanic_physics.wasm` fails due to offline file-protocol constraints, THEN THE `Chimera_Core` SHALL synchronously instantiate the embedded WebAssembly binary buffer without degrading calculation accuracy.

### Requirement 2: Zero-Backend Permalink Serialization and Corruption Resilience

**User Story:** As an engineer sharing a pathological code specimen or distributed outage scenario with teammates or hackathon judges, I want a single URL hash link that restores the exact diagnostic state instantaneously with zero external credentials or database dependencies.

#### Acceptance Criteria

1. **Event-Driven (`WHEN ... SHALL`)**: WHEN a user triggers permalink generation, THE `Permalink_Codec` SHALL serialize the active application domain, specimen identifier, custom source code, chaos fault configuration, and surgical comparison toggle into a self-contained URL-safe Base64URL payload prefixed with version header `g1.` and FNV-1a integrity checksum.
2. **Optional Feature (`WHERE ... SHALL`)**: WHERE custom Unicode source code (including multi-byte glyphs, mathematical symbols, and TypeScript generics) is active in the editor, THE `Permalink_Codec` SHALL preserve exact UTF-8 string identity across `encodePermalink` and `decodePermalink`.
3. **Unwanted Behavior (`IF ... THEN`)**: IF a malformed, truncated, or checksum-mismatched URL hash fragment is encountered during cold startup, THEN THE `Permalink_Codec` SHALL cleanly return `null` without throwing an unhandled exception and allow the studio to boot into `Specimen #01`.

### Requirement 3: Peak-Preserving Time-Travel Telemetry Indexing

**User Story:** As a developer scrubbing frame-by-frame through recursive storms or cascading retries, I want the time-travel timeline to maintain monotonic step ordering while preserving critical stack peaks and seizure events even when raw execution exceeds thousands of steps.

#### Acceptance Criteria

1. **State-Driven (`WHILE ... SHALL`)**: WHILE time-travel playback or manual scrubbing is active, THE `Timeline_Store` SHALL maintain strictly monotonic `stepIndex` ordering and $O(1)$ random-access frame lookup across all recorded frames.
2. **Event-Driven (`WHEN ... SHALL`)**: WHEN a raw execution trace exceeds `MAX_RENDER_FRAMES` (`1,200` frames), THE `Timeline_Store` SHALL apply peak-preserving downsampling that retains the initial frame, the terminal frame, every `FATAL_SEIZURE` / `CIRCUIT_TRIP` frame, and the global maximum `stackDepth` frame.
