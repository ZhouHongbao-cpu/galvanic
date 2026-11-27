import { GALVANIC_WASM_BASE64 } from './wasmEmbedded';
import type { OrganNode, SynapseEdge } from '../chimera-core/types';

export interface GalvanicWasmExports {
  memory: WebAssembly.Memory;
  step_organ_layout: (nodeCount: number, edgeCount: number, dt: number, agitation: number) => void;
  compute_shannon_entropy: (countsPtr: number, bucketCount: number, total: number) => number;
}

export interface GalvanicPhysicsKernel {
  readonly backend: 'wasm-binary' | 'ts-parity';
  stepOrganLayout(nodes: OrganNode[], edges: SynapseEdge[], dt: number, agitation: number): void;
  computeShannonEntropy(counts: readonly number[]): number;
}

const NODE_BASE_BYTES = 0;
const EDGE_BASE_BYTES = 2048;
const HIST_BASE_BYTES = 4096;
const MAX_WASM_NODES = 64;
const MAX_WASM_EDGES = 128;
const MAX_HIST_BUCKETS = 256;

let singletonKernel: GalvanicPhysicsKernel | null = null;
let wasmPhaseTs = 0;

function clampCoord(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v < -0.88) return -0.88;
  if (v > 0.88) return 0.88;
  return v;
}

function clampVel(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v < -3.2) return -3.2;
  if (v > 3.2) return 3.2;
  return v;
}

function decodeBase64Bytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function createWasmBackedKernel(exports: GalvanicWasmExports): GalvanicPhysicsKernel {
  const f32View = new Float32Array(exports.memory.buffer);
  const i32View = new Int32Array(exports.memory.buffer);
  const idToIndex = new Map<string, number>();

  return {
    backend: 'wasm-binary',
    stepOrganLayout(nodes: OrganNode[], edges: SynapseEdge[], dt: number, agitation: number): void {
      const nCount = Math.min(nodes.length, MAX_WASM_NODES);
      if (nCount <= 0) return;

      idToIndex.clear();
      for (let i = 0; i < nCount; i++) {
        const n = nodes[i];
        idToIndex.set(n.id, i);
        const base = NODE_BASE_BYTES / 4 + i * 6;
        f32View[base] = clampCoord(n.x);
        f32View[base + 1] = clampCoord(n.y);
        f32View[base + 2] = clampVel(n.vx);
        f32View[base + 3] = clampVel(n.vy);
        f32View[base + 4] = 1.0 + Math.max(0, Math.min(n.complexityScore, 100)) * 0.015;
        f32View[base + 5] = Number.isFinite(n.pulseEnergy) ? n.pulseEnergy : 0;
      }

      let validEdges = 0;
      const eLimit = Math.min(edges.length, MAX_WASM_EDGES);
      for (let e = 0; e < eLimit; e++) {
        const edge = edges[e];
        const sIdx = idToIndex.get(edge.sourceId);
        const dIdx = idToIndex.get(edge.targetId);
        if (sIdx !== undefined && dIdx !== undefined && sIdx !== dIdx) {
          const eBase = EDGE_BASE_BYTES / 4 + validEdges * 3;
          i32View[eBase] = sIdx;
          i32View[eBase + 1] = dIdx;
          f32View[eBase + 2] = edge.isPathological ? 0.24 : 0.34;
          validEdges++;
        }
      }

      exports.step_organ_layout(nCount, validEdges, dt, agitation);

      for (let i = 0; i < nCount; i++) {
        const n = nodes[i];
        const base = NODE_BASE_BYTES / 4 + i * 6;
        n.x = clampCoord(f32View[base]);
        n.y = clampCoord(f32View[base + 1]);
        n.vx = clampVel(f32View[base + 2]);
        n.vy = clampVel(f32View[base + 3]);
        n.pulseEnergy = Math.max(0, Math.min(1, f32View[base + 5]));
      }
    },

    computeShannonEntropy(counts: readonly number[]): number {
      const bCount = Math.min(counts.length, MAX_HIST_BUCKETS);
      if (bCount <= 1) return 0;
      let total = 0;
      const hBase = HIST_BASE_BYTES / 4;
      for (let i = 0; i < bCount; i++) {
        const v = Math.max(0, Math.floor(Number.isFinite(counts[i]) ? counts[i] : 0));
        i32View[hBase + i] = v;
        total += v;
      }
      if (total <= 0) return 0;
      const result = exports.compute_shannon_entropy(HIST_BASE_BYTES, bCount, total);
      return Number.isFinite(result) && result >= 0 ? result : 0;
    },
  };
}

export function createTsParityKernel(): GalvanicPhysicsKernel {
  return {
    backend: 'ts-parity',
    stepOrganLayout(nodes: OrganNode[], edges: SynapseEdge[], dt: number, agitation: number): void {
      const nCount = Math.min(nodes.length, MAX_WASM_NODES);
      if (nCount <= 0) return;
      const safeDt = Math.max(0.0005, Math.min(0.05, Number.isFinite(dt) ? dt : 0.016));
      const safeAg = Math.max(0, Math.min(1, Number.isFinite(agitation) ? agitation : 0));
      wasmPhaseTs = (wasmPhaseTs + safeDt * 6.2) % 6283.185;

      const idMap = new Map<string, number>();
      for (let i = 0; i < nCount; i++) {
        const n = nodes[i];
        n.x = clampCoord(n.x);
        n.y = clampCoord(n.y);
        n.vx = clampVel(n.vx);
        n.vy = clampVel(n.vy);
        idMap.set(n.id, i);
      }

      for (let i = 0; i < nCount; i++) {
        const ni = nodes[i];
        const mass = 1.0 + Math.max(0, Math.min(ni.complexityScore, 100)) * 0.015;
        let fx = ni.x * -1.85;
        let fy = ni.y * -1.85;
        const ang = wasmPhaseTs + i * 2.3999632;
        fx += safeAg * 0.55 * Math.cos(ang);
        fy += safeAg * 0.55 * Math.sin(ang * 1.31);

        for (let j = 0; j < nCount; j++) {
          if (i === j) continue;
          const nj = nodes[j];
          let dx = ni.x - nj.x;
          let dy = ni.y - nj.y;
          if (dx === 0 && dy === 0) {
            dx = 0.012;
            dy = (i - j) * 0.005;
          }
          const distSq = Math.max(dx * dx + dy * dy, 0.0036);
          const rep = 0.032 / distSq;
          fx += dx * rep;
          fy += dy * rep;
        }
        ni.vx += safeDt * (fx / mass);
        ni.vy += safeDt * (fy / mass);
      }

      for (const edge of edges) {
        const s = idMap.get(edge.sourceId);
        const d = idMap.get(edge.targetId);
        if (s === undefined || d === undefined || s === d) continue;
        const ns = nodes[s];
        const nd = nodes[d];
        const dx = nd.x - ns.x;
        const dy = nd.y - ns.y;
        const dist = Math.sqrt(Math.max(dx * dx + dy * dy, 0.0001));
        const restLen = edge.isPathological ? 0.24 : 0.34;
        const stretch = (dist - restLen) * 3.4 * safeDt;
        const ux = dx / dist;
        const uy = dy / dist;
        ns.vx += ux * stretch;
        ns.vy += uy * stretch;
        nd.vx -= ux * stretch;
        nd.vy -= uy * stretch;
      }

      for (let i = 0; i < nCount; i++) {
        const n = nodes[i];
        n.vx = clampVel(n.vx * 0.84);
        n.vy = clampVel(n.vy * 0.84);
        n.x = clampCoord(n.x + n.vx * safeDt);
        n.y = clampCoord(n.y + n.vy * safeDt);
        n.pulseEnergy = Math.max(0, Math.min(1, (Number.isFinite(n.pulseEnergy) ? n.pulseEnergy : 0) * 0.92));
      }
    },

    computeShannonEntropy(counts: readonly number[]): number {
      const bCount = Math.min(counts.length, MAX_HIST_BUCKETS);
      if (bCount <= 1) return 0;
      let sum = 0;
      for (let i = 0; i < bCount; i++) {
        const v = Math.max(0, Math.floor(Number.isFinite(counts[i]) ? counts[i] : 0));
        sum += v;
      }
      if (sum <= 0) return 0;
      let acc = 0;
      for (let i = 0; i < bCount; i++) {
        const v = Math.max(0, Math.floor(Number.isFinite(counts[i]) ? counts[i] : 0));
        if (v > 0) {
          const p = v / sum;
          acc -= p * Math.log2(p);
        }
      }
      return Math.max(0, acc);
    },
  };
}

export function getGalvanicPhysicsKernelSync(): GalvanicPhysicsKernel {
  if (singletonKernel) return singletonKernel;

  if (GALVANIC_WASM_BASE64 && GALVANIC_WASM_BASE64.length > 32) {
    try {
      const bytes = decodeBase64Bytes(GALVANIC_WASM_BASE64);
      const mod = new WebAssembly.Module(bytes as BufferSource);
      const instance = new WebAssembly.Instance(mod, {
        math: { log2: Math.log2, sin: Math.sin, cos: Math.cos },
      });
      singletonKernel = createWasmBackedKernel(instance.exports as unknown as GalvanicWasmExports);
      return singletonKernel;
    } catch {
      // Fall through cleanly to TS parity kernel
    }
  }

  singletonKernel = createTsParityKernel();
  return singletonKernel;
}

export async function initGalvanicWasmAsync(): Promise<GalvanicPhysicsKernel> {
  if (singletonKernel && singletonKernel.backend === 'wasm-binary') {
    return singletonKernel;
  }

  if (typeof fetch === 'function' && typeof window !== 'undefined') {
    try {
      const res = await fetch('./wasm/galvanic_physics.wasm');
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const { instance } = await WebAssembly.instantiate(buf, {
          math: { log2: Math.log2, sin: Math.sin, cos: Math.cos },
        });
        singletonKernel = createWasmBackedKernel(instance.exports as unknown as GalvanicWasmExports);
        return singletonKernel;
      }
    } catch {
      // Embedded synchronous WASM handles offline / file-protocol execution seamlessly
    }
  }

  return getGalvanicPhysicsKernelSync();
}
