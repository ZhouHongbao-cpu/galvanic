import type { DefibrillationComparison, DefibrillationDelta } from '../../chimera-core/types';
import { purifyCodeAst } from './astInstrumenter';
import { runVivisectorAutopsyAsync, runVivisectorAutopsySync } from './sandboxRunner';

function pctDelta(before: number, after: number): number {
  if (before <= 0) return after === 0 ? 0 : 100;
  return Number((((after - before) / before) * 100).toFixed(1));
}

function buildDelta(
  pathological: DefibrillationComparison['pathological'],
  cured: DefibrillationComparison['cured'],
): DefibrillationDelta {
  return {
    vitalityDelta: cured.metrics.vitalityScore - pathological.metrics.vitalityScore,
    cyclomaticDeltaPct: pctDelta(pathological.metrics.maxCyclomatic, cured.metrics.maxCyclomatic),
    stepsDeltaPct: pctDelta(pathological.metrics.totalExecutionSteps, cured.metrics.totalExecutionSteps),
    stackDeltaPct: pctDelta(pathological.metrics.peakStackOrQueueDepth, cured.metrics.peakStackOrQueueDepth),
    entropyDeltaBits: Number(
      (cured.metrics.shannonEntropyBits - pathological.metrics.shannonEntropyBits).toFixed(3),
    ),
    necroticCleared: Math.max(0, pathological.metrics.necroticNodeCount - cured.metrics.necroticNodeCount),
  };
}

export function computeDefibrillationDiffSync(
  pathologicalSource: string,
  providedCureSource?: string,
  titlePrefix = 'Specimen',
): DefibrillationComparison {
  const curedSourceCode = providedCureSource ?? purifyCodeAst(pathologicalSource);
  const pathological = runVivisectorAutopsySync(pathologicalSource, {
    title: `${titlePrefix} · Pathological Chamber`,
  });
  const cured = runVivisectorAutopsySync(curedSourceCode, {
    title: `${titlePrefix} · Defibrillated Cure`,
  });
  return {
    pathological,
    cured,
    curedSourceCode,
    delta: buildDelta(pathological, cured),
  };
}

export async function computeDefibrillationDiffAsync(
  pathologicalSource: string,
  providedCureSource?: string,
  titlePrefix = 'Specimen',
): Promise<DefibrillationComparison> {
  const curedSourceCode = providedCureSource ?? purifyCodeAst(pathologicalSource);
  const [pathological, cured] = await Promise.all([
    runVivisectorAutopsyAsync(pathologicalSource, { title: `${titlePrefix} · Pathological Chamber` }),
    runVivisectorAutopsyAsync(curedSourceCode, { title: `${titlePrefix} · Defibrillated Cure` }),
  ]);
  return {
    pathological,
    cured,
    curedSourceCode,
    delta: buildDelta(pathological, cured),
  };
}
