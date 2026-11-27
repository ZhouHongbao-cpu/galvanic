# Requirements Document — Sensory Organ, Chaos Requiem & Kiro MCP (`sensory-organ-and-chaos-requiem`)

## Introduction

This specification governs the sensory presentation layer and second flagship domain of **GALVANIC**: the dual-pipeline `WebGL2` / `Canvas2D` bio-electric organ renderer, the procedural 4-voice `WebAudio` diagnostic stethoscope with real-time cathode oscilloscope, the `Chaos Requiem` distributed microservice resilience simulator, and the local zero-credential `Model Context Protocol (MCP)` forensic server.

## Glossary

- **`Organ_Viewport`**: Dual-pipeline visual renderer (`src/engines/bio-shader/`) executing custom `#version 300 es` GLSL shaders with automatic `Canvas2D` copperplate engraving fallback.
- **`Stethoscope_Synth`**: Pure mathematical `WebAudio API` synthesizer (`src/engines/audio-stethoscope/`) generating heartbeat bass, D-harmonic-minor stack organ chords, Geiger loop crackles, and tritone alarm bells.
- **`Chaos_Simulator`**: Deterministic Mulberry32 discrete-event distributed failure simulator (`src/engines/chaos-requiem/`) modeling retry storms, cache stampedes, and three-state circuit breakers.
- **`MCP_Server`**: Node.js stdio JSON-RPC 2.0 server (`mcp-server/index.mjs`) exposing `GALVANIC` diagnostics directly to Kiro IDE / CLI agents.

---

## Requirements

### Requirement 1: Dual-Pipeline Bio-Electric Organ Rendering (`WebGL2` + `Canvas2D`)

**User Story:** As a judge opening GALVANIC on any desktop, laptop, mobile browser, or headless GPU-less test runner, I want museum-grade Victorian bio-electric organ visuals at 60fps with zero blank canvases or WebGL crashes.

#### Acceptance Criteria

1. **Ubiquitous (`THE ... SHALL`)**: THE `Organ_Viewport` SHALL render real-time SDF cardiac chambers, brass astrolabe rings, and noise-displaced synaptic lightning arcs at 60fps via `WebGL2` (`#version 300 es`), and SHALL seamlessly fall back to `canvas2dFallbackRenderer` whenever `WebGL2` is unavailable, loses context, or `?renderer=canvas2d` is specified.
2. **Event-Driven (`WHEN ... SHALL`)**: WHEN a user hovers or clicks any organ node in `Organ_Viewport`, THE `Organ_Viewport` SHALL display a Victorian anatomical inspection tooltip (complexity, health state, circuit status) and synchronize source-line highlighting.

### Requirement 2: Procedural WebAudio Stethoscope and Cathode Oscilloscope

**User Story:** As a developer debugging execution dynamics, I want to hear real-time acoustic telemetry (heartbeat, call-stack organ pitch, tight-loop crackle, and fatal tritone bell) synthesized purely in browser memory with instant mute control and zero external audio copyright liabilities.

#### Acceptance Criteria

1. **State-Driven (`WHILE ... SHALL`)**: WHILE acoustic telemetry is unmuted and an interactive gesture has unlocked `AudioContext`, THE `Stethoscope_Synth` SHALL synthesize four telemetry-modulated voices (`Cardiac Lub-Dub`, `Baroque Stack Organ` with procedural cathedral convolution reverb, `Galvanic Geiger Crackle`, and `Tritone Seizure Bell` at `D3/G#3/D4`) using zero external audio assets.
2. **Event-Driven (`WHEN ... SHALL`)**: WHEN the user presses shortcut `M` or clicks the header stethoscope toggle, THE `Stethoscope_Synth` SHALL smoothly ramp master gain via `setTargetAtTime` (`tau = 0.015s`) without audible clicks or pops, while `CathodeOscilloscope` renders real-time 2048-point waveform/spectrum traces.

### Requirement 3: Chaos Requiem Resilience Wards and Autonomous Kiro MCP Server

**User Story:** As a cloud architect or Kiro agent workflow user, I want deterministic simulation of distributed cascading outages with toggleable circuit breakers and direct local MCP tool access.

#### Acceptance Criteria

1. **Event-Driven (`WHEN ... SHALL`)**: WHEN a distributed chaos scenario (`Cache Stampede`, `Cascading Retry Apocalypse`, or `Poison Message Flood`) is simulated with `enableResilienceWards = true`, THE `Chaos_Simulator` SHALL engage three-state circuit breakers (`CLOSED -> OPEN -> HALF_OPEN`), singleflight coalescing, and dead-letter quarantine to bound upstream failure amplification.
2. **Event-Driven (`WHEN ... SHALL`)**: WHEN Kiro invokes `galvanic_autopsy_code`, `galvanic_simulate_chaos`, or `galvanic_verify_kiro_specs` on `MCP_Server`, THE `MCP_Server` SHALL return deterministic JSON-RPC 2.0 tool results adhering to the MCP specification with zero external credentials or network calls.
