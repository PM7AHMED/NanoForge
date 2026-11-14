import { BENCH, VISIBLE_RANGE, type ErlenmeyerSpec } from '../../data/apparatus';
import { EXPERIMENTS, type ExperimentId } from '../../data/experiments';
import type { MetalId } from '../../data/metals';
import type { ReagentId } from '../../data/reagents';
import type { SimParams } from '../../engine/synthesis';
import { flaskFor } from './flaskGeometry';

export type AdditionTool = 'burette' | 'pipette';

/** Playback speeds of the run (simulated seconds per real second). */
export const SPEEDS = [1, 10, 60] as const;
export type Speed = (typeof SPEEDS)[number];

/** What the bench looks like for a run, before time starts. Internal units. */
export interface ReactorSetup {
  experimentId: ExperimentId;
  metal: MetalId;
  /** Liquid in the flask before the added reagent goes in, L. */
  initialVolumeL: number;
  /** Liquid once every reagent is in, L. */
  finalVolumeL: number;
  /** The smallest standard Erlenmeyer that holds the final volume. */
  flask: ErlenmeyerSpec;
  /** The reagent added during the run (the one with an addition time). */
  addedReagent: ReagentId;
  tool: AdditionTool;
  temperatureK: number;
  /** Hot-plate heating level, 0 (off, room temperature) to 1 (boiling water). */
  heat: number;
  boiling: boolean;
  stirRpm: number;
  durationS: number;
  aliquotIntervalS: number;
  /** Vials in the rack: one per aliquot over the run. */
  vialCount: number;
}

/** A burette delivers NaBH₄ drop by drop; citrate goes in from a pipette in one shot. */
const TOOL: Partial<Record<ReagentId, AdditionTool>> = { NaBH4: 'burette', citrate: 'pipette' };

export function reactorSetup(params: SimParams): ReactorSetup {
  const exp = EXPERIMENTS[params.experimentId];
  const added = exp.steps.find((s) => s.additionTime !== undefined);
  if (!added) throw new Error(`Experiment ${exp.id} has no added reagent`);
  let initial = 0;
  let total = 0;
  for (const step of exp.steps) {
    const v = params.reagents[step.reagentId]?.volume ?? step.volume.default;
    total += v;
    if (step !== added) initial += v;
  }
  const T = params.temperatureK;
  const ambient = BENCH.ambient.value;
  const boilingK = BENCH.waterBoiling.value;
  const heat = Math.min(1, Math.max(0, (T - ambient) / (boilingK - ambient)));
  return {
    experimentId: exp.id,
    metal: exp.metal,
    initialVolumeL: initial,
    finalVolumeL: total,
    flask: flaskFor(total),
    addedReagent: added.reagentId,
    tool: TOOL[added.reagentId] ?? 'burette',
    temperatureK: T,
    heat,
    // Within 0.05 K of the boiling point counts as boiling (100 °C set point).
    boiling: T >= boilingK - 0.05,
    stirRpm: BENCH.stirRate.value,
    durationS: params.durationS,
    aliquotIntervalS: exp.aliquotInterval.value,
    vialCount: Math.floor(params.durationS / exp.aliquotInterval.value + 1e-9),
  };
}

/** Mean decadic absorbance over the visible range (380–780 nm). */
export function meanVisibleAbsorbance(wl: ArrayLike<number>, absorbance: ArrayLike<number>): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i] as number;
    if (w < VISIBLE_RANGE.min.value || w > VISIBLE_RANGE.max.value) continue;
    sum += absorbance[i] as number;
    n++;
  }
  return n > 0 ? sum / n : 0;
}

/**
 * Opacity of the liquid mesh from its mean visible absorbance: the share of
 * light it stops, 1 − 10^(−A), mapped onto [floor, ceiling] so that clear
 * water is still faintly visible and a dense colloid never hides the stir bar
 * completely (display choices, not physics).
 */
export const LIQUID_OPACITY = { floor: 0.22, ceiling: 0.94 } as const;

export function liquidOpacity(meanAbsorbance: number): number {
  const a = Number.isFinite(meanAbsorbance) ? Math.max(0, meanAbsorbance) : 0;
  const stopped = 1 - Math.pow(10, -a);
  return LIQUID_OPACITY.floor + (LIQUID_OPACITY.ceiling - LIQUID_OPACITY.floor) * stopped;
}

/** Below this mean absorbance the liquid is treated as clear water. */
export const MIN_ABSORBANCE = 0.01;

/**
 * Attenuation distance for the liquid's transmission material. three.js
 * attenuates light as attenuationColor^(d / attenuationDistance), which is
 * Beer–Lambert per colour channel. With attenuationDistance = L / A, light
 * crossing the flask (path L) reaches the given colour when A = 1, the colour
 * deepens as A grows (shorter distance) and fades to clear as A → 0.
 * `pathLength` and the result share one unit (scene cm).
 */
export function attenuationDistance(meanAbsorbance: number, pathLength: number): number {
  const a = Number.isFinite(meanAbsorbance) ? meanAbsorbance : 0;
  return pathLength / Math.max(MIN_ABSORBANCE, a);
}
