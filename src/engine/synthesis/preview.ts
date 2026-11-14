import { EXPERIMENTS } from '../../data/experiments';
import { PREVIEW } from '../../data/synthesis';
import { findLambdaMax, peakFwhm } from '../mie/peaks';
import { flaskView, getColorAt, getSpectrumAt, stateAt, vialView } from './observe';
import { simulate } from './simulate';
import type { SimParams, SimulationResult, SimWarning, SynthesisStatus } from './types';

/** What the colloid looks like and measures at one time. */
export interface OutcomeSample {
  /** Time, s. */
  t: number;
  /** Fraction of the metal ions reduced, 0–1. */
  X: number;
  /** Median diameter, nm. */
  dMedian: number;
  sigmaG: number;
  status: SynthesisStatus;
  /** Colour of the undiluted colloid in the flask, "#rrggbb". */
  flaskHex: string;
  /** Colour of the diluted aliquot in the cuvette, "#rrggbb". */
  vialHex: string;
  /** Plasmon peak of the diluted aliquot, nm; null when there is none (Pt). */
  lambdaMax: number | null;
  /** Width of that peak, nm; null when it cannot be measured. */
  fwhm: number | null;
}

export interface OutcomePreview {
  experimentId: SimParams['experimentId'];
  /** At the end of the run (durationS). */
  final: OutcomeSample;
  /** Flask colour as the reaction goes: t = 0, then where X first reaches each PREVIEW fraction. */
  progression: OutcomeSample[];
  /** One sample per aliquot of the protocol (every aliquotInterval up to durationS). */
  aliquots: OutcomeSample[];
  /** When the reductant has all been added; null for a one-shot addition. */
  additionEnd: OutcomeSample | null;
  warnings: SimWarning[];
}

function sampleAt(sim: SimulationResult, t: number): OutcomeSample {
  const s = stateAt(sim, t);
  const vial = vialView(sim);
  const spec = getSpectrumAt(sim, t, vial);
  const peak = findLambdaMax(spec.wl, spec.absorbance, PREVIEW.peakSearchMin.value, 900);
  return {
    t,
    X: s.X,
    dMedian: s.dMedian,
    sigmaG: s.sigmaG,
    status: s.status,
    flaskHex: getColorAt(sim, t, flaskView()).hex,
    vialHex: getColorAt(sim, t, vial).hex,
    lambdaMax: peak ? peak.wl : null,
    fwhm: peak ? peakFwhm(spec.wl, spec.absorbance, peak.index) : null,
  };
}

/** The reductant step's addition time, s (citrate for Au, NaBH₄ otherwise). */
function reductantAdditionTime(params: SimParams): number {
  const exp = EXPERIMENTS[params.experimentId];
  const step = exp.steps.find((s) => s.role === 'reducer' || s.role === 'reducer-stabilizer');
  return step ? (params.reagents[step.reagentId]?.additionTime ?? 0) : 0;
}

/**
 * Runs the synthesis model headless and summarises it for the designer:
 * the final state, the flask colour along the way, the aliquots and the
 * warnings. Pure; call it through the worker from the UI.
 */
export function previewOutcome(params: SimParams): OutcomePreview {
  const sim = simulate(params);
  const exp = EXPERIMENTS[params.experimentId];
  const end = params.durationS;

  const progressTimes = [0];
  for (const f of PREVIEW.progressFractions.value) {
    const p = sim.points.find((pt) => pt.X >= f);
    if (p && !progressTimes.includes(p.t)) progressTimes.push(p.t);
  }

  const aliquotTimes: number[] = [];
  const every = exp.aliquotInterval.value;
  for (let t = every; t <= end + 1e-9; t += every) aliquotTimes.push(t);

  const tAdd = reductantAdditionTime(params);
  return {
    experimentId: params.experimentId,
    final: sampleAt(sim, end),
    progression: progressTimes.map((t) => sampleAt(sim, t)),
    aliquots: aliquotTimes.map((t) => sampleAt(sim, t)),
    additionEnd: tAdd > 0 ? sampleAt(sim, Math.min(tAdd, end)) : null,
    warnings: sim.warnings,
  };
}
