import type { OrganNode, SynapseEdge } from '../../chimera-core/types';
import {
  ARC_FRAG_GLSL,
  ARC_VERT_GLSL,
  BG_FRAG_GLSL,
  BG_VERT_GLSL,
  NODE_FRAG_GLSL,
  NODE_VERT_GLSL,
} from './shaders.glsl';

export interface OrganRenderFrameParams {
  readonly nodes: readonly OrganNode[];
  readonly edges: readonly SynapseEdge[];
  readonly activeNodeId?: string;
  readonly activeEdgeId?: string;
  readonly hoveredNodeId?: string;
  readonly timeSec: number;
  readonly agitation: number;
  readonly vitalityScore: number;
  readonly compact?: boolean;
}

const MAX_RENDER_EDGES = 128;
const MAX_RENDER_NODES = 64;
const ARC_FLOATS_PER_VERT = 9;
const NODE_FLOATS_PER_VERT = 12;

// Module-static quad geometry — zero per-frame allocation (Steering Rule 1)
const QUAD_CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function writeHealthColorRgba(
  health: OrganNode['healthClass'],
  isActive: boolean,
  out: Float32Array,
): void {
  const boost = isActive ? 0.16 : 0;
  switch (health) {
    case 'necrotic':
      out[0] = Math.min(1, 0.79 + boost);
      out[1] = 0.165;
      out[2] = 0.227;
      out[3] = 1.0;
      break;
    case 'strained':
      out[0] = Math.min(1, 0.878 + boost);
      out[1] = 0.624;
      out[2] = 0.243;
      out[3] = 1.0;
      break;
    case 'calcified':
      out[0] = 0.38;
      out[1] = 0.365;
      out[2] = 0.34;
      out[3] = 0.86;
      break;
    case 'vital':
    default:
      out[0] = 0.22;
      out[1] = Math.min(1, 0.949 + boost);
      out[2] = 0.761;
      out[3] = 1.0;
      break;
  }
}

export class WebGLOrganRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly bgProg: WebGLProgram;
  private readonly arcProg: WebGLProgram;
  private readonly nodeProg: WebGLProgram;

  private readonly bgVao: WebGLVertexArrayObject;
  private readonly arcVao: WebGLVertexArrayObject;
  private readonly nodeVao: WebGLVertexArrayObject;
  private readonly arcVbo: WebGLBuffer;
  private readonly nodeVbo: WebGLBuffer;

  // Pre-allocated typed buffers — zero per-frame GC churn
  private readonly arcData = new Float32Array(MAX_RENDER_EDGES * 6 * ARC_FLOATS_PER_VERT);
  private readonly nodeData = new Float32Array(MAX_RENDER_NODES * 6 * NODE_FLOATS_PER_VERT);
  private readonly colorScratch = new Float32Array(4);
  private readonly nodeMap = new Map<string, OrganNode>();

  private constructor(
    gl: WebGL2RenderingContext,
    bgProg: WebGLProgram,
    arcProg: WebGLProgram,
    nodeProg: WebGLProgram,
    bgVao: WebGLVertexArrayObject,
    arcVao: WebGLVertexArrayObject,
    nodeVao: WebGLVertexArrayObject,
    arcVbo: WebGLBuffer,
    nodeVbo: WebGLBuffer,
  ) {
    this.gl = gl;
    this.bgProg = bgProg;
    this.arcProg = arcProg;
    this.nodeProg = nodeProg;
    this.bgVao = bgVao;
    this.arcVao = arcVao;
    this.nodeVao = nodeVao;
    this.arcVbo = arcVbo;
    this.nodeVbo = nodeVbo;
  }

  static tryCreate(canvas: HTMLCanvasElement): WebGLOrganRenderer | null {
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        premultipliedAlpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return null;
    }
    if (!gl) return null;

    const bgProg = linkProgram(gl, BG_VERT_GLSL, BG_FRAG_GLSL);
    const arcProg = linkProgram(gl, ARC_VERT_GLSL, ARC_FRAG_GLSL);
    const nodeProg = linkProgram(gl, NODE_VERT_GLSL, NODE_FRAG_GLSL);
    if (!bgProg || !arcProg || !nodeProg) return null;

    const bgVao = gl.createVertexArray();
    const bgVbo = gl.createBuffer();
    if (!bgVao || !bgVbo) return null;
    gl.bindVertexArray(bgVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, bgVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const bgPosLoc = gl.getAttribLocation(bgProg, 'a_pos');
    gl.enableVertexAttribArray(bgPosLoc);
    gl.vertexAttribPointer(bgPosLoc, 2, gl.FLOAT, false, 8, 0);

    const arcVao = gl.createVertexArray();
    const arcVbo = gl.createBuffer();
    if (!arcVao || !arcVbo) return null;
    gl.bindVertexArray(arcVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, arcVbo);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_RENDER_EDGES * 6 * ARC_FLOATS_PER_VERT * 4, gl.DYNAMIC_DRAW);
    const arcStride = ARC_FLOATS_PER_VERT * 4;
    const arcPosLoc = gl.getAttribLocation(arcProg, 'a_pos');
    const arcUvLoc = gl.getAttribLocation(arcProg, 'a_uv');
    const arcColLoc = gl.getAttribLocation(arcProg, 'a_color');
    const arcEngLoc = gl.getAttribLocation(arcProg, 'a_energy');
    gl.enableVertexAttribArray(arcPosLoc);
    gl.vertexAttribPointer(arcPosLoc, 2, gl.FLOAT, false, arcStride, 0);
    gl.enableVertexAttribArray(arcUvLoc);
    gl.vertexAttribPointer(arcUvLoc, 2, gl.FLOAT, false, arcStride, 8);
    gl.enableVertexAttribArray(arcColLoc);
    gl.vertexAttribPointer(arcColLoc, 4, gl.FLOAT, false, arcStride, 16);
    gl.enableVertexAttribArray(arcEngLoc);
    gl.vertexAttribPointer(arcEngLoc, 1, gl.FLOAT, false, arcStride, 32);

    const nodeVao = gl.createVertexArray();
    const nodeVbo = gl.createBuffer();
    if (!nodeVao || !nodeVbo) return null;
    gl.bindVertexArray(nodeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, nodeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_RENDER_NODES * 6 * NODE_FLOATS_PER_VERT * 4, gl.DYNAMIC_DRAW);
    const nodeStride = NODE_FLOATS_PER_VERT * 4;
    const nCenterLoc = gl.getAttribLocation(nodeProg, 'a_center');
    const nLocalLoc = gl.getAttribLocation(nodeProg, 'a_local');
    const nRadLoc = gl.getAttribLocation(nodeProg, 'a_radius');
    const nColLoc = gl.getAttribLocation(nodeProg, 'a_color');
    const nMetaLoc = gl.getAttribLocation(nodeProg, 'a_meta');
    gl.enableVertexAttribArray(nCenterLoc);
    gl.vertexAttribPointer(nCenterLoc, 2, gl.FLOAT, false, nodeStride, 0);
    gl.enableVertexAttribArray(nLocalLoc);
    gl.vertexAttribPointer(nLocalLoc, 2, gl.FLOAT, false, nodeStride, 8);
    gl.enableVertexAttribArray(nRadLoc);
    gl.vertexAttribPointer(nRadLoc, 1, gl.FLOAT, false, nodeStride, 16);
    gl.enableVertexAttribArray(nColLoc);
    gl.vertexAttribPointer(nColLoc, 4, gl.FLOAT, false, nodeStride, 20);
    gl.enableVertexAttribArray(nMetaLoc);
    gl.vertexAttribPointer(nMetaLoc, 3, gl.FLOAT, false, nodeStride, 36);

    gl.bindVertexArray(null);
    return new WebGLOrganRenderer(gl, bgProg, arcProg, nodeProg, bgVao, arcVao, nodeVao, arcVbo, nodeVbo);
  }

  renderFrame(width: number, height: number, params: OrganRenderFrameParams): void {
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.disable(gl.DEPTH_TEST);

    gl.disable(gl.BLEND);
    gl.useProgram(this.bgProg);
    gl.uniform2f(gl.getUniformLocation(this.bgProg, 'u_resolution'), width, height);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'u_time'), params.timeSec);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'u_agitation'), params.agitation);
    gl.uniform1f(gl.getUniformLocation(this.bgProg, 'u_vitality'), params.vitalityScore);
    gl.bindVertexArray(this.bgVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    this.nodeMap.clear();
    const nLimit = Math.min(params.nodes.length, MAX_RENDER_NODES);
    for (let i = 0; i < nLimit; i++) {
      this.nodeMap.set(params.nodes[i].id, params.nodes[i]);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    let arcVertCount = 0;
    const eLimit = Math.min(params.edges.length, MAX_RENDER_EDGES);
    for (let e = 0; e < eLimit; e++) {
      const edge = params.edges[e];
      const src = this.nodeMap.get(edge.sourceId);
      const dst = this.nodeMap.get(edge.targetId);
      if (!src || !dst) continue;

      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.001) continue;

      const isEdgeActive =
        edge.id === params.activeEdgeId ||
        dst.id === params.activeNodeId ||
        src.id === params.activeNodeId;
      const energy = Math.min(1, (isEdgeActive ? 0.92 : edge.arcIntensity) + params.agitation * 0.2);
      const halfWidth = 0.028 + energy * 0.024;
      const nx = (-dy / len) * halfWidth;
      const ny = (dx / len) * halfWidth;

      const r = edge.isPathological ? 0.85 : 0.22;
      const g = edge.isPathological ? 0.18 : 0.95;
      const b = edge.isPathological ? 0.26 : 0.76;
      const a = isEdgeActive ? 0.95 : 0.62;

      let ptr = arcVertCount * ARC_FLOATS_PER_VERT;
      ptr = this.writeArcVert(ptr, src.x + nx, src.y + ny, 0, 1, r, g, b, a, energy);
      ptr = this.writeArcVert(ptr, src.x - nx, src.y - ny, 0, -1, r, g, b, a, energy);
      ptr = this.writeArcVert(ptr, dst.x + nx, dst.y + ny, 1, 1, r, g, b, a, energy);
      ptr = this.writeArcVert(ptr, dst.x + nx, dst.y + ny, 1, 1, r, g, b, a, energy);
      ptr = this.writeArcVert(ptr, src.x - nx, src.y - ny, 0, -1, r, g, b, a, energy);
      this.writeArcVert(ptr, dst.x - nx, dst.y - ny, 1, -1, r, g, b, a, energy);
      arcVertCount += 6;
    }

    if (arcVertCount > 0) {
      gl.useProgram(this.arcProg);
      gl.uniform1f(gl.getUniformLocation(this.arcProg, 'u_time'), params.timeSec);
      gl.bindVertexArray(this.arcVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.arcVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.arcData.subarray(0, arcVertCount * ARC_FLOATS_PER_VERT));
      gl.drawArrays(gl.TRIANGLES, 0, arcVertCount);
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    let nodeVertCount = 0;
    const scaleFactor = params.compact ? 0.8 : 1.0;

    for (let i = 0; i < nLimit; i++) {
      const node = params.nodes[i];
      const isSelected = node.id === params.activeNodeId || node.id === params.hoveredNodeId;
      writeHealthColorRgba(node.healthClass, isSelected, this.colorScratch);
      const baseScale = nLimit <= 3 ? 0.185 : nLimit <= 6 ? 0.145 : 0.118;
      const radius =
        (baseScale + Math.min(0.045, node.complexityScore * 0.00045) + (isSelected ? 0.02 : 0)) *
        scaleFactor;
      const pulse = Math.min(1, node.pulseEnergy + (isSelected ? 0.55 : 0.1));
      const tumor = Math.min(1, node.complexityScore / 100);
      const isCalcified = node.healthClass === 'calcified' ? 1 : 0;

      let ptr = nodeVertCount * NODE_FLOATS_PER_VERT;
      for (let c = 0; c < 6; c++) {
        const corner = QUAD_CORNERS[c];
        this.nodeData[ptr] = node.x;
        this.nodeData[ptr + 1] = node.y;
        this.nodeData[ptr + 2] = corner[0];
        this.nodeData[ptr + 3] = corner[1];
        this.nodeData[ptr + 4] = radius;
        this.nodeData[ptr + 5] = this.colorScratch[0];
        this.nodeData[ptr + 6] = this.colorScratch[1];
        this.nodeData[ptr + 7] = this.colorScratch[2];
        this.nodeData[ptr + 8] = this.colorScratch[3];
        this.nodeData[ptr + 9] = pulse;
        this.nodeData[ptr + 10] = tumor;
        this.nodeData[ptr + 11] = isCalcified;
        ptr += NODE_FLOATS_PER_VERT;
      }
      nodeVertCount += 6;
    }

    if (nodeVertCount > 0) {
      gl.useProgram(this.nodeProg);
      gl.uniform2f(gl.getUniformLocation(this.nodeProg, 'u_resolution'), width, height);
      gl.uniform1f(gl.getUniformLocation(this.nodeProg, 'u_time'), params.timeSec);
      gl.bindVertexArray(this.nodeVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.nodeData.subarray(0, nodeVertCount * NODE_FLOATS_PER_VERT));
      gl.drawArrays(gl.TRIANGLES, 0, nodeVertCount);
    }

    gl.bindVertexArray(null);
  }

  private writeArcVert(
    ptr: number,
    px: number,
    py: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number,
    a: number,
    energy: number,
  ): number {
    this.arcData[ptr] = px;
    this.arcData[ptr + 1] = py;
    this.arcData[ptr + 2] = u;
    this.arcData[ptr + 3] = v;
    this.arcData[ptr + 4] = r;
    this.arcData[ptr + 5] = g;
    this.arcData[ptr + 6] = b;
    this.arcData[ptr + 7] = a;
    this.arcData[ptr + 8] = energy;
    return ptr + ARC_FLOATS_PER_VERT;
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteBuffer(this.arcVbo);
    gl.deleteBuffer(this.nodeVbo);
    gl.deleteVertexArray(this.bgVao);
    gl.deleteVertexArray(this.arcVao);
    gl.deleteVertexArray(this.nodeVao);
    gl.deleteProgram(this.bgProg);
    gl.deleteProgram(this.arcProg);
    gl.deleteProgram(this.nodeProg);
  }
}
