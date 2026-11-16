/// <reference lib="webworker" />
import { expose, transfer } from 'comlink';
import { UVVIS } from '../data/uvvis';
import {
  buildPeakTable,
  renderTem,
  type PeakTable,
  type RenderOptions,
  type TableOptics,
  type TemSpecimen,
  type TemView,
} from '../engine/analysis';
import type { SrgbColor } from '../engine/color';
import {
  auSizeCurve,
  frensPoints,
  metalsAtSize,
  summarizeRun,
  type FrensMarker,
  type MetalsAtSize,
  type RunSummary,
} from '../engine/compare';
import { spectrum, type Spectrum, type SpectrumInput } from '../engine/mie';
import { liquidOpacity } from '../features/reactor/reactorSetup';
import { measureAliquots, type AliquotRef, type MeasuredSpectrum } from '../features/uvvis/uvvisModel';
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
/** Size tables kept in the worker (one per metal and optics, including the aliquot's broadening). */
const MAX_PEAK_TABLES = 24;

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
   * /uvvis: spectra of the aliquots, each from its own snapshot, for the given
   * dilution and path. The simulation (metal, concentration, optics, and the
   * state of aliquots without a snapshot) is reused while the run is unchanged.
   */
  measureAliquots(
    params: SimParams,
    events: SimEvent[],
    aliquots: AliquotRef[],
    view: ViewOptions,
  ): { optics: SimulationResult['optics']; spectra: MeasuredSpectrum[] } {
    const key = JSON.stringify([params, events]);
    if (key !== measuredKey || !measuredSim) {
      measuredSim = simulate(params, events);
      measuredKey = key;
    }
    return { optics: measuredSim.optics, spectra: measureAliquots(measuredSim, aliquots, view) };
  },
  /**
   * Dipole λmax of monodisperse spheres against diameter (Mie) with the
   * sample's optics, for the size estimate in /uvvis. Cached.
   */
  peakTable(metal: 'Ag' | 'Au', optics: TableOptics): PeakTable {
    const key = `${metal}|${optics.dampingA}|${optics.nLocal}|${optics.broadeningEv}`;
    let table = peakTables.get(key);
    if (!table) {
      if (peakTables.size >= MAX_PEAK_TABLES) peakTables.delete(peakTables.keys().next().value as string);
      const r = UVVIS.sizeTable[metal];
      const step = UVVIS.sizeTable.step.value;
      const diameters = Array.from({ length: Math.floor((r.max - r.min) / step) + 1 }, (_, i) => r.min + i * step);
      table = buildPeakTable(metal, optics, diameters, UVVIS.peakSearchMin.value);
      peakTables.set(key, table);
    }
    return table;
  },
  /** /tem: the microscope image of a view as RGBA bytes (transferred, not copied). */
  renderTem(specimen: TemSpecimen, view: TemView, opts: RenderOptions): Uint8ClampedArray {
    const pixels = renderTem(specimen, view, opts);
    return transfer(pixels, [pixels.buffer]);
  },
  /** /compare: one headless run of a series (or a default experiment), read at its end. */
  compareRun(params: SimParams): RunSummary {
    const r = summarizeRun(params);
    return transfer(r, [r.absorbance.buffer]);
  },
  /** /compare: the Au size law over a citrate/Au range and Frens' published points. */
  frensReference(from: number, to: number): { curve: { x: number[]; y: number[] }; points: FrensMarker[] } {
    return { curve: auSizeCurve(from, to), points: frensPoints() };
  },
  /** /compare: Mie spectra of monodisperse Ag, Au and Pt spheres of one diameter in water. */
  metalsAtSize(diameterNm: number): MetalsAtSize {
    return metalsAtSize(diameterNm);
  },
  /** Headless run summarised for the designer's outcome preview and protocol. */
  previewOutcome(params: SimParams): OutcomePreview {
    return previewOutcome(params);
  },
};

export type MieWorkerApi = typeof api;

expose(api);
