import type { OrganNode, TelemetryFrame } from './types';

export const MAX_RENDER_FRAMES = 1200;

/**
 * Peak-preserving telemetry trace downsampler (Validates Property 3).
 * Guarantees:
 * 1. Output length <= maxFrames (for maxFrames >= 8)
 * 2. Strictly monotonic increasing stepIndex
 * 3. Exact preservation of frames[0], frames[last], and global peak stackDepth frame
 * 4. Priority retention of FATAL_SEIZURE and CIRCUIT_TRIP anomaly frames
 */
export function downsampleTelemetryFrames(
  frames: readonly TelemetryFrame[],
  maxFrames: number = MAX_RENDER_FRAMES,
): TelemetryFrame[] {
  const safeCap = Math.max(8, Math.floor(maxFrames));
  if (frames.length === 0) return [];

  // Ensure monotonic input copy
  const ordered = [...frames].sort((a, b) => a.stepIndex - b.stepIndex);
  if (ordered.length <= safeCap) {
    return ordered;
  }

  const pinned = new Set<number>();
  pinned.add(0);
  pinned.add(ordered.length - 1);

  let peakStackIdx = 0;
  let peakInstabilityIdx = 0;
  const criticalEventIndices: number[] = [];

  for (let i = 0; i < ordered.length; i++) {
    const f = ordered[i];
    if (f.stackDepth > ordered[peakStackIdx].stackDepth) {
      peakStackIdx = i;
    }
    if (f.instabilityIndex > ordered[peakInstabilityIdx].instabilityIndex) {
      peakInstabilityIdx = i;
    }
    if (f.eventKind === 'FATAL_SEIZURE' || f.eventKind === 'CIRCUIT_TRIP') {
      criticalEventIndices.push(i);
    }
  }

  pinned.add(peakStackIdx);
  pinned.add(peakInstabilityIdx);

  const anomalyBudget = Math.max(1, Math.floor(safeCap * 0.25));
  if (criticalEventIndices.length <= anomalyBudget) {
    for (const idx of criticalEventIndices) pinned.add(idx);
  } else {
    const stride = criticalEventIndices.length / anomalyBudget;
    for (let k = 0; k < anomalyBudget; k++) {
      pinned.add(criticalEventIndices[Math.min(criticalEventIndices.length - 1, Math.floor(k * stride))]);
    }
  }

  const remaining = safeCap - pinned.size;
  if (remaining > 0) {
    const step = (ordered.length - 1) / (remaining + 1);
    for (let k = 1; k <= remaining; k++) {
      let candidate = Math.round(k * step);
      while (pinned.has(candidate) && candidate < ordered.length - 1) {
        candidate++;
      }
      if (!pinned.has(candidate)) {
        pinned.add(candidate);
      }
    }
  }

  const sortedIndices = Array.from(pinned).sort((a, b) => a - b);
  return sortedIndices.slice(0, safeCap).map((idx) => ordered[idx]);
}

export function getFrameAtCursor(frames: readonly TelemetryFrame[], cursorIndex: number): TelemetryFrame | null {
  if (frames.length === 0) return null;
  const clamped = Math.max(0, Math.min(frames.length - 1, Math.floor(cursorIndex)));
  return frames[clamped];
}

export function extractAnomalyMarkers(frames: readonly TelemetryFrame[]): number[] {
  const markers: number[] = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.eventKind === 'FATAL_SEIZURE' || f.eventKind === 'CIRCUIT_TRIP' || f.instabilityIndex >= 0.78) {
      markers.push(i);
    }
  }
  return markers;
}

export function computeNodeVisitHistogram(nodes: readonly OrganNode[], frames: readonly TelemetryFrame[]): number[] {
  if (nodes.length === 0) return [];
  const idxMap = new Map<string, number>();
  nodes.forEach((n, idx) => idxMap.set(n.id, idx));
  const counts = new Array<number>(nodes.length).fill(0);
  for (const frame of frames) {
    const bucket = idxMap.get(frame.activeNodeId);
    if (bucket !== undefined) {
      counts[bucket]++;
    }
  }
  return counts;
}
