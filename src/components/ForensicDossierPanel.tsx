import React from 'react';
import type { ChimeraAutopsySession, TelemetryFrame } from '../chimera-core/types';
import { CathodeOscilloscope } from '../engines/audio-stethoscope/CathodeOscilloscope';

export interface ForensicDossierPanelProps {
  readonly session: ChimeraAutopsySession;
  readonly activeFrame: TelemetryFrame | null;
  readonly muted: boolean;
  readonly onJumpToLine: (line: number) => void;
}

export const ForensicDossierPanel: React.FC<ForensicDossierPanelProps> = ({
  session,
  activeFrame,
  muted,
  onJumpToLine,
}) => {
  const { metrics } = session;
  const vitalityClass =
    metrics.vitalityScore >= 75
      ? 'tone-vital'
      : metrics.vitalityScore >= 45
        ? 'tone-strained'
        : 'tone-necrotic';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }} data-testid="forensic-dossier">
      <div className="panel-header-strip">
        <span className="brass-micro-label">FORENSIC AUTOPSY DOSSIER</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', color: 'var(--ink-parchment-secondary)' }}>
          {session.nodes.length} Organs · {session.edges.length} Synapses
        </span>
      </div>

      <div className="dossier-scroll-body">
        <div className="vitality-gauge-grid">
          <div className="metric-plate">
            <div className="metric-plate-label">Vitality Score</div>
            <div className={`metric-plate-value ${vitalityClass}`} data-testid="metric-vitality">
              {metrics.vitalityScore}
              <span style={{ fontSize: '0.72rem', opacity: 0.7 }}>/100</span>
            </div>
          </div>

          <div className="metric-plate">
            <div className="metric-plate-label">WASM Entropy</div>
            <div className="metric-plate-value tone-vital" data-testid="metric-entropy">
              {metrics.shannonEntropyBits}
              <span style={{ fontSize: '0.72rem', opacity: 0.7 }}> bits</span>
            </div>
          </div>

          <div className="metric-plate">
            <div className="metric-plate-label">
              {session.domain === 'vivisector' ? 'Peak McCabe' : 'Cluster SLA'}
            </div>
            <div className="metric-plate-value">
              {session.domain === 'vivisector'
                ? metrics.maxCyclomatic
                : `${metrics.availabilityPct ?? 100}%`}
            </div>
          </div>

          <div className="metric-plate">
            <div className="metric-plate-label">
              {session.domain === 'vivisector' ? 'Trace Steps' : 'Peak Queue'}
            </div>
            <div className="metric-plate-value">
              {session.domain === 'vivisector'
                ? metrics.totalExecutionSteps
                : metrics.peakStackOrQueueDepth}
            </div>
          </div>
        </div>

        {session.evaluationOutput && (
          <div className="eval-output-box" data-testid="evaluation-output">
            <div className="brass-micro-label" style={{ marginBottom: 3 }}>
              SANDBOX EVALUATION OUTPUT
            </div>
            <div>{session.evaluationOutput}</div>
          </div>
        )}

        <div className="brass-micro-label">PATHOLOGY FINDINGS &amp; PRESCRIPTIONS</div>
        <div className="findings-stack">
          {session.findings.map((f) => (
            <div
              key={f.id}
              className={`finding-card sev-${f.severity}`}
              onClick={() => {
                if (f.sourceLine) onJumpToLine(f.sourceLine);
              }}
            >
              <div className="finding-title">{f.title}</div>
              <div className="finding-loc">{f.locationLabel}</div>
              <div className="finding-desc">{f.explanation}</div>
              <div className="finding-rx">Rx: {f.surgicalPrescription}</div>
            </div>
          ))}
        </div>
      </div>

      <CathodeOscilloscope activeFrame={activeFrame} muted={muted} />
    </div>
  );
};
