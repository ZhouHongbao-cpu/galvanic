# Technical Design Document — Chimera Telemetry Core (`chimera-telemetry-core`)

## 1. Architectural Overview

`Chimera_Core` enforces strict separation between **domain producers** (`ast-vivisector`, `chaos-requiem`) and **sensory consumers** (`bio-shader`, `audio-stethoscope`, `ForensicDossierPanel`). Both domains emit an immutable `ChimeraAutopsySession` contract consumed identically by downstream engines.

```mermaid
flowchart LR
  subgraph Producers["Domain Producers"]
    A["Code Vivisector (AST + Worker)"]
    B["Chaos Requiem (Mulberry32 PRNG)"]
  end
  subgraph Core["Chimera Telemetry Core"]
    C["ChimeraAutopsySession Contract"]
    D["WASM Physics & Entropy Kernel (.wat -> .wasm)"]
    E["Peak-Preserving TimelineStore"]
    F["FNV-1a Base64URL PermalinkCodec"]
  end
  subgraph Consumers["Sensory & Agent Consumers"]
    G["WebGL2 / Canvas2D OrganViewport"]
    H["WebAudio DSP StethoscopeSynth"]
    I["SurgicalSplitArena & Dossier"]
  end
  A --> C
  B --> C
  C --> D
  C --> E
  C <--> F
  D --> G
  E --> G
  E --> H
  C --> I
```

## 2. WebAssembly Linear Memory Layout (`galvanic_physics.wat`)

Single shared `WebAssembly.Memory` page (`64 KiB`, zero dynamic allocation inside render loop):

| Byte Offset | Capacity | Structure | Field Semantics |
| :--- | :--- | :--- | :--- |
| `0x0000` (`0`) | `64 * 24 = 1536 B` | `NodeState[64]` (`6 x f32`) | `[0]: x`, `[4]: y`, `[8]: vx`, `[12]: vy`, `[16]: mass`, `[20]: pulse` |
| `0x0800` (`2048`) | `128 * 12 = 1536 B` | `EdgeState[128]` | `[0]: srcIdx (i32)`, `[4]: dstIdx (i32)`, `[8]: restLen (f32)` |
| `0x1000` (`4096`) | `256 * 4 = 1024 B` | `Histogram[256]` (`i32`) | Visit counts per organ node / transition bucket for Shannon entropy |

### Force Integration & Clamping Law
For each node $i \in [0, N)$:
1. **Coulomb Repulsion**: $\vec{F}_{\text{rep}}(i, j) = k_r \cdot \frac{\vec{p}_i - \vec{p}_j}{\max(\|\vec{p}_i - \vec{p}_j\|^2, 0.0025)}$
2. **Hooke Synapse Spring**: $\vec{F}_{\text{spring}}(e) = k_s \cdot (\|\vec{p}_{\text{dst}} - \vec{p}_{\text{src}}\| - L_0) \cdot \hat{u}$
3. **Centripetal Containment & Galvanic Tremor**: $\vec{F}_{\text{center}}(i) = -k_c \vec{p}_i + \alpha \cdot \text{tremor}(i)$
4. **Damped Semi-Implicit Euler & Hard Viewport Clamp**:
   $$\vec{v}_i' = (\vec{v}_i + \Delta t \cdot \vec{F}_i / m_i) \cdot 0.84, \quad x_i' = \text{clamp}(x_i + \Delta t \cdot v_{x,i}', -0.88, +0.88)$$

### Shannon Entropy Formulation
Given active bucket visit counts $\{c_0, c_1, \dots, c_{K-1}\}$ with total $T = \sum c_k > 0$:
$$H = -\sum_{k: c_k > 0} \left(\frac{c_k}{T}\right) \log_2\left(\frac{c_k}{T}\right) \in [0, \log_2(K)]$$

## 3. Formal Correctness Properties & PBT Mapping

### Property 1: WebAssembly Spatial Boundedness and Entropy Non-Negativity
- **Formal Statement**: *For any* valid graph of $N \in [1, 64]$ nodes with finite initial coordinates, arbitrary valid edge indices, time step $\Delta t \in (0.001, 0.05]$, and agitation $\alpha \in [0, 1]$, invoking `step_organ_layout` SHALL produce finite coordinates $(x_i, y_i) \in [-0.88, 0.88]^2$ free of `NaN` or `Infinity`; furthermore, *for any* positive integer histogram of $K \in [1, 128]$ active buckets, `compute_shannon_entropy` SHALL return $0 \le H \le \log_2(K) + 10^{-4}$.
- **Validates**: Requirements `1.1`, `1.2`, `1.3`
- **Automated Verification**: `tests/properties/core-chimera.property.test.ts` (`fast-check`, `numRuns: 120`)

### Property 2: Permalink Serialization Round-Trip Identity and Corruption Resilience
- **Formal Statement**: *For any* valid `WorkspacePermalinkState` containing arbitrary UTF-8 source strings, application domain, chaos fault toggles, and surgical diff flags, `decodePermalink(encodePermalink(state))` SHALL deeply equal `state`; and *for any* arbitrary mutated, truncated, or random string $s$, `decodePermalink(s)` SHALL return `null` or a valid state without throwing.
- **Validates**: Requirements `2.1`, `2.2`, `2.3`
- **Automated Verification**: `tests/properties/core-chimera.property.test.ts` (`fast-check`, `numRuns: 120`)

### Property 3: Peak-Preserving Trace Downsampling Invariant
- **Formal Statement**: *For any* non-empty `TelemetryFrame[]` trace with strictly increasing `stepIndex` and length $L > \text{maxFrames}$ ($\text{maxFrames} \ge 8$), `downsampleTelemetryFrames(frames, maxFrames)` SHALL output $\le \text{maxFrames}$ frames with strictly increasing `stepIndex`, retain `frames[0]` and `frames[L - 1]`, and preserve the exact maximum `stackDepth` present in the raw trace.
- **Validates**: Requirements `3.1`, `3.2`
- **Automated Verification**: `tests/properties/core-chimera.property.test.ts` (`fast-check`, `numRuns: 120`)
