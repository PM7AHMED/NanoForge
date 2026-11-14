import type { ExperimentId } from '../../data/experiments';
import type { MetalId } from '../../data/metals';
import type { ReagentId } from '../../data/reagents';
import type { WarningCode } from '../../data/synthesis';

export type SynthesisStatus = 'normal' | 'incomplete' | 'aggregating' | 'precipitated';

/** Amount of one reagent solution, internal units. */
export interface ReagentAmount {
  /** Volume of the solution, L. */
  volume: number;
  /** Concentration of the solution before mixing, mol/L. */
  concentration: number;
  /** Time over which it is added, s (0 = one shot). */
  additionTime: number;
}

export interface SimParams {
  experimentId: ExperimentId;
  /** Every reagent step of the experiment, by reagent id. */
  reagents: Partial<Record<ReagentId, ReagentAmount>>;
  /** Reaction temperature, K. */
  temperatureK: number;
  /** Simulated time after the reductant starts going in, s. */
  durationS: number;
}

/** NaCl added to the colloid at time t; `concentration` is what it adds to the colloid, mol/L. */
export interface AddNaClEvent {
  type: 'addNaCl';
  t: number;
  concentration: number;
}

export type SimEvent = AddNaClEvent;

/** One sample of the timeline. Fractions are of the reduced metal unless stated. */
export interface TimelinePoint {
  /** Time, s. */
  t: number;
  /** Fraction of the metal ions reduced, 0–1. */
  X: number;
  /** Median diameter of the primary particles, nm (0 before nucleation). */
  dMedian: number;
  /** Geometric standard deviation of the primary particles. */
  sigmaG: number;
  /** Isolated (non-aggregated, not settled) primary particles per litre. */
  particlesPerL: number;
  status: SynthesisStatus;
  /** Share of the reduced metal in aggregates still suspended (includes the Au transient). */
  aggFraction: number;
  /** Share of the reduced metal that has settled to the bottom. */
  settledFraction: number;
  /** Share of the metal still present as precursor ions, 1 − X. */
  precursorRemaining: number;
  temperatureK: number;
  /** Inhomogeneous broadening of the particle band, Gaussian FWHM in eV (Ag only; 0 otherwise). */
  broadeningEv: number;
}

export interface SimWarning {
  code: WarningCode;
  messageAr: string;
  /** Time from which the warning applies, s. */
  t: number;
}

export interface SimulationResult {
  experimentId: ExperimentId;
  metal: MetalId;
  params: SimParams;
  events: SimEvent[];
  /** Total liquid volume once every reagent is in, L. */
  totalVolumeL: number;
  /** Metal concentration if every ion were reduced, mol/L (in the total volume). */
  metalMolPerL: number;
  /** Final median diameter of the model, nm. */
  dFinal: number;
  sigmaFinal: number;
  /** Molar ratios to the metal used by the model (absent when not applicable). */
  ratios: {
    reducerToMetal?: number;
    stabilizerToMetal?: number;
    /** Electrons supplied ÷ electrons needed (NaBH₄ only). */
    electronRatio?: number;
  };
  /** Optical settings passed to the Mie engine. */
  optics: { dampingA: number; nLocal: number };
  warnings: SimWarning[];
  /** Samples every SIMULATION.timelineStep seconds from 0 to durationS. */
  points: TimelinePoint[];
}
