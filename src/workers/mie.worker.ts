/// <reference lib="webworker" />
import { expose } from 'comlink';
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
  /** Headless run summarised for the designer's outcome preview and protocol. */
  previewOutcome(params: SimParams): OutcomePreview {
    return previewOutcome(params);
  },
};

export type MieWorkerApi = typeof api;

expose(api);
