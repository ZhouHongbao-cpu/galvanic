import React, { useEffect, useRef, useState } from 'react';
import type { TelemetryFrame } from '../../chimera-core/types';
import { globalStethoscope } from './stethoscopeSynth';

export interface CathodeOscilloscopeProps {
  readonly activeFrame: TelemetryFrame | null;
  readonly muted: boolean;
}

export const CathodeOscilloscope: React.FC<CathodeOscilloscopeProps> = ({ activeFrame, muted }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'waveform' | 'spectrum'>('waveform');
  const frameRef = useRef<TelemetryFrame | null>(activeFrame);
  const mutedRef = useRef<boolean>(muted);

  frameRef.current = activeFrame;
  mutedRef.current = muted;

  useEffect(() => {
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sampleBuf = new Uint8Array(2048);
    let rafId = 0;
    const tStart = performance.now();

    const draw = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 280;
      const cssH = canvas.clientHeight || 86;
      const devW = Math.floor(cssW * dpr);
      const devH = Math.floor(cssH * dpr);
      if (canvas.width !== devW || canvas.height !== devH) {
        canvas.width = devW;
        canvas.height = devH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = '#06080C';
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.strokeStyle = 'rgba(200, 164, 93, 0.12)';
      ctx.lineWidth = 1;
      for (let gx = 1; gx < 6; gx++) {
        const x = (gx / 6) * cssW;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, cssH / 2);
      ctx.lineTo(cssW, cssH / 2);
      ctx.stroke();

      const analyser = globalStethoscope.getAnalyser();
      const curFrame = frameRef.current;
      const instability = curFrame?.instabilityIndex ?? 0.12;
      const stackDepth = curFrame?.stackDepth ?? 1;
      const loopHeat = curFrame?.loopHeat ?? 0;
      const isDanger = instability > 0.72 || curFrame?.eventKind === 'FATAL_SEIZURE';
      const traceColor = isDanger ? '#C92A3A' : '#38F2C2';

      let hasLiveAudioSignal = false;
      if (analyser && globalStethoscope.isUnlocked() && !mutedRef.current) {
        if (mode === 'waveform') {
          analyser.getByteTimeDomainData(sampleBuf);
          for (let i = 0; i < 256; i++) {
            if (Math.abs(sampleBuf[i] - 128) > 2) {
              hasLiveAudioSignal = true;
              break;
            }
          }
        } else {
          analyser.getByteFrequencyData(sampleBuf);
          for (let i = 0; i < 128; i++) {
            if (sampleBuf[i] > 4) {
              hasLiveAudioSignal = true;
              break;
            }
          }
        }
      }

      ctx.strokeStyle = traceColor;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = traceColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();

      const tSec = (now - tStart) / 1000;

      if (hasLiveAudioSignal && mode === 'waveform') {
        const points = 256;
        for (let i = 0; i < points; i++) {
          const x = (i / (points - 1)) * cssW;
          const v = (sampleBuf[i * 4] - 128) / 128;
          const y = cssH * 0.5 - v * (cssH * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (hasLiveAudioSignal && mode === 'spectrum') {
        const bars = 48;
        ctx.fillStyle = traceColor;
        const barW = cssW / bars - 1.5;
        for (let i = 0; i < bars; i++) {
          const mag = sampleBuf[i * 3] / 255;
          const bh = Math.max(2, mag * (cssH - 12));
          ctx.fillRect(i * (cssW / bars), cssH - bh - 2, barW, bh);
        }
      } else {
        const points = 160;
        for (let i = 0; i < points; i++) {
          const u = i / (points - 1);
          const x = u * cssW;
          const phase = (u * 2.4 + tSec * (0.9 + instability * 1.8)) % 1;
          const qrs =
            Math.exp(-Math.pow((phase - 0.35) * 28, 2)) * (0.55 + instability * 0.35) -
            Math.exp(-Math.pow((phase - 0.39) * 38, 2)) * 0.32;
          const harmonic = Math.sin(u * stackDepth * 6.28 - tSec * 7) * 0.08;
          const crackle = loopHeat * 0.14 * Math.sin(u * 97 + tSec * 43);
          const y = cssH * 0.5 - (qrs + harmonic + crackle) * (cssH * 0.44);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode]);

  return (
    <div className="cathode-oscilloscope" data-testid="cathode-oscilloscope">
      <div className="oscilloscope-header">
        <span className="brass-micro-label">CATHODE STETHOSCOPE · 2048-PT DSP</span>
        <div className="oscilloscope-tabs">
          <button
            type="button"
            className={`micro-tab ${mode === 'waveform' ? 'active' : ''}`}
            onClick={() => setMode('waveform')}
          >
            WAVE
          </button>
          <button
            type="button"
            className={`micro-tab ${mode === 'spectrum' ? 'active' : ''}`}
            onClick={() => setMode('spectrum')}
          >
            FFT
          </button>
        </div>
      </div>
      <canvas ref={canvasRef} className="oscilloscope-canvas" />
    </div>
  );
};
