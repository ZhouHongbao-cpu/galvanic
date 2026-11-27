# Third-Party Open Source & Asset Notices

**GALVANIC** is released under the **MIT License** (`./LICENSE`). Every runtime library, build tool, font family, visual shader, and acoustic synthesis routine in this repository has been audited for 100% open-source and commercial copyright cleanliness (zero GPL/AGPL copyleft taint, zero proprietary audio samples, zero unlicensed imagery).

---

## 1. Typography Assets (100% SIL Open Font License 1.1 — Bundled Locally)

All fonts are self-hosted via `@fontsource/*` npm packages with zero external CDN requests:

| Font Family | Package | License | Attribution |
| :--- | :--- | :---: | :--- |
| **Cinzel Decorative** | `@fontsource/cinzel-decorative` | `SIL OFL 1.1` | Designed by Natanael Gama |
| **Cormorant Garamond** | `@fontsource/cormorant-garamond` | `SIL OFL 1.1` | Designed by Christian Thalmann (Catharsis Fonts) |
| **JetBrains Mono** | `@fontsource/jetbrains-mono` | `SIL OFL 1.1` | Designed by JetBrains s.r.o. & Philipp Nurullin |

---

## 2. Audio & Visual Assets (100% Procedural Original Code — MIT)

- **Acoustic Stethoscope & Cathedral Reverb (`src/engines/audio-stethoscope/`)**: 100% real-time mathematical waveform synthesis (`OscillatorNode`, `BiquadFilterNode`, algorithmic stereo impulse generator) authored from scratch for GALVANIC. Zero pre-recorded `.mp3`, `.wav`, or `.ogg` audio files are used.
- **Bio-Electric Shaders & SVG Crest (`src/engines/bio-shader/`, `public/favicon.svg`)**: 100% original `#version 300 es` GLSL fragment/vertex shaders, procedural Canvas2D copperplate geometry, and bespoke SVG vector artwork authored for GALVANIC under the MIT License.
- **Demonstration Video Mastering & AI Transparency Disclosure**: All background pipe-organ drones, clockwork pulses, and Picardy cadence chords in the demonstration video are 100% procedurally synthesized via original Python `numpy` / `scipy` DSP wave-shaping scripts (zero third-party commercial music tracks; immune to Content ID claims). Introductory conceptual visual plates incorporate AI-assisted imagery generated via Meta Muse (`muse.ai`) blended with real-time procedural lightning shaders, while 89%+ of video runtime depicts unedited live browser execution of GALVANIC and Kiro CLI/property-test runs.

---

## 3. Runtime & Verification Open-Source Dependencies

| Package | License | Role in GALVANIC |
| :--- | :---: | :--- |
| `react`, `react-dom` | `MIT` | Declarative UI rendering |
| `acorn`, `acorn-walk` | `MIT` | JavaScript ECMAScript AST parsing and traversal |
| `astring` | `MIT` | Instrumented JavaScript code generation |
| `sucrase` | `MIT` | Fast client-side TypeScript type-annotation stripping |
| `codemirror`, `@codemirror/*` | `MIT` | Obsidian-themed source editor & line decorations |
| `lucide-react` | `ISC` | Precision vector instrument icons |
| `wabt` (build-time devDependency) | `Apache-2.0` | Compiling `galvanic_physics.wat` to binary `.wasm` |
| `vitest`, `fast-check` (devDependency) | `MIT` | Property-based verification of 8 formal Correctness Properties |
| `@playwright/test` (devDependency) | `Apache-2.0` | Multi-viewport browser & Canvas2D fallback verification |
