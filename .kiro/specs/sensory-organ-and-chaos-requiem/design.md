# Technical Design Document — Sensory Organ, Chaos Requiem & Kiro MCP (`sensory-organ-and-chaos-requiem`)

## 1. Multi-Sensory & MCP Subsystem Architecture

```mermaid
flowchart TD
  Session["ChimeraAutopsySession + Active TelemetryFrame"] --> Viewport["OrganViewport.tsx"]
  Viewport -->|Primary GPU Path| GL["webglOrganRenderer.ts (#version 300 es SDF + fBm Arcs)"]
  Viewport -->|Zero-Crash Fallback| C2D["canvas2dFallbackRenderer.ts (Copperplate Engraving)"]

  Session --> Synth["stethoscopeSynth.ts (WebAudio 4-Voice DSP)"]
  Synth --> IR["impulseGenerator.ts (2.2s Stereo Cathedral Reverb)"]
  Synth --> Scope["CathodeOscilloscope.tsx (2048-pt AnalyserNode)"]

  ChaosCfg["ChaosScenario + ResilienceWards"] --> Sim["chaosSimulator.ts (Mulberry32 240-Step Discrete Engine)"]
  Sim --> Session

  Kiro["Kiro Agent (.kiro/settings/mcp.json)"] <-->|stdio JSON-RPC 2.0| MCP["mcp-server/index.mjs"]
```

## 2. Three-State Circuit Breaker & Chaos Queueing Model

```mermaid
stateDiagram-v2
  [*] --> CLOSED
  CLOSED --> OPEN : errorRate > 0.40 (Trip Ward, Fast-Fail Fallback)
  OPEN --> HALF_OPEN : cooldownSteps == 0 (Allow Probe Traffic)
  HALF_OPEN --> CLOSED : probeErrorRate < 0.15 (Restore Conduit)
  HALF_OPEN --> OPEN : probeErrorRate >= 0.15 (Re-isolate Fault)
```

At each discrete `50ms` window $t \in [0, 240)$:
- **Unguarded Mode**: Downstream latency/faults trigger upstream `retryMultiplier` ($3\times$) amplification, causing `queueBacklog` divergence across ingress gateways.
- **Resilience Wards Mode**: `OPEN` circuit breakers short-circuit failing downstream hops in `2ms` with graceful degraded responses, `Singleflight` collapses concurrent cache misses into `1` origin fill, and `Poison Quarantine` routes toxic payloads to `Dead-Letter Crypt` after `2` retries.

## 3. Formal Correctness Properties & PBT Mapping

### Property 7: Circuit Breaker Cascading Failure Suppression
- **Formal Statement**: *For any* chaos topology scenario, PRNG seed $s \in [1, 2^{31}-1]$, fault intensity $\phi \in [0.50, 0.98]$, and retry factor $r \in [2, 5]$, simulating with `enableResilienceWards = true` SHALL strictly reduce cumulative upstream dropped/failed requests and yield strictly higher cluster `vitalityScore` compared to `enableResilienceWards = false` under the exact same `(scenario, seed, phi, r)`.
- **Validates**: Requirement `3.1`
- **Automated Verification**: `tests/properties/chaos-and-mcp.property.test.ts` (`fast-check`, `numRuns: 120`)

### Property 8: MCP Diagnostic Determinism and Schema Completeness
- **Formal Statement**: *For any* valid source snippet or chaos simulation payload dispatched to `MCP_Server` tool handlers (`galvanic_autopsy_code`, `galvanic_simulate_chaos`, `galvanic_verify_kiro_specs`), invoking the handler twice with identical inputs SHALL return deeply equal, schema-complete JSON diagnostics with finite bounded scores (`0 <= vitalityScore <= 100`) and non-empty surgical prescriptions.
- **Validates**: Requirement `3.2`
- **Automated Verification**: `tests/properties/chaos-and-mcp.property.test.ts` (`fast-check`, `numRuns: 120`)
