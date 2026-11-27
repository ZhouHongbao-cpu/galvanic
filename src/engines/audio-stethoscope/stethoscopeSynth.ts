import type { TelemetryFrame } from '../../chimera-core/types';
import { buildGothicCathedralImpulse } from './impulseGenerator';

const D_HARMONIC_MINOR_HZ = [
  146.83,
  164.81,
  174.61,
  196.0,
  220.0,
  233.08,
  277.18,
  293.66,
  329.63,
  349.23,
  392.0,
  440.0,
  466.16,
  554.37,
  587.33,
];

const D_VITAL_HARMONIC_HZ = [146.83, 185.0, 220.0, 293.66, 369.99, 440.0, 587.33];

export class StethoscopeSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private dryGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.62;
  private lastBeatTimeMs = 0;
  private lastNoteTimeMs = 0;
  private lastBellTimeMs = 0;

  unlockFromUserGesture(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 6;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.82;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : this.volume;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.72;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.36;

      const convolver = ctx.createConvolver();
      convolver.buffer = buildGothicCathedralImpulse(ctx, 2.2);

      dryGain.connect(compressor);
      convolver.connect(wetGain);
      wetGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      const noiseLen = Math.floor(ctx.sampleRate * 0.25);
      const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const ch = nBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        ch[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.convolver = convolver;
      this.dryGain = dryGain;
      this.analyser = analyser;
      this.noiseBuffer = nBuf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.ctx && this.masterGain) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  getMuted(): boolean {
    return this.muted;
  }

  setVolume(nextVol: number): void {
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  getVolume(): number {
    return this.volume;
  }

  sonifyFrame(frame: TelemetryFrame, isHealthyVitalChamber = false): void {
    if (this.muted || !this.ctx || !this.dryGain || !this.convolver) return;
    if (this.ctx.state !== 'running') return;

    const nowWall = performance.now();

    if (
      (frame.eventKind === 'FATAL_SEIZURE' || frame.eventKind === 'CIRCUIT_TRIP') &&
      nowWall - this.lastBellTimeMs > 550
    ) {
      this.lastBellTimeMs = nowWall;
      this.triggerTritoneSeizureBell();
      return;
    }

    const bpm = 64 + frame.instabilityIndex * 104;
    const beatIntervalMs = 60000 / bpm;
    if (nowWall - this.lastBeatTimeMs >= beatIntervalMs) {
      this.lastBeatTimeMs = nowWall;
      this.triggerCardiacLubDub(frame.instabilityIndex);
    }

    if (nowWall - this.lastNoteTimeMs >= 95) {
      this.lastNoteTimeMs = nowWall;
      this.triggerStackOrganVoice(frame.stackDepth, isHealthyVitalChamber);
    }

    if (frame.loopHeat > 0.22 && Math.random() < frame.loopHeat * 0.75) {
      this.triggerGeigerCrackle(frame.loopHeat);
    }
  }

  triggerIgniteChord(isVital = false): void {
    if (this.muted) return;
    this.unlockFromUserGesture();
    if (!this.ctx || !this.dryGain || !this.convolver) return;
    const notes = isVital ? [146.83, 220.0, 293.66, 369.99] : [146.83, 220.0, 293.66, 349.23];
    notes.forEach((hz, idx) => {
      this.playOrganTone(hz, 0.32, 0.09, idx * 0.03);
    });
  }

  private triggerCardiacLubDub(instability: number): void {
    if (!this.ctx || !this.dryGain) return;
    const t0 = this.ctx.currentTime;
    const gainAmt = 0.22 + instability * 0.12;
    this.scheduleHeartThump(t0, 68, 36, 0.095, gainAmt);
    this.scheduleHeartThump(t0 + 0.115, 82, 44, 0.075, gainAmt * 0.78);
  }

  private scheduleHeartThump(
    startTime: number,
    startHz: number,
    endHz: number,
    dur: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.dryGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(endHz, startTime + dur);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.03);

    osc.connect(env);
    env.connect(this.dryGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.04);
  }

  private triggerStackOrganVoice(stackDepth: number, isHealthy: boolean): void {
    const scale = isHealthy ? D_VITAL_HARMONIC_HZ : D_HARMONIC_MINOR_HZ;
    const idx = Math.max(0, Math.min(scale.length - 1, stackDepth - 1));
    const baseHz = scale[idx];
    this.playOrganTone(baseHz, 0.16, 0.075, 0);
  }

  private playOrganTone(baseHz: number, dur: number, peakGain: number, offsetSec: number): void {
    if (!this.ctx || !this.dryGain || !this.convolver) return;
    const t0 = this.ctx.currentTime + offsetSec;

    const fund = this.ctx.createOscillator();
    const fifth = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    fund.type = 'triangle';
    fund.frequency.setValueAtTime(baseHz, t0);

    fifth.type = 'sawtooth';
    fifth.frequency.setValueAtTime(baseHz * 1.4983, t0);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1350, t0);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.setTargetAtTime(peakGain, t0, 0.015);
    env.gain.setTargetAtTime(0.0001, t0 + dur * 0.55, 0.045);

    fund.connect(lp);
    fifth.connect(lp);
    lp.connect(env);
    env.connect(this.dryGain);
    env.connect(this.convolver);

    fund.start(t0);
    fifth.start(t0);
    fund.stop(t0 + dur + 0.22);
    fifth.stop(t0 + dur + 0.22);
  }

  private triggerGeigerCrackle(heat: number): void {
    if (!this.ctx || !this.dryGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 + Math.random() * 1100, t0);
    bp.Q.setValueAtTime(4.5, t0);

    const env = this.ctx.createGain();
    const amp = 0.05 + heat * 0.09;
    env.gain.setValueAtTime(amp, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.012);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.dryGain);
    src.start(t0, Math.random() * 0.2, 0.015);
  }

  triggerTritoneSeizureBell(): void {
    if (this.muted || !this.ctx || !this.dryGain || !this.convolver) return;
    const t0 = this.ctx.currentTime;
    const tritonePartials = [146.83, 207.65, 293.66, 415.3];

    for (const hz of tritonePartials) {
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const env = this.ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(hz, t0);

      mod.type = 'triangle';
      mod.frequency.setValueAtTime(hz * 2.41, t0);
      modGain.gain.setValueAtTime(hz * 0.65, t0);
      modGain.gain.exponentialRampToValueAtTime(1.0, t0 + 0.9);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.85);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(env);
      env.connect(this.dryGain);
      env.connect(this.convolver);

      mod.start(t0);
      carrier.start(t0);
      mod.stop(t0 + 1.9);
      carrier.stop(t0 + 1.9);
    }
  }
}

export const globalStethoscope = new StethoscopeSynth();
