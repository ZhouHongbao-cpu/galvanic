import React, { useState } from 'react';
import type { DefibrillationComparison, OrganNode, TelemetryFrame } from '../chimera-core/types';
import { OrganViewport } from '../engines/bio-shader/OrganViewport';

export interface SurgicalSplitArenaProps {
  readonly comparison: DefibrillationComparison;
  readonly cursorRatio: number; // 0.0 .. 1.0 synchronized playback ratio
  readonly onSelectNode?: (node: OrganNode) => void;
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
}) => {
  const [showCuredSource, setShowCuredSource] = useState(false);
  const leftFrame = pickFrameByRatio(comparison.pathological.frames, cursorRatio);
  const rightFrame = pickFrameByRatio(comparison.cured.frames, cursorRatio);
  const { delta } = comparison;

  return (
    <div className="surgical-arena-wrapper" data-testid="surgical-split-arena">
      <div className="surgical-delta-ribbon">
        <div className="delta-stat-card">
          <div className="delta-stat-label">VITALITY GAIN</div>
          <div className="delta-stat-val">
            {delta.vitalityDelta >= 0 ? `+${delta.vitalityDelta}` : delta.vitalityDelta} pts (
            {comparison.pathological.metrics.vitalityScore} → {comparison.cured.metrics.vitalityScore})
          </div>
        </div>
        <div className="delta-stat-card">
          <div className="delta-stat-label">
            {comparison.pathological.domain === 'vivisector' ? 'EXECUTION STEPS Δ' : 'PEAK QUEUE Δ'}
          </div>
          <div className="delta-stat-val">
            {delta.stepsDeltaPct > 0 ? `+${delta.stepsDeltaPct}%` : `${delta.stepsDeltaPct}%`}
          </div>
        </div>
        <div className="delta-stat-card">
          <div className="delta-stat-label">PEAK STACK / SLA</div>
          <div className="delta-stat-val">
            {comparison.cured.metrics.availabilityPct !== undefined
              ? `${comparison.pathological.metrics.availabilityPct}% → ${comparison.cured.metrics.availabilityPct}%`
              : `${delta.stackDeltaPct}%`}
          </div>
        </div>
        <div className="delta-stat-card">
          <div className="delta-stat-label">NECROTIC EXCISED</div>
          <div className="delta-stat-val" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{delta.necroticCleared} Node(s)</span>
            <button
              type="button"
              className="micro-tab"
              onClick={() => setShowCuredSource((v) => !v)}
            >
              {showCuredSource ? 'ORGANS' : 'CURE CODE'}
            </button>
          </div>
        </div>
      </div>

      {showCuredSource ? (
        <div style={{ flex: 1, overflow: 'auto', padding: 14, background: '#080A10' }}>
          <div className="brass-micro-label" style={{ marginBottom: 8 }}>
            REFACTORED CURE / ARCHITECTURAL PRESCRIPTION
          </div>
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
        </div>
      ) : (
        <div className="surgical-chambers-dual">
          <div className="chamber-column">
            <OrganViewport
              session={comparison.pathological}
              activeFrame={leftFrame}
              compact
              chamberSubtitle="LEFT · PATHOLOGICAL"
              chamberTone="pathological"
              onSelectNode={onSelectNode}
            />
            <div className="chamber-mini-footer">
              <span className="tone-necrotic">
                Vitality: {comparison.pathological.metrics.vitalityScore}/100
              </span>
              <span>
                Steps: {comparison.pathological.metrics.totalExecutionSteps} · McCabe:{' '}
                {comparison.pathological.metrics.maxCyclomatic}
              </span>
            </div>
          </div>

          <div className="chamber-column">
            <OrganViewport
              session={comparison.cured}
              activeFrame={rightFrame}
              compact
              chamberSubtitle="RIGHT · CURED ORGAN"
              chamberTone="cured"
            />
            <div className="chamber-mini-footer">
              <span className="tone-vital">
                Vitality: {comparison.cured.metrics.vitalityScore}/100
              </span>
              <span>
                Steps: {comparison.cured.metrics.totalExecutionSteps} · McCabe:{' '}
                {comparison.cured.metrics.maxCyclomatic}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
