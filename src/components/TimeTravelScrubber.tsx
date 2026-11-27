import React from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { TelemetryFrame } from '../chimera-core/types';
import { extractAnomalyMarkers } from '../chimera-core/timelineStore';

export interface TimeTravelScrubberProps {
  readonly frames: readonly TelemetryFrame[];
  readonly cursorIndex: number;
  readonly isPlaying: boolean;
  readonly playbackSpeed: number;
  readonly onTogglePlay: () => void;
  readonly onStepDelta: (delta: number) => void;
  readonly onScrubIndex: (idx: number) => void;
  readonly onChangeSpeed: (speed: number) => void;
}

export const TimeTravelScrubber: React.FC<TimeTravelScrubberProps> = ({
  frames,
  cursorIndex,
  isPlaying,
  playbackSpeed,
  onTogglePlay,
  onStepDelta,
  onScrubIndex,
  onChangeSpeed,
}) => {
  const maxIdx = Math.max(0, frames.length - 1);
  const safeIdx = Math.min(cursorIndex, maxIdx);
  const currentFrame = frames[safeIdx] ?? null;
  const markers = extractAnomalyMarkers(frames);
  const bpm = Math.round(64 + (currentFrame?.instabilityIndex ?? 0.1) * 104);

  return (
    <footer className="timetravel-footer" data-testid="time-travel-scrubber">
      <div className="transport-controls">
        <button
          type="button"
          className="brass-icon-btn"
          onClick={() => onStepDelta(-1)}
          title="Step Backward"
          aria-label="Step Backward"
        >
          <SkipBack size={14} />
        </button>

        <button
          type="button"
          className="brass-icon-btn"
          onClick={onTogglePlay}
          title="Play / Pause Time-Travel Telemetry (Shortcut: Space)"
          data-testid="btn-play-pause"
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
        </button>

        <button
          type="button"
          className="brass-icon-btn"
          onClick={() => onStepDelta(1)}
          title="Step Forward"
          aria-label="Step Forward"
        >
          <SkipForward size={14} />
        </button>

        {[0.5, 1, 2].map((spd) => (
          <button
            key={spd}
            type="button"
            className={`micro-tab ${playbackSpeed === spd ? 'active' : ''}`}
            onClick={() => onChangeSpeed(spd)}
          >
            {spd}x
          </button>
        ))}
      </div>

      <div className="scrubber-track-wrap">
        <input
          type="range"
          className="scrubber-range"
          aria-label="Time-Travel Telemetry Cursor"
          min={0}
          max={maxIdx}
          value={safeIdx}
          onChange={(e) => onScrubIndex(Number(e.target.value))}
        />
        <div className="anomaly-ticks-bar">
          {frames.length > 1 &&
            markers.slice(0, 40).map((mIdx) => (
              <span
                key={mIdx}
                className="anomaly-tick"
                style={{ left: `${(mIdx / maxIdx) * 100}%` }}
                title={`Pathology Spike at Frame ${mIdx + 1}`}
              />
            ))}
        </div>
      </div>

      <div className="telemetry-live-pills">
        <span>
          FRAME <strong>{frames.length > 0 ? safeIdx + 1 : 0}</strong>/{frames.length}
        </span>
        <span className="hide-tablet">
          DEPTH <strong>{currentFrame?.stackDepth ?? 0}</strong>
        </span>
        <span className={bpm > 130 ? 'tone-necrotic' : 'tone-vital'}>
          <strong>{bpm}</strong> BPM
        </span>
      </div>
    </footer>
  );
};
