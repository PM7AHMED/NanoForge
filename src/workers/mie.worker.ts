/// <reference lib="webworker" />
import { expose } from 'comlink';
import { UVVIS } from '../data/uvvis';
import { buildPeakTable, type PeakTable } from '../engine/analysis';
import type { SrgbColor } from '../engine/color';
import { spectrum, type Spectrum, type SpectrumInput } from '../engine/mie';
import { liquidOpacity } from '../features/reactor/reactorSetup';
import {
  getColorAt,
  getSpectrumAt,
  previewOutcome,
  reactorFrames,
  simulate,
  type OutcomePreview,
  type ReactorFrame,
  type SparkGrid,
  type SimEvent,
  type SimParams,
  type SimulationResult,
  type SpectrumAt,
  type ViewOptions,
} from '../engine/synthesis';

/**
 * Web Worker running the Mie and synthesis engines off the main thread. The
 * cross-section cache lives in the engine module, so it persists for the
 * worker's lifetime. The simulation result is plain data: the caller passes
 * it back to getSpectrumAt / getColorAt.
 */
/** The last simulation /uvvis asked for, so a change of dilution does not re-run it. */
let measuredKey = '';
let measuredSim: SimulationResult | null = null;
const peakTables = new Map<string, PeakTable>();

/** One measured aliquot: absorbance on the full 200–900 nm grid and the cuvette colour. */
export interface MeasuredSpectrum {
  t: number;
  absorbance: Float64Array;
  /** Precursor band alone (PtCl₆²⁻ / AuCl₄⁻), same grid. */
  precursor: Float64Array;
  hex: string;
}

const api = {
  spectrum(input: SpectrumInput): Spectrum {
    return spectrum(input);
  },
  simulate(params: SimParams, events: SimEvent[] = []): SimulationResult {
    return simulate(params, events);
  },
  getSpectrumAt(sim: SimulationResult, t: number, view: ViewOptions): SpectrumAt {
    return getSpectrumAt(sim, t, view);
  },
  getColorAt(sim: SimulationResult, t: number, view: ViewOptions): SrgbColor {
    return getColorAt(sim, t, view);
  },
  /**
   * The reactor's run: simulate, then precompute every 5 s sample at or after
   * `fromT` (colour, opacity, scattering at 532 nm, spectrum sparkline).
   */
  reactorRun(
    params: SimParams,
    events: SimEvent[],
    spark: SparkGrid,
    fromT = 0,
  ): { sim: SimulationResult; frames: (ReactorFrame & { opacity: number })[] } {
    const sim = simulate(params, events);
    const frames = reactorFrames(sim, spark, fromT).map((f) => ({ ...f, opacity: liquidOpacity(f.meanAbsorbance) }));
    return { sim, frames };
  },
  /**
   * /uvvis: spectra of the aliquots at times `times` for the given dilution and
   * path. The simulation is reused while the run (params, events) is unchanged.
   */
  measureAliquots(
    params: SimParams,
    events: SimEvent[],
    times: number[],
    view: ViewOptions,
  ): { optics: SimulationResult['optics']; spectra: MeasuredSpectrum[] } {
    const key = JSON.stringify([params, events]);
    if (key !== measuredKey || !measuredSim) {
      measuredSim = simulate(params, events);
      measuredKey = key;
    }
    const sim = measuredSim;
    const spectra = times.map((t) => {
      const s = getSpectrumAt(sim, t, view);
      return { t, absorbance: s.absorbance, precursor: s.parts.precursor, hex: getColorAt(sim, t, view).hex };
    });
    return { optics: sim.optics, spectra };
  },
  /** λmax of monodisperse spheres against diameter (Mie), for the size estimate in /uvvis. Cached. */
  peakTable(metal: 'Ag' | 'Au', optics: { dampingA: number; nLocal: number }): PeakTable {
    const key = `${metal}|${optics.dampingA}|${optics.nLocal}`;
    let table = peakTables.get(key);
    if (!table) {
      const r = UVVIS.sizeTable[metal];
      const step = UVVIS.sizeTable.step.value;
      const diameters = Array.from({ length: Math.floor((r.max - r.min) / step) + 1 }, (_, i) => r.min + i * step);
      table = buildPeakTable(metal, optics, diameters, UVVIS.peakSearchMin.value);
      peakTables.set(key, table);
    }
    return table;
  },
  /** Headless run summarised for the designer's outcome preview and protocol. */
  previewOutcome(params: SimParams): OutcomePreview {
    return previewOutcome(params);
  },
};

export type MieWorkerApi = typeof api;

expose(api);
