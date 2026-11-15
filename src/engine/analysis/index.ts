export {
  computeStoichiometry,
  defaultStockVolume,
  stockMassMg,
  type ElectronBalance,
  type ReagentMoles,
  type StockSolution,
  type Stoichiometry,
  type StockVolumes,
} from './stoichiometry';
export {
  analyzeSpectrum,
  locatePeak,
  maxAbsorbance,
  paperFwhm,
  valueAt,
  type AnalysisOptions,
  type Baseline,
  type FwhmMethod,
  type PeakWidthSteps,
  type SpectrumAnalysis,
  type SpectrumPoint,
} from './uvvis';
export { addInstrumentNoise, hashSeed, mulberry32, savitzkyGolay, type NoiseOptions } from './instrument';
export {
  buildPeakTable,
  diameterFromPeak,
  dipolePeak,
  haissFromPeak,
  haissFromRatio,
  type PeakTable,
  type SizeEstimate,
  type TableOptics,
} from './sizeEstimate';
