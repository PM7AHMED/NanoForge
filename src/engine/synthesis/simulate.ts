import { METALS } from '../../data/metals';
import { AU_MODEL, COLLOID_STABILITY, SIMULATION, WARNINGS_AR } from '../../data/synthesis';
import { lognormalBins, particleNumberDensity } from '../mie/distribution';
import {
  auTransientEnvelope,
  medianDiameter,
  naclAggregationTarget,
  reducedFraction,
  relax,
} from './kinetics';
import { makePlan, type Plan } from './setup';
import type {
  SimEvent,
  SimParams,
  SimulationResult,
  SynthesisStatus,
  SimWarning,
  TimelinePoint,
} from './types';

/** Builds an `addNaCl` event: `concentration` mol/L of NaCl added to the colloid at time t (s). */
export function addNaCl(concentration: number, t: number): SimEvent {
  return { type: 'addNaCl', t, concentration };
}

function validateEvents(events: readonly SimEvent[]): SimEvent[] {
  for (const e of events) {
    if (e.type !== 'addNaCl') throw new Error(`unknown event ${(e as { type: string }).type}`);
    if (!(e.t >= 0)) throw new RangeError('event time must be ≥ 0');
    if (!(e.concentration >= 0)) throw new RangeError('NaCl concentration must be ≥ 0');
  }
  return [...events].sort((a, b) => a.t - b.t);
}

/** NaCl concentration in the colloid at time t: the sum of every addition so far, mol/L. */
function naclAt(events: readonly SimEvent[], t: number): number {
  let c = 0;
  for (const e of events) if (e.type === 'addNaCl' && e.t <= t) c += e.concentration;
  return c;
}

function statusAt(plan: Plan, naclTarget: number, settled: number): SynthesisStatus {
  if (plan.baseStatus === 'precipitated') return 'precipitated';
  if (settled >= COLLOID_STABILITY.precipitatedAbove.value) return 'precipitated';
  if (plan.baseStatus === 'aggregating' || naclTarget > 0) return 'aggregating';
  return plan.baseStatus;
}

/**
 * Runs the synthesis model and returns a timeline sampled every 5 s.
 *
 * Model (docs/model.md): burst nucleation then growth at a fixed particle
 * count (LaMer). X(t) = min(1 − e^(−t/τ), cap(t)); d = d_final·X^(1/3);
 * σg relaxes from σ_0 to σ_final with τ_ripen. Aggregation and settling are
 * two first-order steps integrated at 1 s:
 *   d(f_agg + f_set)/dt ← (f_target − f_agg − f_set)/τ_agg,  df_set/dt = f_agg/τ_settle
 */
export function simulate(params: SimParams, events: readonly SimEvent[] = []): SimulationResult {
  const plan = makePlan(params);
  const evts = validateEvents(events);
  const dt = SIMULATION.integrationStep.value;
  const every = Math.round(SIMULATION.timelineStep.value / dt);
  const nSteps = Math.floor(params.durationS / dt + 1e-9);
  const tauAgg = COLLOID_STABILITY.aggregationTime.value;
  const tauSettle = COLLOID_STABILITY.settlingTime.value;
  const metal = METALS[plan.metal];

  const warnings: SimWarning[] = [...plan.warnings];
  const saltWarningAt = evts.find((e) => naclAggregationTarget(naclAt(evts, e.t)) > 0)?.t;
  if (saltWarningAt !== undefined) {
    warnings.push({ code: 'nacl-aggregation', messageAr: WARNINGS_AR['nacl-aggregation'], t: saltWarningAt });
  }

  let fAgg = 0;
  let fSet = 0;
  const points: TimelinePoint[] = [];

  for (let k = 0; k <= nSteps; k++) {
    const t = k * dt;
    const naclTarget = naclAggregationTarget(naclAt(evts, t));
    if (k > 0) {
      const target = Math.max(plan.chemAggregationTarget, naclTarget);
      const gain = Math.max(0, target - fAgg - fSet) * (1 - Math.exp(-dt / tauAgg));
      const settle = fAgg * (1 - Math.exp(-dt / tauSettle));
      fAgg += gain - settle;
      fSet += settle;
    }
    if (k % every !== 0 && k !== nSteps) continue;

    const X = reducedFraction(t, plan.tau, plan.cap(t));
    const dMedian = medianDiameter(plan.dFinal, X);
    const sigmaG = Number.isFinite(plan.tauRipen)
      ? relax(plan.sigma0, plan.sigmaFinal, t, plan.tauRipen)
      : plan.sigmaFinal;
    const broadeningEv =
      plan.broadening0 > 0 ? relax(plan.broadening0, plan.broadeningFinal, t, plan.tauRipen) : 0;
    const transient =
      plan.transientTimeScale !== null
        ? AU_MODEL.transient.peakFraction.value * auTransientEnvelope(t, plan.transientTimeScale)
        : 0;
    const aggFraction = fAgg + transient * Math.max(0, 1 - fAgg - fSet);
    const isolated = Math.max(0, 1 - aggFraction - fSet);

    let particlesPerL = 0;
    if (X > 0 && dMedian > 0 && isolated > 0) {
      const bins = lognormalBins(dMedian, sigmaG);
      // particles per cm³ of 1 L of colloid → per L
      particlesPerL = particleNumberDensity(metal, plan.metalMolPerL * X * isolated, 1, bins) * 1000;
    }

    points.push({
      t,
      X,
      dMedian,
      sigmaG,
      particlesPerL,
      status: statusAt(plan, naclTarget, fSet),
      aggFraction,
      settledFraction: fSet,
      precursorRemaining: 1 - X,
      temperatureK: params.temperatureK,
      broadeningEv,
    });
  }

  return {
    experimentId: params.experimentId,
    metal: plan.metal,
    params,
    events: evts,
    totalVolumeL: plan.totalVolumeL,
    metalMolPerL: plan.metalMolPerL,
    dFinal: plan.dFinal,
    sigmaFinal: plan.sigmaFinal,
    ratios: plan.ratios,
    optics: plan.optics,
    warnings,
    points,
  };
}
