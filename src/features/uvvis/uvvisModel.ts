import { EXPERIMENT_IDS, EXPERIMENTS, type ExperimentId } from '../../data/experiments';
import { METALS, type MetalId } from '../../data/metals';
import { UVVIS } from '../../data/uvvis';
import {
  addInstrumentNoise,
  analyzeSpectrum,
  hashSeed,
  maxAbsorbance,
  savitzkyGolay,
  valueAt,
  type SpectrumAnalysis,
} from '../../engine/analysis';
import { WAVELENGTHS_NM } from '../../engine/mie/grid';
import {
  colorOfState,
  defaultSimParams,
  spectrumOfState,
  stateAt,
  type SimEvent,
  type SimParams,
  type SimulationResult,
  type SynthesisStatus,
  type TimelinePoint,
  type ViewOptions,
} from '../../engine/synthesis';
import { formatNumber, toDisplay } from '../../lib/units';
import type { RunRecord } from '../../store/runStore';

/** An aliquot to measure. */
export interface AliquotRef {
  id: string;
  /** Time it was drawn, s. */
  t: number;
  /** State of the colloid stored when it was drawn (saved runs); null = the simulation's state at t (default runs). */
  state: TimelinePoint | null;
}

/** A run the instrument can measure: a saved reactor run, or the default run of an experiment. */
export interface RunSource {
  key: string;
  label: string;
  experimentId: ExperimentId;
  params: SimParams;
  events: SimEvent[];
  aliquots: AliquotRef[];
  /** The saved run's id (for links to /tem); null for a default run. */
  runId: string | null;
}

const clock = (t: number) => {
  const s = Math.round(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Aliquot label, e.g. "5 min" or "2:30 min". */
export function aliquotLabel(t: number): string {
  return Math.abs(t % 60) < 0.5 ? `${formatNumber(toDisplay(t, 'min'), 0)} min` : `${clock(t)} min`;
}

/**
 * Default run: the experiment's default design, with the reactor's automatic
 * schedule of aliquots (t = 0, then every aliquotInterval up to the end).
 */
export function defaultRun(experimentId: ExperimentId): RunSource {
  const exp = EXPERIMENTS[experimentId];
  const aliquots: RunSource['aliquots'] = [];
  for (let t = 0; t <= exp.duration.value + 1e-9; t += exp.aliquotInterval.value) {
    aliquots.push({ id: `default-${experimentId}-${Math.round(t)}`, t, state: null });
  }
  return {
    key: `default:${experimentId}`,
    label: `التجربة الافتراضية: ${METALS[exp.metal].nameAr}`,
    experimentId,
    params: defaultSimParams(experimentId),
    events: [],
    aliquots,
    runId: null,
  };
}

/** Saved reactor runs that have aliquots (newest first), then the three default runs. */
export function runSources(runs: RunRecord[]): RunSource[] {
  const withAliquots = runs.filter((r) => r.aliquots.length > 0).sort((a, b) => b.createdAt - a.createdAt);
  const saved = withAliquots
    .map((r, i): RunSource => {
      const exp = EXPERIMENTS[r.experimentId];
      const n = r.aliquots.length;
      return {
        key: `run:${r.id}`,
        label: `تجربة المفاعل ${withAliquots.length - i}: ${METALS[exp.metal].nameAr}، ${n} ${n === 1 ? 'عيّنة' : 'عيّنات'}`,
        experimentId: r.experimentId,
        params: r.params,
        events: r.events,
        aliquots: r.aliquots.map((a) => ({ id: a.id, t: a.t, state: a.state })),
        runId: r.id,
      };
    });
  return [...saved, ...EXPERIMENT_IDS.map(defaultRun)];
}

// ---------------------------------------------------------------------------
// Measurement (runs in the worker)

/** One measured aliquot: absorbance on the full 200–900 nm grid and the cuvette colour. */
export interface MeasuredSpectrum {
  id: string;
  t: number;
  /** The state the spectrum was computed from. */
  state: TimelinePoint;
  absorbance: Float64Array;
  /** Precursor band alone (PtCl₆²⁻ / AuCl₄⁻), same grid. */
  precursor: Float64Array;
  hex: string;
}

/**
 * Spectrum of every aliquot at the given dilution and path. Each aliquot is
 * measured from its own snapshot (the state stored when it was drawn), so
 * what happened to the flask later cannot change it; an aliquot without a
 * snapshot (default runs) uses the simulation's state at its time.
 */
export function measureAliquots(
  sim: Pick<SimulationResult, 'metal' | 'metalMolPerL' | 'optics' | 'points'>,
  aliquots: AliquotRef[],
  view: ViewOptions,
): MeasuredSpectrum[] {
  return aliquots.map((a) => {
    const state = a.state ?? stateAt(sim, a.t);
    const s = spectrumOfState(sim, state, view);
    return { id: a.id, t: a.t, state, absorbance: s.absorbance, precursor: s.parts.precursor, hex: colorOfState(sim, state, view).hex };
  });
}

// ---------------------------------------------------------------------------
// Dilution

export interface DilutionSetting {
  /** Drops of colloid. */
  drops: number;
  /** Water, L. */
  diluent: number;
}

/** The experiment's own dilution expressed in drops (one drop = UVVIS.dropVolume). */
export function defaultDilution(experimentId: ExperimentId): DilutionSetting {
  const d = EXPERIMENTS[experimentId].dilution;
  const drops = d.drops?.count.value ?? Math.round(d.sampleVolume.value / UVVIS.dropVolume.value);
  return { drops, diluent: d.diluentVolume.value };
}

/** (sample + water) ÷ sample. */
export function dilutionFactor({ drops, diluent }: DilutionSetting): number {
  const sample = drops * UVVIS.dropVolume.value;
  return sample > 0 ? (sample + diluent) / sample : 1;
}

// ---------------------------------------------------------------------------
// Measured spectra on the instrument's range

export interface MeasuredAliquot {
  id: string;
  t: number;
  label: string;
  /** Cuvette colour at this dilution. */
  hex: string;
  /** Status of the colloid when the aliquot was drawn. */
  status: SynthesisStatus;
  /** Inhomogeneous broadening of the band at that moment, eV (the size table uses the same). */
  broadeningEv: number;
  /** Absorbance shown (noisy when noise is on), on `wl`. */
  shown: Float64Array;
  analysis: SpectrumAnalysis;
  /** Highest absorbance shown in the range. */
  aMax: number;
}

export interface Range {
  min: number;
  max: number;
}

export const rangeOf = (metal: MetalId): Range => ({ min: UVVIS.range[metal].min, max: UVVIS.range[metal].max });

/** Grid wavelengths inside the range. */
export function rangeGrid(range: Range): Float64Array {
  return Float64Array.from(WAVELENGTHS_NM.filter((w) => w >= range.min && w <= range.max));
}

/** Crops a full-grid (200–900 nm) array to the range. */
export function crop(full: ArrayLike<number>, range: Range): Float64Array {
  const i0 = WAVELENGTHS_NM.indexOf(range.min);
  const i1 = WAVELENGTHS_NM.indexOf(range.max);
  return Float64Array.from({ length: i1 - i0 + 1 }, (_, k) => full[i0 + k] as number);
}

/**
 * What the instrument shows and how it reads it: the spectrum on the range,
 * with repeatable noise (seed = aliquot id) if asked, and the paper-method
 * analysis (on a smoothed copy when noisy).
 */
export function processAliquot(
  a: Pick<MeasuredSpectrum, 'id' | 't' | 'hex' | 'absorbance' | 'state'>,
  range: Range,
  noise: boolean,
): MeasuredAliquot {
  const wl = rangeGrid(range);
  const clean = crop(a.absorbance, range);
  const n = UVVIS.noise;
  const shown = noise
    ? addInstrumentNoise(wl, clean, { sigma: n.sigma.value, drift: n.drift.value, seed: hashSeed(a.id) })
    : clean;
  const analysed = noise ? savitzkyGolay(shown, n.smoothHalfWindow.value) : shown;
  const analysis = analyzeSpectrum(wl, analysed, {
    rangeMin: range.min,
    rangeMax: range.max,
    peakSearchMin: UVVIS.peakSearchMin.value,
    minProminence: noise ? n.minProminenceSigmas.value * n.sigma.value : 0,
  });
  return {
    id: a.id,
    t: a.t,
    label: aliquotLabel(a.t),
    hex: a.hex,
    status: a.state.status,
    broadeningEv: a.state.broadeningEv,
    shown,
    analysis,
    aMax: maxAbsorbance(wl, shown, range.min, range.max),
  };
}

/** Absorbance at a wavelength of a shown spectrum. */
export function absorbanceAt(shown: ArrayLike<number>, range: Range, nm: number): number {
  return valueAt(rangeGrid(range), shown, nm);
}

// ---------------------------------------------------------------------------
// CSV

/** wavelength column, then one absorbance column per aliquot (header = time). */
export function spectraCsv(range: Range, aliquots: Pick<MeasuredAliquot, 't' | 'shown'>[]): string {
  const wl = rangeGrid(range);
  const header = ['wavelength_nm', ...aliquots.map((a) => `A_t=${formatNumber(toDisplay(a.t, 'min'), 2)}min`)];
  const rows = [header.join(',')];
  for (let i = 0; i < wl.length; i++) {
    rows.push([formatNumber(wl[i] as number, 1), ...aliquots.map((a) => (a.shown[i] as number).toFixed(5))].join(','));
  }
  return rows.join('\n') + '\n';
}
