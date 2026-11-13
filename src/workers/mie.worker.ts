/// <reference lib="webworker" />
import { expose } from 'comlink';
import { spectrum, type Spectrum, type SpectrumInput } from '../engine/mie';

/**
 * Web Worker running the Mie engine off the main thread. The cross-section
 * cache lives in the engine module, so it persists for the worker's lifetime.
 */
const api = {
  spectrum(input: SpectrumInput): Spectrum {
    return spectrum(input);
  },
};

export type MieWorkerApi = typeof api;

expose(api);
