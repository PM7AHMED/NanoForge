import { OUT_OF_RANGE_WARNINGS, SERIES_LIMITS, type SeriesVariable, type Spacing } from '../../data/compare';
import { EXPERIMENTS, precursorOf } from '../../data/experiments';
import type { MetalId } from '../../data/metals';
import { PREVIEW, type WarningCode } from '../../data/synthesis';
import { UVVIS } from '../../data/uvvis';
import { analyzeSpectrum, type FwhmMethod } from '../analysis/uvvis';
import { WAVELENGTHS_NM } from '../mie/grid';
import { colorOfState, flaskView, spectrumOfState, stateAt, vialView } from '../synthesis/observe';
import { simulate } from '../synthesis/simulate';
import type { SimParams, SimulationResult, SynthesisStatus } from '../synthesis/types';

/**
 * Values of a one-variable series: `n` points from `start` to `end`,
 * equally spaced (linear) or in equal ratios (logarithmic).
 */
export function seriesValues(start: number, end: number, n: number, spacing: Spacing): number[] {
  if (!(n >= 2)) throw new RangeError('a series needs at least 2 runs');
  if (spacing === 'log' && !(start > 0 && end > 0)) throw new RangeError('logarithmic spacing needs positive values');
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1);
    if (i === n - 1) return end;
    return spacing === 'log' ? start * (end / start) ** f : start + f * (end - start);
  });
}

/** Moles of the metal salt in the parameters, mol. */
function metalMoles(params: SimParams): number {
  const step = precursorOf(EXPERIMENTS[params.experimentId]);
  const a = params.reagents[step.reagentId];
  if (!a) throw new Error(`${params.experimentId}: missing precursor`);
  return a.volume * a.concentration;
}

/** The value the variable has in the parameters (internal units). */
export function variableValue(params: SimParams, v: SeriesVariable): number {
  const t = v.target;
  if (t.kind === 'temperature') return params.temperatureK;
  const a = params.reagents[t.reagentId];
  if (!a) throw new Error(`${params.experimentId}: missing reagent ${t.reagentId}`);
  return t.kind === 'additionTime' ? a.additionTime : (a.volume * a.concentration) / metalMoles(params);
}

/**
 * The parameters with the variable set to `value`. A molar ratio is set
 * through the reagent's concentration, so the volumes (and the metal
 * concentration of the colloid) stay the same along the series.
 */
export function applyVariable(base: SimParams, v: SeriesVariable, value: number): SimParams {
  if (base.experimentId !== v.experimentId) throw new Error(`${v.id} belongs to ${v.experimentId}`);
  if (!(value >= 0)) throw new RangeError('series value must be ≥ 0');
  const t = v.target;
  if (t.kind === 'temperature') return { ...base, temperatureK: value };
  const a = base.reagents[t.reagentId];
  if (!a) throw new Error(`${base.experimentId}: missing reagent ${t.reagentId}`);
  if (t.kind === 'additionTime') return { ...base, reagents: { ...base.reagents, [t.reagentId]: { ...a, additionTime: value } } };
  if (!(a.volume > 0)) throw new RangeError(`${t.reagentId}: volume must be > 0 to set a ratio`);
  const concentration = (value * metalMoles(base)) / a.volume;
  return { ...base, reagents: { ...base.reagents, [t.reagentId]: { ...a, concentration } } };
}

/**
 * Time at which the reduced fraction X first reaches `fraction` (default
 * 0.95), s, by linear interpolation between timeline samples; null when the
 * run ends before.
 */
export function completionTime(sim: Pick<SimulationResult, 'points'>, fraction = SERIES_LIMITS.completion.value): number | null {
  const pts = sim.points;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (p.X >= fraction) {
      if (i === 0) return p.t;
      const q = pts[i - 1]!;
      return q.t + ((fraction - q.X) / (p.X - q.X)) * (p.t - q.t);
    }
  }
  return null;
}

/** A model warning that puts the run outside the calibrated range. */
export interface RangeNote {
  code: WarningCode;
  messageAr: string;
}

/** The end of one headless run, as the comparison shows it. */
export interface RunSummary {
  experimentId: SimParams['experimentId'];
  metal: MetalId;
  /** Time of the summary (end of the run), s. */
  t: number;
  X: number;
  /** Median diameter, nm. */
  dMedian: number;
  sigmaG: number;
  status: SynthesisStatus;
  /** Plasmon peak of the diluted aliquot (paper's method), nm; null when there is none. */
  lambdaMax: number | null;
  fwhm: number | null;
  fwhmMethod: FwhmMethod | null;
  /** Time for 95 % of the metal to be reduced, s; null if not reached within the run. */
  t95: number | null;
  /** Colours of the diluted aliquot (1 cm) and of the flask, "#rrggbb". */
  vialHex: string;
  flaskHex: string;
  /** Wavelengths of `absorbance`: the metal's UV-Vis range, nm. */
  rangeMin: number;
  rangeMax: number;
  /** Absorbance of the diluted aliquot on rangeMin…rangeMax, 1 nm steps. */
  absorbance: Float64Array;
  /** Warnings that put the run outside the model's calibrated range (empty when inside). */
  outOfRange: RangeNote[];
}

/**
 * Runs the synthesis model headless and reads the end of the run: size,
 * the aliquot's spectrum read with the paper's method, t95 and colours.
 */
export function summarizeRun(params: SimParams): RunSummary {
  const sim = simulate(params);
  const t = params.durationS;
  const s = stateAt(sim, t);
  const vial = vialView(sim);
  const spec = spectrumOfState(sim, s, vial);
  const range = UVVIS.range[sim.metal];
  const i0 = WAVELENGTHS_NM.indexOf(range.min);
  const i1 = WAVELENGTHS_NM.indexOf(range.max);
  const wl = WAVELENGTHS_NM.slice(i0, i1 + 1);
  const absorbance = spec.absorbance.slice(i0, i1 + 1);
  const a = analyzeSpectrum(wl, absorbance, {
    rangeMin: range.min,
    rangeMax: range.max,
    peakSearchMin: PREVIEW.peakSearchMin.value,
    // A peak must stand clear of the instrument noise: an almost empty (precipitated) spectrum has none.
    minProminence: UVVIS.noise.minProminenceSigmas.value * UVVIS.noise.sigma.value,
  });
  const seen = new Set<WarningCode>();
  const outOfRange: RangeNote[] = [];
  for (const w of sim.warnings) {
    if (OUT_OF_RANGE_WARNINGS.includes(w.code) && !seen.has(w.code)) {
      seen.add(w.code);
      outOfRange.push({ code: w.code, messageAr: w.messageAr });
    }
  }
  return {
    experimentId: params.experimentId,
    metal: sim.metal,
    t,
    X: s.X,
    dMedian: s.dMedian,
    sigmaG: s.sigmaG,
    status: s.status,
    lambdaMax: a.kind === 'peak' ? a.lambdaMax : null,
    fwhm: a.kind === 'peak' ? a.width.fwhm : null,
    fwhmMethod: a.kind === 'peak' ? a.width.method : null,
    t95: completionTime(sim),
    vialHex: colorOfState(sim, s, vial).hex,
    flaskHex: colorOfState(sim, s, flaskView()).hex,
    rangeMin: range.min,
    rangeMax: range.max,
    absorbance,
    outOfRange,
  };
}
