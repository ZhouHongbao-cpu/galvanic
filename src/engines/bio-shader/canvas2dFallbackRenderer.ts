import type { OrganNode } from '../../chimera-core/types';
import type { OrganRenderFrameParams } from './webglOrganRenderer';

function ndcToScreen(nx: number, ny: number, w: number, h: number): [number, number] {
  const sx = (nx * 0.5 + 0.5) * w;
  const sy = (-ny * 0.5 + 0.5) * h;
  return [sx, sy];
}

function paletteForHealth(health: OrganNode['healthClass']): {
  stroke: string;
  glow: string;
  fill: string;
} {
  switch (health) {
    case 'necrotic':
      return { stroke: '#C92A3A', glow: 'rgba(201, 42, 58, 0.45)', fill: '#2B0D14' };
    case 'strained':
      return { stroke: '#E09F3E', glow: 'rgba(224, 159, 62, 0.38)', fill: '#281E10' };
    case 'calcified':
      return { stroke: '#767065', glow: 'rgba(118, 112, 101, 0.22)', fill: '#1B1A19' };
    case 'vital':
    default:
      return { stroke: '#38F2C2', glow: 'rgba(56, 242, 194, 0.40)', fill: '#0C2422' };
  }
}

export function renderCanvas2DOrganScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: OrganRenderFrameParams,
  labelsOnly = false,
): void {
  ctx.clearRect(0, 0, width, height);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);

  if (!labelsOnly) {
    const bgGrad = ctx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, minDim * 0.72);
    bgGrad.addColorStop(0, '#121622');
    bgGrad.addColorStop(0.65, '#0A0C12');
    bgGrad.addColorStop(1, '#07080C');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(200, 164, 93, 0.24)';
    ctx.lineWidth = 1;
    for (const frac of [0.18, 0.32, 0.44]) {
      ctx.beginPath();
      ctx.arc(0, 0, minDim * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(params.timeSec * 0.05);
    ctx.strokeStyle = 'rgba(212, 175, 99, 0.32)';
    for (let t = 0; t < 36; t++) {
      const a = (t / 36) * Math.PI * 2;
      const rIn = minDim * 0.43;
      const rOut = minDim * (t % 3 === 0 ? 0.455 : 0.444);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      ctx.stroke();
    }
    ctx.restore();

    const nodeLookup = new Map<string, OrganNode>();
    for (const n of params.nodes) nodeLookup.set(n.id, n);

    for (const edge of params.edges) {
      const src = nodeLookup.get(edge.sourceId);
      const dst = nodeLookup.get(edge.targetId);
      if (!src || !dst) continue;
      const [x1, y1] = ndcToScreen(src.x, src.y, width, height);
      const [x2, y2] = ndcToScreen(dst.x, dst.y, width, height);
      const isActive =
        edge.id === params.activeEdgeId ||
        dst.id === params.activeNodeId ||
        src.id === params.activeNodeId;
      const stroke = edge.isPathological ? '#C92A3A' : '#38F2C2';

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.globalAlpha = isActive ? 0.92 : 0.52;
      ctx.lineWidth = isActive ? 2.4 : 1.4;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = isActive ? 14 : 6;

      const segments = 8;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const env = Math.sin(t * Math.PI);
        const wave =
          Math.sin(s * 3.7 + params.timeSec * (isActive ? 16 : 6)) *
          (isActive ? 9 : 4) *
          env;
        ctx.lineTo(x1 + dx * t + nx * wave, y1 + dy * t + ny * wave);
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }

    const count = params.nodes.length;
    for (const node of params.nodes) {
      const [sx, sy] = ndcToScreen(node.x, node.y, width, height);
      const isSelected = node.id === params.activeNodeId || node.id === params.hoveredNodeId;
      const pal = paletteForHealth(node.healthClass);
      const baseR = (count <= 3 ? 34 : count <= 6 ? 27 : 22) + (isSelected ? 5 : 0);
      const beat =
        node.healthClass === 'calcified'
          ? 0
          : Math.sin(params.timeSec * (3.2 + node.complexityScore * 0.05)) * 2.5;
      const r = Math.max(14, baseR + beat);

      ctx.save();
      const grad = ctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r * 1.45);
      grad.addColorStop(0, pal.fill);
      grad.addColorStop(0.7, pal.glow);
      grad.addColorStop(1, 'rgba(7, 8, 12, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.fill;
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = isSelected ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(212, 175, 99, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const node of params.nodes) {
    const [sx, sy] = ndcToScreen(node.x, node.y, width, height);
    const isSelected = node.id === params.activeNodeId || node.id === params.hoveredNodeId;
    const pal = paletteForHealth(node.healthClass);
    const labelY = sy + (params.nodes.length <= 3 ? 44 : 36);

    ctx.font = `${isSelected ? '600' : '500'} 11.5px "JetBrains Mono", Consolas, monospace`;
    const textLabel = node.label.length > 22 ? `${node.label.slice(0, 20)}..` : node.label;
    const pillW = Math.max(64, ctx.measureText(textLabel).width + 16);

    ctx.fillStyle = 'rgba(7, 8, 12, 0.84)';
    ctx.strokeStyle = isSelected ? pal.stroke : 'rgba(200, 164, 93, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(sx - pillW / 2, labelY - 10, pillW, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#FFFFFF' : '#EDE6D6';
    ctx.fillText(textLabel, sx, labelY + 0.5);

    ctx.font = '700 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = pal.stroke;
    const badgeText =
      node.circuitState && node.circuitState !== 'CLOSED'
        ? node.circuitState
        : node.healthClass === 'calcified'
          ? 'DEAD'
          : `C:${node.cyclomaticRaw}`;
    ctx.fillText(badgeText, sx, sy);
  }
  ctx.restore();
}
