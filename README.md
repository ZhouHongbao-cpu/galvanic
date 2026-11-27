# GALVANIC

> **Frankenstein Bio-Electric Code Autopsy & Distributed Chaos Organ Studio**  
> *Kiroween 2026 Submission · Primary Track: **Frankenstein***

**GALVANIC** brings Mary Shelley’s 18th-century bio-electricity (*Galvanism*) to modern software forensics. Built from the ground up through **Kiro Spec-Driven Engineering**, GALVANIC stitches five fundamentally incompatible computing engines—a hand-written **WebAssembly** physics & Shannon entropy kernel, **AST time-travel instrumentation**, **WebGL2** bio-organ shaders, procedural **WebAudio DSP** sonification, and an autonomous **Kiro Model Context Protocol (MCP)** server—into a single zero-latency client-side studio.

Zero sign-ups. Zero external credentials. Paste any TypeScript/JavaScript snippet—or trigger a distributed microservice retry storm—and **see, hear, and surgically defibrillate** software pathology in under 15 seconds.

---

## Architecture: The Five-Engine Frankenstein Chimera

At the heart of GALVANIC is `src/chimera-core/`, a domain-agnostic telemetry backbone that drives **two full diagnostic applications** through one unified `ChimeraAutopsySession` contract:

```mermaid
flowchart TB
  subgraph Domains["Dual Diagnostic Applications"]
    Mode1["Mode I: CODE VIVISECTOR<br/>(Sucrase TS Eraser + Acorn AST + Hermetic Worker Sandbox)"]
    Mode2["Mode II: CHAOS REQUIEM<br/>(Mulberry32 Deterministic Queueing + 3-State Circuit Breakers)"]
  end

  subgraph Core["Unified Chimera Telemetry Core (src/chimera-core)"]
    Session["ChimeraAutopsySession & Peak-Preserving TimelineStore"]
    Wasm["Engine 1: WebAssembly Physics & Shannon Entropy (.wat -> .wasm)"]
    Permalink["FNV-1a Checksummed Base64URL Zero-Backend Permalink Codec"]
  end

  subgraph Sensory["Real-Time Multi-Sensory & Agent Outputs"]
    Shader["Engine 3: WebGL2 (#version 300 es SDF + fBm Arcs) + Canvas2D Engraving Fallback"]
    Audio["Engine 4: Procedural WebAudio 4-Voice Stethoscope + 2048-pt Cathode Oscilloscope"]
    MCP["Engine 5: Local Node.js stdio MCP Server (.kiro/settings/mcp.json)"]
    Cert["Victorian Copperplate SVG Forensic Certificate Exporter"]
  end

  Mode1 --> Session
  Mode2 --> Session
  Session <--> Wasm
  Session <--> Permalink
  Wasm --> Shader
  Session --> Audio
  Session --> Cert
  MCP -.->|Autonomous Agent Diagnostics| Mode1
  MCP -.->|Chaos Resilience Verification| Mode2
```

### The Five Stitched Engines
1. **Engine 1 — Hand-Authored `.wat` -> Binary `.wasm` Physics & Entropy Kernel (`src/wasm/`)**: Compiled via `wabt` (`scripts/compile-wasm.mjs`) into `public/wasm/galvanic_physics.wasm` (with an embedded byte-identical fallback). Computes pairwise Coulomb repulsion, Hooke synaptic springs, damped semi-implicit Euler integration strictly bounded in `[-0.88, +0.88]`, and exact telemetry Shannon information entropy $H = -\sum p_i \log_2(p_i)$.
2. **Engine 2 — Compiler AST Vivisector & Distributed Chaos Simulator (`src/engines/ast-vivisector/`, `src/engines/chaos-requiem/`)**:
   - **Mode I (`Code Vivisector`)**: Strips TypeScript annotations via `sucrase`, parses ECMAScript ASTs via `acorn`, computes per-function McCabe cyclomatic complexity, pinpoints unreachable post-return dead tissue, rewrites ASTs with semantic-preserving `__g_probe` / `__g_loop` hooks via `astring`, and runs code inside an isolated Web Worker guarded by a `20,000`-step soft breaker and `1,500ms` hard `worker.terminate()` watchdog. One click on **Surgical Defibrillation** places pathological tissue side-by-side against its refactored cure (including an automated AST dead-code & guard-clause purifier for custom snippets).
   - **Mode II (`Chaos Requiem`)**: Repurposes the exact same WASM, shader, and audio pipeline to simulate *Midnight Cache Stampedes*, *Cascading Retry Apocalypses*, and *Poison Message Floods*, proving how **Three-State Circuit Breakers**, **Singleflight Coalescing**, and **Bulkheads** contain cluster meltdowns.
3. **Engine 3 — Dual-Pipeline `WebGL2` Bio-Shaders + `Canvas2D` Copperplate Engraving (`src/engines/bio-shader/`)**: Custom `#version 300 es` shaders render etched Victorian brass astrolabes, noise-displaced Tesla arcs, and harmonic SDF cardiac chambers—automatically falling back to a retina `Canvas2D` copperplate renderer on headless or GPU-constrained devices (`?renderer=canvas2d`).
4. **Engine 4 — Procedural `WebAudio` Diagnostic Stethoscope (`src/engines/audio-stethoscope/`)**: Synthesizes 100% of audio mathematically in real time with zero external audio files: adaptive `64–168 BPM` cardiac `Lub-Dub` bass, D-harmonic-minor call-stack pipe organ chords routed through a procedural 2.2-second stereo Gothic cathedral impulse response, band-passed Geiger loop crackles, and a `D3–G#3–D4` medieval tritone alarm bell upon watchdog halts.
5. **Engine 5 — Zero-Credential Local Kiro MCP Server (`mcp-server/index.mjs`)**: Standard stdio JSON-RPC 2.0 MCP server pre-wired in `.kiro/settings/mcp.json`, exposing `galvanic_autopsy_code`, `galvanic_simulate_chaos`, and `galvanic_verify_kiro_specs` directly to the Kiro agent loop.

---

## How We Built GALVANIC with Kiro

Stitching five low-level engines without memory corruption, audio clicks, or infinite-loop UI freezes demanded rigorous **Spec-Driven Development (SDD)** inside [`.kiro/`](./.kiro):

### 1. Three Formal EARS Specification Packages & 8 Correctness Properties
Under [`.kiro/specs/`](./.kiro/specs), we authored three complete specification suites (`chimera-telemetry-core`, `code-vivisector-engine`, and `sensory-organ-and-chaos-requiem`) using all five formal **EARS** patterns (`THE <System> SHALL`, `WHEN`, `WHILE`, `WHERE`, `IF ... THEN`). From those requirements, we distilled **8 formal mathematical Correctness Properties** verified continuously by **960+ randomized `Vitest + fast-check` trials**:

| Property | Formal Invariant Verified (`numRuns: 120` each) | Test Suite |
| :---: | :--- | :--- |
| **P1** | WASM `step_organ_layout` coordinates stay finite inside `[-0.88, +0.88]` & Shannon entropy satisfies $0 \le H \le \log_2(K)$ | `core-chimera.property.test.ts` |
| **P2** | `decodePermalink(encodePermalink(state))` preserves arbitrary Unicode identity & safely rejects corrupted payloads | `core-chimera.property.test.ts` |
| **P3** | Peak-preserving trace downsampling retains monotonic `stepIndex`, endpoints, and global peak `stackDepth` | `core-chimera.property.test.ts` |
| **P4** | AST probe instrumentation preserves `Object.is` return-value equivalence across generated JS functions | `vivisector.property.test.ts` |
| **P5** | Static autopsy flags unreachable post-terminator dead code & watchdog halts unbounded loops deterministically | `vivisector.property.test.ts` |
| **P6** | Surgical Defibrillation strictly increases `vitalityScore` and eliminates `necroticNodeCount` across specimens & custom ASTs | `vivisector.property.test.ts` |
| **P7** | Engaging Chaos Resilience Wards strictly suppresses upstream failed requests across arbitrary Mulberry32 seeds | `chaos-and-mcp.property.test.ts` |
| **P8** | Local MCP tool handlers guarantee deterministic idempotence and bounded diagnostic schemas | `chaos-and-mcp.property.test.ts` |

### 2. Multi-Mode Kiro Steering (`always`, `fileMatch`, `manual`)
Under [`.kiro/steering/`](./.kiro/steering), five scoped governance documents keep every subsystem aligned:
- `product.md`, `tech.md`, `structure.md` (`inclusion: always`) enforce unidirectional architecture and zero external credentials.
- `shader-wasm-dsp-rules.md` (`inclusion: fileMatch` on `src/{wasm,engines}/**/*`) enforces pre-allocated typed buffers (zero per-frame GC churn) and click-free `AudioParam.setTargetAtTime` envelopes.
- `gothic-ui-audit-ritual.md` (`inclusion: manual`) provides an on-demand 1890s Victorian obsidian & brass visual accessibility audit (`15.8:1` bone-on-obsidian contrast).

### 3. Dual-Generation Kiro Agent Hooks & Hard Exit-Code-2 Guardrails
Under [`.kiro/hooks/`](./.kiro/hooks), both IDE `*.kiro.hook` definitions and Kiro CLI `hooks.json` (`version: "v1"`) automatically run `fast-check` property suites upon engine edits and invoke `scripts/verify-kiro-compliance.mjs --strict-exit2` (`PreToolUse` / `PreTaskExec`)—blocking any change that would ignore `.kiro/` or violate spec traceability.

---

## Quick Start & Verification (Zero External Credentials)

```bash
# 1. Install dependencies
npm install

# 2. Compile src/wasm/galvanic_physics.wat -> public/wasm/galvanic_physics.wasm
npm run compile:wasm

# 3. Verify .kiro specs, steering modes, hooks, MIT license & hygiene guardrails
npm run verify:compliance

# 4. Run all 8 fast-check Correctness Properties (960+ randomized runs) & unit tests
npm test

# 5. Launch local studio or build portable static bundle
npm run dev
npm run build
```

### Keyboard Shortcuts
- **`Space`**: Ignite Galvanic Pulse / Play & Pause Time-Travel Telemetry
- **`D`**: Toggle Side-by-Side Surgical Defibrillation / Resilience Wards Comparison
- **`M`**: Mute / Unmute Procedural WebAudio Stethoscope

---

## License & Copyright Cleanliness

Released under the **[MIT License](./LICENSE)**. All fonts (`Cinzel Decorative`, `Cormorant Garamond`, `JetBrains Mono`) are self-hosted under `SIL OFL 1.1`, and all shaders, vector crests, and acoustic waves are 100% original procedural code. See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for the complete open-source ledger.
