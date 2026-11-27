import type { OrganNode } from '../../chimera-core/types';
import type { OrganRenderFrameParams } from './webglOrganRenderer';

// Module-static constants & reusable map — zero per-frame heap churn (Steering Rule 1)
const ASTROLABE_RING_RADII = [0.18, 0.32, 0.44] as const;
const DASH_PATTERN_BRASS = [4, 3];
const reusableNodeLookup = new Map<string, OrganNode>();

const HEALTH_PALETTES: Record<
  OrganNode['healthClass'],
  { readonly stroke: string; readonly glow: string; readonly fill: string }
> = {
  necrotic: { stroke: '#C92A3A', glow: 'rgba(201, 42, 58, 0.45)', fill: '#2B0D14' },
  strained: { stroke: '#E09F3E', glow: 'rgba(224, 159, 62, 0.38)', fill: '#281E10' },
  calcified: { stroke: '#767065', glow: 'rgba(118, 112, 101, 0.22)', fill: '#1B1A19' },
  vital: { stroke: '#38F2C2', glow: 'rgba(56, 242, 194, 0.40)', fill: '#0C2422' },
};

function ndcToScreenX(nx: number, w: number): number {
  return (nx * 0.5 + 0.5) * w;
}

function ndcToScreenY(ny: number, h: number): number {
  return (-ny * 0.5 + 0.5) * h;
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
  const isNarrow = Boolean(params.compact || width < 460);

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
    for (let i = 0; i < ASTROLABE_RING_RADII.length; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, minDim * ASTROLABE_RING_RADII[i], 0, Math.PI * 2);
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

    reusableNodeLookup.clear();
    for (let i = 0; i < params.nodes.length; i++) {
      const n = params.nodes[i];
      reusableNodeLookup.set(n.id, n);
    }

    for (let e = 0; e < params.edges.length; e++) {
      const edge = params.edges[e];
      const src = reusableNodeLookup.get(edge.sourceId);
      const dst = reusableNodeLookup.get(edge.targetId);
      if (!src || !dst) continue;
      const x1 = ndcToScreenX(src.x, width);
      const y1 = ndcToScreenY(src.y, height);
      const x2 = ndcToScreenX(dst.x, width);
      const y2 = ndcToScreenY(dst.y, height);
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
    for (let i = 0; i < count; i++) {
      const node = params.nodes[i];
      const sx = ndcToScreenX(node.x, width);
      const sy = ndcToScreenY(node.y, height);
      const isSelected = node.id === params.activeNodeId || node.id === params.hoveredNodeId;
      const pal = HEALTH_PALETTES[node.healthClass];
      const scaleMul = isNarrow ? 0.8 : 1.0;
      const baseR = ((count <= 3 ? 31 : count <= 6 ? 25 : 20) + (isSelected ? 4 : 0)) * scaleMul;
      const beat =
        node.healthClass === 'calcified'
          ? 0
          : Math.sin(params.timeSec * (3.2 + node.complexityScore * 0.05)) * 2.2;
      const r = Math.max(13, baseR + beat);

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
      ctx.lineWidth = isSelected ? 2.5 : 1.7;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(212, 175, 99, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash(DASH_PATTERN_BRASS);
      ctx.beginPath();
      ctx.arc(sx, sy, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxChars = isNarrow ? 26 : 30;
  const labelOffset = isNarrow ? 29 : params.nodes.length <= 3 ? 40 : 33;

  for (let i = 0; i < params.nodes.length; i++) {
    const node = params.nodes[i];
    const sx = ndcToScreenX(node.x, width);
    const sy = ndcToScreenY(node.y, height);
    const isSelected = node.id === params.activeNodeId || node.id === params.hoveredNodeId;
    const pal = HEALTH_PALETTES[node.healthClass];
    const labelY = sy + labelOffset;

    ctx.font = `${isSelected ? '600' : '500'} ${isNarrow ? '10.2px' : '11.2px'} "JetBrains Mono", Consolas, monospace`;
    const textLabel =
      node.label.length > maxChars ? `${node.label.slice(0, maxChars - 2)}..` : node.label;
    const pillW = Math.max(54, ctx.measureText(textLabel).width + 12);
    const clampedPillX = Math.max(4, Math.min(width - pillW - 4, sx - pillW / 2));

    ctx.fillStyle = 'rgba(7, 8, 12, 0.86)';
    ctx.strokeStyle = isSelected ? pal.stroke : 'rgba(200, 164, 93, 0.36)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(clampedPillX, labelY - 9.5, pillW, 19, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#FFFFFF' : '#EDE6D6';
    ctx.fillText(textLabel, clampedPillX + pillW / 2, labelY + 0.5);

    ctx.font = `700 ${isNarrow ? '9.8px' : '10.5px'} "JetBrains Mono", Consolas, monospace`;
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
