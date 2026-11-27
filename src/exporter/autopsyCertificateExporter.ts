import type { ChimeraAutopsySession, DefibrillationComparison, OrganNode } from '../chimera-core/types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateAutopsyCertificateSvg(
  session: ChimeraAutopsySession,
  comparison?: DefibrillationComparison | null,
): string {
  const issuedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const target = comparison ? comparison.cured : session;
  const vitality = target.metrics.vitalityScore;
  const accent = vitality >= 75 ? '#38F2C2' : vitality >= 45 ? '#E09F3E' : '#C92A3A';

  const topFinding = comparison
    ? `Defibrillated from "${comparison.pathological.findings[0]?.title ?? 'Pathological State'}" -> "${target.findings[0]?.title ?? 'Homeostatic Tissue'}"`
    : target.findings[0]?.title ?? 'Homeostatic software anatomy verified via Kiro SDD.';

  const prescription =
    target.findings[0]?.surgicalPrescription ??
    'Preserve modular guard clauses and bounded state transitions.';

  const visibleNodes = target.nodes.slice(0, 10);
  const coordsById = new Map<string, { cx: number; cy: number; node: OrganNode }>();
  for (const n of visibleNodes) {
    coordsById.set(n.id, {
      cx: Math.round(723 + n.x * 105),
      cy: Math.round(253 - n.y * 88),
      node: n,
    });
  }

  // Draw synaptic edges beneath organ chambers
  const edgeMiniElements = target.edges
    .map((edge, idx) => {
      const s = coordsById.get(edge.sourceId);
      const d = coordsById.get(edge.targetId);
      if (!s || !d) return '';
      const stroke = edge.isPathological ? '#C92A3A' : '#38F2C2';
      return `<line id="edge-${idx}" x1="${s.cx}" y1="${s.cy}" x2="${d.cx}" y2="${d.cy}" stroke="${stroke}" stroke-width="1.6" stroke-opacity="0.72" />`;
    })
    .filter(Boolean)
    .join('\n  ');

  const organMiniElements = visibleNodes
    .map((n, idx) => {
      const pos = coordsById.get(n.id)!;
      const col =
        n.healthClass === 'necrotic'
          ? '#C92A3A'
          : n.healthClass === 'strained'
            ? '#E09F3E'
            : n.healthClass === 'calcified'
              ? '#767065'
              : '#38F2C2';
      return `<g id="node-${idx}">
        <circle cx="${pos.cx}" cy="${pos.cy}" r="13" fill="#131620" stroke="${col}" stroke-width="2" />
        <text x="${pos.cx}" y="${pos.cy + 3}" fill="${col}" font-family="monospace" font-size="8" font-weight="bold" text-anchor="middle">C:${n.cyclomaticRaw}</text>
        <text x="${pos.cx}" y="${pos.cy + 24}" fill="#B5AD9E" font-family="monospace" font-size="8.5" text-anchor="middle">${escapeXml(n.label.slice(0, 16))}</text>
      </g>`;
    })
    .join('\n  ');

  const deltaBanner = comparison
    ? `SURGICAL DEFIBRILLATION DELTA: Vitality ${comparison.delta.vitalityDelta >= 0 ? '+' : ''}${comparison.delta.vitalityDelta} pts | McCabe ${comparison.delta.cyclomaticDeltaPct}% | Dead Nodes Excised: ${comparison.delta.necroticCleared}`
    : `SINGLE-CHAMBER AUTOPSY | Domain: ${target.domain.toUpperCase()} | Watchdog Halted: ${target.metrics.haltedByWatchdog ? 'YES' : 'NO'}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520" viewBox="0 0 900 520">
  <rect width="900" height="520" fill="#07080C" />
  <rect x="18" y="18" width="864" height="484" rx="8" fill="#0E1017" stroke="#D4AF63" stroke-width="1.8" stroke-opacity="0.65" />
  <rect x="26" y="26" width="848" height="468" rx="4" fill="none" stroke="#D4AF63" stroke-width="0.8" stroke-dasharray="6 4" stroke-opacity="0.4" />

  <text x="48" y="68" fill="#D4AF63" font-family="Georgia, serif" font-size="24" font-weight="bold" letter-spacing="3">
    GALVANIC · ROYAL COLLEGE OF SOFTWARE FORENSICS
  </text>
  <text x="48" y="92" fill="#B5AD9E" font-family="monospace" font-size="12">
    OFFICIAL BIO-ELECTRIC AUTOPSY CERTIFICATE · ISSUED ${escapeXml(issuedAt)}
  </text>
  <line x1="48" y1="108" x2="852" y2="108" stroke="#D4AF63" stroke-opacity="0.35" />

  <text x="48" y="142" fill="#EDE6D6" font-family="Georgia, serif" font-size="19" font-weight="bold">
    Specimen: ${escapeXml(target.title)}
  </text>
  <text x="48" y="166" fill="${accent}" font-family="monospace" font-size="12" font-weight="bold">
    ${escapeXml(deltaBanner)}
  </text>

  <rect x="48" y="188" width="165" height="86" rx="6" fill="#131620" stroke="${accent}" stroke-width="1.4" />
  <text x="64" y="214" fill="#B5AD9E" font-family="monospace" font-size="11">VITALITY INDEX</text>
  <text x="64" y="254" fill="${accent}" font-family="monospace" font-size="34" font-weight="bold">${vitality}/100</text>

  <rect x="228" y="188" width="165" height="86" rx="6" fill="#131620" stroke="#D4AF63" stroke-opacity="0.4" />
  <text x="244" y="214" fill="#B5AD9E" font-family="monospace" font-size="11">PEAK MCCABE / FANOUT</text>
  <text x="244" y="254" fill="#EDE6D6" font-family="monospace" font-size="30" font-weight="bold">${target.metrics.maxCyclomatic}</text>

  <rect x="408" y="188" width="165" height="86" rx="6" fill="#131620" stroke="#D4AF63" stroke-opacity="0.4" />
  <text x="424" y="214" fill="#B5AD9E" font-family="monospace" font-size="11">WASM SHANNON ENTROPY</text>
  <text x="424" y="254" fill="#38F2C2" font-family="monospace" font-size="28" font-weight="bold">${target.metrics.shannonEntropyBits} b</text>

  <rect x="594" y="140" width="258" height="226" rx="8" fill="#090B10" stroke="#D4AF63" stroke-opacity="0.38" />
  <circle cx="723" cy="253" r="84" fill="none" stroke="#D4AF63" stroke-opacity="0.18" stroke-dasharray="3 3" />
  ${edgeMiniElements}
  ${organMiniElements}

  <rect x="48" y="294" width="525" height="142" rx="6" fill="#131620" stroke="#D4AF63" stroke-opacity="0.32" />
  <text x="64" y="322" fill="#D4AF63" font-family="monospace" font-size="11.5" font-weight="bold">PRIMARY FORENSIC FINDING</text>
  <text x="64" y="346" fill="#EDE6D6" font-family="Georgia, serif" font-size="14">${escapeXml(topFinding.slice(0, 76))}</text>
  <text x="64" y="378" fill="#38F2C2" font-family="monospace" font-size="11.5" font-weight="bold">SURGICAL PRESCRIPTION</text>
  <text x="64" y="402" fill="#B5AD9E" font-family="Georgia, serif" font-size="13.5">${escapeXml(prescription.slice(0, 84))}</text>

  <text x="48" y="472" fill="#767065" font-family="monospace" font-size="11">
    Verified via Kiro Spec-Driven Engineering · 8 Correctness Properties · Autonomous Client-Side Execution
  </text>
  <text x="852" y="472" fill="#D4AF63" font-family="monospace" font-size="11" text-anchor="end">
    SEALED BY GALVANIC CHIMERA CORE
  </text>
</svg>`;
}

function makeSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'autopsy';
}

export function triggerCertificateDownload(
  session: ChimeraAutopsySession,
  comparison?: DefibrillationComparison | null,
): string {
  const svg = generateAutopsyCertificateSvg(session, comparison);
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `galvanic-certificate-${makeSlug(session.title)}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return svg;
}

/**
 * Renders the Victorian SVG Forensic Certificate onto a 2x Retina (1800x1040)
 * offscreen Canvas and triggers a crisp high-DPI PNG download.
 */
export async function triggerCertificatePngDownload(
  session: ChimeraAutopsySession,
  comparison?: DefibrillationComparison | null,
): Promise<{ svg: string; width: number; height: number }> {
  const svg = generateAutopsyCertificateSvg(session, comparison);
  const width = 1800;
  const height = 1040;

  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
  ) {
    return { svg, width, height };
  }

  const svgDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#07080C';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `galvanic-certificate-${makeSlug(session.title)}-2x.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }
          resolve();
        }, 'image/png');
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = svgDataUri;
  });

  return { svg, width, height };
}
