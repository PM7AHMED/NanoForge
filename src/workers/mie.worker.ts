/// <reference lib="webworker" />
import { expose } from 'comlink';
import type { SrgbColor } from '../engine/color';
import { spectrum, type Spectrum, type SpectrumInput } from '../engine/mie';
import {
  getColorAt,
  getSpectrumAt,
  previewOutcome,
  simulate,
  type OutcomePreview,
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
  /** Headless run summarised for the designer's outcome preview and protocol. */
  previewOutcome(params: SimParams): OutcomePreview {
    return previewOutcome(params);
  },
};

export type MieWorkerApi = typeof api;

expose(api);
