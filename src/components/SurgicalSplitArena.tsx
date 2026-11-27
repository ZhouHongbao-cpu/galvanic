import React, { useState } from 'react';
import type { DefibrillationComparison, OrganNode, TelemetryFrame } from '../chimera-core/types';
import { OrganViewport } from '../engines/bio-shader/OrganViewport';

export interface SurgicalSplitArenaProps {
  readonly comparison: DefibrillationComparison;
  readonly cursorRatio: number;
  readonly onSelectNode?: (node: OrganNode) => void;
  readonly onChangeCureCode?: (nextCure: string) => void;
  readonly onResetCureCode?: () => void;
}

function pickFrameByRatio(frames: readonly TelemetryFrame[], ratio: number): TelemetryFrame | null {
  if (frames.length === 0) return null;
  const idx = Math.max(0, Math.min(frames.length - 1, Math.round(ratio * (frames.length - 1))));
  return frames[idx];
}

export const SurgicalSplitArena: React.FC<SurgicalSplitArenaProps> = ({
  comparison,
  cursorRatio,
  onSelectNode,
  onChangeCureCode,
  onResetCureCode,
}) => {
  const [showCuredSource, setShowCuredSource] = useState(false);
  const leftFrame = pickFrameByRatio(comparison.pathological.frames, cursorRatio);
  const rightFrame = pickFrameByRatio(comparison.cured.frames, cursorRatio);
  const { delta, pathological, cured } = comparison;
  const isCodeDomain = pathological.domain === 'vivisector';

  // Semantic step formatting for Mode I: distinguish genuine optimization drops from modular helper calls
  const stepsBefore = pathological.metrics.totalExecutionSteps;
  const stepsAfter = cured.metrics.totalExecutionSteps;
  let stepText: string;
  let stepToneClass: string;
  if (stepsAfter < stepsBefore) {
    stepText = `${stepsBefore} → ${stepsAfter} (${delta.stepsDeltaPct}%)`;
    stepToneClass = ''; // default galvanic cyan
  } else if (stepsAfter === stepsBefore) {
    stepText = `${stepsBefore} → ${stepsAfter} (0%)`;
    stepToneClass = 'neutral';
  } else if (stepsAfter <= 24) {
    stepText = `${stepsBefore} → ${stepsAfter} (Guard Helpers)`;
    stepToneClass = 'neutral';
  } else {
    stepText = `${stepsBefore} → ${stepsAfter} (+${delta.stepsDeltaPct}%)`;
    stepToneClass = 'warn';
  }

  const deadLinesExcised = Math.max(
    0,
    (pathological.deadCodeLines?.length ?? 0) - (cured.deadCodeLines?.length ?? 0),
  );

  return (
    <div className="surgical-arena-wrapper" data-testid="surgical-split-arena">
      {isCodeDomain ? (
        <div className="surgical-delta-ribbon">
          <div className="delta-stat-card">
            <div className="delta-stat-label">VITALITY GAIN</div>
            <div className={`delta-stat-val ${delta.vitalityDelta < 0 ? 'warn' : ''}`}>
              {delta.vitalityDelta >= 0 ? `+${delta.vitalityDelta}` : delta.vitalityDelta} pts (
              {pathological.metrics.vitalityScore} → {cured.metrics.vitalityScore})
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">PEAK MCCABE Δ</div>
            <div
              className={`delta-stat-val ${
                delta.cyclomaticDeltaPct < 0
                  ? ''
                  : delta.cyclomaticDeltaPct === 0
                    ? 'neutral'
                    : 'warn'
              }`}
              data-testid="delta-mccabe"
            >
              {delta.cyclomaticDeltaPct > 0
                ? `+${delta.cyclomaticDeltaPct}%`
                : `${delta.cyclomaticDeltaPct}%`}{' '}
              ({pathological.metrics.maxCyclomatic} → {cured.metrics.maxCyclomatic})
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">EXECUTION STEPS Δ</div>
            <div className={`delta-stat-val ${stepToneClass}`} data-testid="delta-steps">
              {stepText}
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">DEAD TISSUE EXCISED</div>
            <div
              className="delta-stat-val"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}
            >
              <span>
                {deadLinesExcised > 0 ? `${deadLinesExcised}L · ` : ''}
                {delta.necroticCleared} Node(s)
              </span>
              <button
                type="button"
                className="micro-tab"
                onClick={() => setShowCuredSource((v) => !v)}
                data-testid="btn-toggle-cure-code"
              >
                {showCuredSource ? 'ORGANS' : 'EDIT CURE'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="surgical-delta-ribbon">
          <div className="delta-stat-card">
            <div className="delta-stat-label">VITALITY GAIN</div>
            <div className="delta-stat-val">
              +{delta.vitalityDelta} pts ({pathological.metrics.vitalityScore} →{' '}
              {cured.metrics.vitalityScore})
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">CLUSTER SLA GAIN</div>
            <div className="delta-stat-val" data-testid="delta-sla">
              {pathological.metrics.availabilityPct}% → {cured.metrics.availabilityPct}%
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">PEAK QUEUE Δ</div>
            <div className="delta-stat-val">
              {delta.stepsDeltaPct}% ({pathological.metrics.peakStackOrQueueDepth} →{' '}
              {cured.metrics.peakStackOrQueueDepth})
            </div>
          </div>

          <div className="delta-stat-card">
            <div className="delta-stat-label">CONTAINMENT WARDS</div>
            <div
              className="delta-stat-val"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span>{delta.necroticCleared} Healed</span>
              <button
                type="button"
                className="micro-tab"
                onClick={() => setShowCuredSource((v) => !v)}
              >
                {showCuredSource ? 'ORGANS' : 'PRESCRIPTION'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCuredSource ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 12, background: '#080A10', minHeight: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span className="brass-micro-label">
              {isCodeDomain
                ? 'LIVE EDITABLE DEFIBRILLATED CURE SOURCE (MODIFIES RIGHT CHAMBER IN REAL TIME)'
                : 'ARCHITECTURAL CONTAINMENT PRESCRIPTION'}
            </span>
            {isCodeDomain && onResetCureCode && (
              <button
                type="button"
                className="micro-tab"
                onClick={onResetCureCode}
                data-testid="btn-reset-cure"
                title="Restore Default Refactored Cure"
              >
                RESET CURE
              </button>
            )}
          </div>
          {isCodeDomain && onChangeCureCode ? (
            <textarea
              className="cure-code-textarea"
              data-testid="cure-code-editor"
              value={comparison.curedSourceCode}
              onChange={(e) => onChangeCureCode(e.target.value)}
              spellCheck={false}
            />
          ) : (
            <pre
              style={{
                margin: 0,
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                color: '#38F2C2',
                whiteSpace: 'pre-wrap',
              }}
            >
              {comparison.curedSourceCode}
            </pre>
          )}
        </div>
      ) : (
        <div className="surgical-chambers-dual">
          <div className="chamber-column">
            <OrganViewport
              session={pathological}
              activeFrame={leftFrame}
              compact
              chamberSubtitle="LEFT · PATHOLOGICAL"
              chamberTone="pathological"
              onSelectNode={onSelectNode}
            />
            <div className="chamber-mini-footer">
              <span className="tone-necrotic">
                Vitality: {pathological.metrics.vitalityScore}/100
              </span>
              <span>
                {isCodeDomain
                  ? `Out: ${pathological.evaluationOutput ?? '-'} · McCabe: ${pathological.metrics.maxCyclomatic}`
                  : `SLA: ${pathological.metrics.availabilityPct}% · Queue: ${pathological.metrics.peakStackOrQueueDepth}`}
              </span>
            </div>
          </div>

          <div className="chamber-column">
            <OrganViewport
              session={cured}
              activeFrame={rightFrame}
              compact
              chamberSubtitle="RIGHT · CURED ORGAN"
              chamberTone="cured"
              onSelectNode={onSelectNode}
            />
            <div className="chamber-mini-footer">
              <span className="tone-vital">
                Vitality: {cured.metrics.vitalityScore}/100
              </span>
              <span>
                {isCodeDomain
                  ? `Out: ${cured.evaluationOutput ?? '-'} · McCabe: ${cured.metrics.maxCyclomatic}`
                  : `SLA: ${cured.metrics.availabilityPct}% · Queue: ${cured.metrics.peakStackOrQueueDepth}`}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
