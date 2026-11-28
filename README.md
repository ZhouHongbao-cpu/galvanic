# GALVANIC

> **Frankenstein Bio-Electric Code Autopsy & Distributed Chaos Organ Studio**  
> *Kiroween 2026 Submission · Primary Track: **Frankenstein***
>
> **Live Studio (Zero Setup, 15s Play)**: [https://zhouhongbao-cpu.github.io/galvanic/](https://zhouhongbao-cpu.github.io/galvanic/) · **Repository**: [https://github.com/ZhouHongbao-cpu/galvanic](https://github.com/ZhouHongbao-cpu/galvanic) · **Kiro Specs**: [`./.kiro/`](./.kiro) · **License**: [MIT](./LICENSE)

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
    Cert["Victorian Copperplate SVG + 2x Retina PNG Certificate Exporter"]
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
1. **Engine 1 — Hand-Authored `.wat` -> Binary `.wasm` Physics & Entropy Kernel (`src/wasm/`)**: Compiled via `wabt` (`scripts/compile-wasm.mjs`) into `public/wasm/galvanic_physics.wasm` (`1,981 bytes`, with an embedded byte-identical fallback). Computes pairwise Coulomb repulsion, Hooke synaptic springs, damped semi-implicit Euler integration strictly bounded in `[-0.88, +0.88]`, and exact telemetry Shannon information entropy $H = -\sum p_i \log_2(p_i)$.
2. **Engine 2 — Compiler AST Vivisector & Distributed Chaos Simulator (`src/engines/ast-vivisector/`, `src/engines/chaos-requiem/`)**:
   - **Mode I (`Code Vivisector`)**: Strips TypeScript annotations via `sucrase`, parses ECMAScript ASTs via `acorn`, computes per-function McCabe cyclomatic complexity, pinpoints unreachable post-terminator dead tissue, rewrites ASTs with lossless `try/finally` `__g_probe` / `__g_loop` hooks via `astring` (supporting `async/await`, generators, ES6 classes, and destructuring), and executes code inside an isolated Web Worker guarded by a `20,000`-step soft breaker and `1,500ms` hard `worker.terminate()` watchdog. One click on **Surgical Defibrillation** places pathological tissue side-by-side against its refactored cure (with live editable right-chamber source & automated AST dead-code purification).
   - **Mode II (`Chaos Requiem`)**: Repurposes the exact same WASM, shader, and audio pipeline to simulate *Midnight Cache Stampedes*, *Cascading Retry Apocalypses*, and *Poison Message Floods*, proving how **Three-State Circuit Breakers**, **Singleflight Coalescing**, and **Bulkheads** contain cluster meltdowns.
3. **Engine 3 — Zero-GC Dual-Pipeline `WebGL2` Bio-Shaders + `Canvas2D` Copperplate Engraving (`src/engines/bio-shader/`)**: Custom `#version 300 es` shaders render etched Victorian brass astrolabes, noise-displaced Tesla arcs, and harmonic SDF cardiac chambers—automatically falling back to a retina `Canvas2D` copperplate renderer on headless or GPU-constrained devices (`?renderer=canvas2d`) with paired `webglcontextlost` / `webglcontextrestored` recovery.
4. **Engine 4 — Procedural `WebAudio` Diagnostic Stethoscope (`src/engines/audio-stethoscope/`)**: Synthesizes 100% of audio mathematically in real time with zero external audio files: adaptive `64–168 BPM` cardiac `Lub-Dub` bass, D-harmonic-minor call-stack pipe organ chords routed through a procedural 2.2-second stereo Gothic cathedral impulse response, band-passed Geiger loop crackles, and a `D3–G#3–D4` medieval tritone alarm bell upon watchdog halts.
5. **Engine 5 — Zero-Credential Local Kiro MCP Server (`mcp-server/index.mjs`)**: Standard stdio JSON-RPC 2.0 MCP server pre-wired in `.kiro/settings/mcp.json`, exposing `galvanic_autopsy_code`, `galvanic_simulate_chaos`, and `galvanic_verify_kiro_specs` directly to the Kiro agent loop with 100% algorithmic parity against the browser studio.

---

## Built-in Specimens & Distributed Chaos Catalog

### Mode I: `Code Vivisector` Curated Amber Specimens
| Specimen | Pathological Anatomy (Left Chamber) | Surgical Defibrillation Cure (Right Chamber) | Verified Forensic Delta |
| :--- | :--- | :--- | :--- |
| **`#01` The Exponential Plague** | Unmemoized dual-branching `fibPlague(9)` recursion storm (`218` probe steps) | Linear $O(n)$ state-machine progression `fibVital(9)` (`12` probe steps) | **`-94.5%` Execution Steps** · Exact `Object.is` return parity (`34`) |
| **`#02` The Necrotic Monolith** | 6-level `if/else` Pyramid of Doom (`McCabe 16`) + `7` lines of post-`return` dead code | Guard clauses + pure regional policy helpers (`Peak McCabe 4`, `0` dead lines) | **`-75.0%` Peak McCabe** · **`+63` Vitality pts** (`29 → 92`) · Proven across 120+ random `OrderLedger` inputs |
| **`#03` Infinite Seizure** | Mutual recursion `daemonAlpha <-> daemonBeta` with inverted convergence sign | Strictly monotonic decay toward base invariant | **Worker Watchdog Halts Runaway Loop** (`8/100` crimson seizure -> `100/100` vital cure) |
| **`#04` Quadratic Thrombosis** | Triple-nested linear array scans ($O(n^3)$ inner-loop Geiger crackle) | Constant-time `Set` indexing in a single linear pass ($O(n)$) | **Eliminates Polynomial Loop Thrombosis** · Exact output array parity |

### Mode II: `Chaos Requiem` Distributed Outage Scenarios
| Scenario | Unguarded Failure Cascade | Active Resilience Wards | Cluster SLA Lift |
| :--- | :--- | :--- | :--- |
| **`#01` Midnight Cache Stampede** | Hot-key TTL expiration slams `Primary Ledger DB` (`420 QPS` cap vs `2,400+` storm) | **Singleflight Request Coalescing + Stale-While-Revalidate** | **`~31%` → `99.8%` SLA** |
| **`#02` Cascading Retry Apocalypse** | `500ms` Fraud-Oracle tail spike triggers `3x` synchronous upstream retry amplification | **Three-State Adaptive Circuit Breaker (`OPEN` fast-fail) + Bulkhead** | **`40.31%` → `99.79%` (`~99.8%`) SLA** |
| **`#03` Poison Message Flood** | Malformed payload NACK-loops at broker head-of-line, starving Worker Guilds | **Poison Quarantine (`maxAttempts = 2` -> `Dead-Letter Crypt`) + Token Bucket** | **`~36%` → `99.8%` SLA** |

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
| **P4** | AST probe instrumentation preserves `Object.is` equivalence across generated JS functions, `const`/destructuring, `async`, & classes | `vivisector.property.test.ts` |
| **P5** | Static autopsy flags unreachable post-terminator dead code & watchdog halts unbounded loops deterministically | `vivisector.property.test.ts` |
| **P6** | Surgical Defibrillation strictly increases `vitalityScore`, clears dead tissue, & preserves `Specimen #02` billing equivalence | `vivisector.property.test.ts` |
| **P7** | Engaging Chaos Resilience Wards strictly suppresses upstream failed requests across arbitrary Mulberry32 seeds | `chaos-and-mcp.property.test.ts` |
| **P8** | Local MCP stdio server guarantees deterministic idempotence & 100% metric parity with frontend AST and Chaos engines | `chaos-and-mcp.property.test.ts` |

### 2. Multi-Mode Kiro Steering (`always`, `fileMatch`, `manual`)
Under [`.kiro/steering/`](./.kiro/steering), five scoped governance documents keep every subsystem aligned:
- `product.md`, `tech.md`, `structure.md` (`inclusion: always`) enforce unidirectional architecture and zero external credentials.
- `shader-wasm-dsp-rules.md` (`inclusion: fileMatch` on `src/{wasm,engines}/**/*`) enforces pre-allocated typed buffers (zero per-frame GC churn) and click-free `AudioParam.setTargetAtTime` envelopes.
- `gothic-ui-audit-ritual.md` (`inclusion: manual`) provides an on-demand 1890s Victorian obsidian & brass visual accessibility audit (`15.8:1` bone-on-obsidian contrast).

### 3. Dual-Generation Kiro Agent Hooks & Hard Exit-Code-2 Guardrails
Under [`.kiro/hooks/`](./.kiro/hooks), both IDE `*.kiro.hook` definitions and Kiro CLI `hooks.json` (`version: "v1"`) automatically run `fast-check` property suites upon engine edits and invoke `scripts/verify-kiro-compliance.mjs --strict-exit2` (`PreToolUse` / `PreTaskExec`)—blocking any change that would ignore `.kiro/` or violate spec traceability.

---

## Try the Native Kiro MCP Server in 5 Seconds

Verify the bundled zero-credential stdio MCP server (`mcp-server/index.mjs`, pre-configured in [`.kiro/settings/mcp.json`](./.kiro/settings/mcp.json)) directly from your terminal:

```bash
node -e 'const {spawn}=require("child_process");const p=spawn(process.execPath,["./mcp-server/index.mjs"]);p.stdout.pipe(process.stdout);p.stdin.end(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"galvanic_autopsy_code",arguments:{code:"function demo(x){ if(x>0){ return x; const dead=1; } return 0; }"}}})+ "\n");'
```

Sample deterministic JSON-RPC 2.0 response (`vitalityScore: 82`, `maxCyclomatic: 2`, `deadCodeLines: [1]`):

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"ok\": true,\n  \"vitalityScore\": 82,\n  \"maxCyclomatic\": 2,\n  \"deadCodeLines\": [1],\n  \"surgicalPrescriptions\": [\n    \"Excise unreachable calcified statements on lines: 1.\"\n  ]\n}"
      }
    ],
    "isError": false
  }
}
```

---

## Quick Start & Full Verification Suite

```bash
# 1. Install dependencies
npm install

# 2. Compile src/wasm/galvanic_physics.wat -> public/wasm/galvanic_physics.wasm
npm run compile:wasm

# 3. Verify .kiro specs, steering modes, hooks, MIT license & hygiene guardrails
npm run verify:compliance

# 4. Run all 8 fast-check Correctness Properties (960+ randomized runs), MCP stdio & unit tests
npm test

# 5. Build portable static bundle & run multi-viewport Playwright E2E suite
npm run build
npx playwright test
```

### Keyboard Shortcuts & Export Capabilities
- **`Space`**: Ignite Galvanic Pulse / Play & Pause Time-Travel Telemetry
- **`D`**: Toggle Side-by-Side Surgical Defibrillation / Resilience Wards Comparison
- **`M`**: Mute / Unmute Procedural WebAudio Stethoscope
- **Header Exports**: Instant zero-backend **FNV-1a URL Hash Permalink**, vector **SVG Certificate**, and **2x Retina (`1800×1040`) PNG Certificate**

---

## License & Copyright Cleanliness

Released under the **[MIT License](./LICENSE)**. All fonts (`Cinzel Decorative`, `Cormorant Garamond`, `JetBrains Mono`) are self-hosted under `SIL OFL 1.1`, and all shaders, vector crests, and acoustic waves are 100% original procedural code. See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for the complete open-source and transparency ledger.
