export function buildGothicCathedralImpulse(ctx: BaseAudioContext, durationSec = 2.2): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  let seed = 0x1818cafe;
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };

  const earlyTapMs = [17, 29, 43, 61, 83, 109];

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;

    for (let k = 0; k < earlyTapMs.length; k++) {
      const idx = Math.min(length - 1, Math.floor(((earlyTapMs[k] + ch * 6) / 1000) * sampleRate));
      data[idx] += (ch === 0 ? 0.42 : -0.38) * Math.pow(0.76, k);
    }

    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 3.1) * (1 - Math.exp(-i / (sampleRate * 0.018)));
      const white = nextRand();
      const damp = 0.28 + 0.45 * (1 - t);
      lpState = lpState + damp * (white - lpState);
      data[i] += lpState * env * 0.34;
    }
  }

  return buffer;
}
