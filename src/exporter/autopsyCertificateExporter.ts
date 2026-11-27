import type { ChimeraAutopsySession, DefibrillationComparison } from '../chimera-core/types';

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
  const topFinding =
    session.findings[0]?.title ?? 'Homeostatic software anatomy verified via Kiro SDD.';
  const prescription =
    session.findings[0]?.surgicalPrescription ??
    'Preserve modular guard clauses and bounded state transitions.';

  const organMiniElements = target.nodes
    .slice(0, 10)
    .map((n, idx) => {
      const cx = Math.round(690 + n.x * 115);
      const cy = Math.round(255 - n.y * 95);
      const col =
        n.healthClass === 'necrotic'
          ? '#C92A3A'
          : n.healthClass === 'strained'
            ? '#E09F3E'
            : n.healthClass === 'calcified'
              ? '#767065'
              : '#38F2C2';
      return `<g id="node-${idx}">
        <circle cx="${cx}" cy="${cy}" r="14" fill="#131620" stroke="${col}" stroke-width="2" />
        <text x="${cx}" y="${cy + 26}" fill="#B5AD9E" font-family="monospace" font-size="9" text-anchor="middle">${escapeXml(n.label.slice(0, 14))}</text>
      </g>`;
    })
    .join('\n');

  const deltaBanner = comparison
    ? `SURGICAL DEFIBRILLATION DELTA: Vitality ${comparison.delta.vitalityDelta >= 0 ? '+' : ''}${comparison.delta.vitalityDelta} pts | Steps ${comparison.delta.stepsDeltaPct}% | Dead Nodes Excised: ${comparison.delta.necroticCleared}`
    : `SINGLE-CHAMBER AUTOPSY | Domain: ${session.domain.toUpperCase()} | Watchdog Halted: ${session.metrics.haltedByWatchdog ? 'YES' : 'NO'}`;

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
    Specimen: ${escapeXml(session.title)}
  </text>
  <text x="48" y="166" fill="${accent}" font-family="monospace" font-size="12.5" font-weight="bold">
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
  <circle cx="723" cy="253" r="88" fill="none" stroke="#D4AF63" stroke-opacity="0.18" stroke-dasharray="3 3" />
  ${organMiniElements}

  <rect x="48" y="294" width="525" height="142" rx="6" fill="#131620" stroke="#D4AF63" stroke-opacity="0.32" />
  <text x="64" y="322" fill="#D4AF63" font-family="monospace" font-size="11.5" font-weight="bold">PRIMARY FORENSIC FINDING</text>
  <text x="64" y="346" fill="#EDE6D6" font-family="Georgia, serif" font-size="15">${escapeXml(topFinding.slice(0, 74))}</text>
  <text x="64" y="378" fill="#38F2C2" font-family="monospace" font-size="11.5" font-weight="bold">SURGICAL PRESCRIPTION</text>
  <text x="64" y="402" fill="#B5AD9E" font-family="Georgia, serif" font-size="14">${escapeXml(prescription.slice(0, 82))}</text>

  <text x="48" y="472" fill="#767065" font-family="monospace" font-size="11">
    Verified via Kiro Spec-Driven Engineering · 8 Correctness Properties · Autonomous Client-Side Execution
  </text>
  <text x="852" y="472" fill="#D4AF63" font-family="monospace" font-size="11" text-anchor="end">
    SEALED BY GALVANIC CHIMERA CORE
  </text>
</svg>`;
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
    const safeSlug = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    link.href = url;
    link.download = `galvanic-certificate-${safeSlug || 'autopsy'}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return svg;
}
