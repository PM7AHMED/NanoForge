import { DAMPING_A } from '../../data/drude';
import { EXPERIMENTS, type Experiment, type ExperimentId } from '../../data/experiments';
import { WATER } from '../../data/medium';
import type { MetalId } from '../../data/metals';
import type { ReagentId } from '../../data/reagents';
import {
  AG_MODEL,
  AU_MODEL,
  ELECTRON_BALANCE,
  PT_MODEL,
  WARNINGS_AR,
  type WarningCode,
} from '../../data/synthesis';
import { SERIES_LIMITS } from '../../data/compare';
import { auTau, fractionAdded, reducedFraction } from './kinetics';
import { agFinalDiameter, auFinalDiameter, auSigmaFinal, ptFinalDiameter } from './sizeLaws';
import type { ReagentAmount, SimParams, SimulationResult, SimWarning } from './types';

/** The experiment's default settings as simulation parameters. */
export function defaultSimParams(experimentId: ExperimentId): SimParams {
  const exp = EXPERIMENTS[experimentId];
  const reagents: Partial<Record<ReagentId, ReagentAmount>> = {};
  for (const step of exp.steps) {
    reagents[step.reagentId] = {
      volume: step.volume.default,
      concentration: step.concentration.default,
      additionTime: step.additionTime?.default ?? 0,
    };
  }
  return {
    experimentId,
    reagents,
    temperatureK: exp.temperature.default,
    durationS: exp.duration.value,
  };
}

/** Dilution factor of the experiment's UV-Vis aliquot: (sample + diluent) / sample. */
export function dilutionFactorOf(experiment: Experiment): number {
  const { sampleVolume, diluentVolume } = experiment.dilution;
  return (sampleVolume.value + diluentVolume.value) / sampleVolume.value;
}

/** Everything the time loop needs, worked out once from the parameters. */
export interface Plan {
  metal: MetalId;
  totalVolumeL: number;
  metalMolPerL: number;
  tau: number;
  /** Share of the metal reducible by the reductant added by time t. */
  cap: (t: number) => number;
  dFinal: number;
  sigma0: number;
  sigmaFinal: number;
  /** Time constant of ripening (σg and broadening), s; Infinity when there is none. */
  tauRipen: number;
  broadening0: number;
  broadeningFinal: number;
  /** Status from the chemistry alone, before NaCl and settling. */
  baseStatus: 'normal' | 'incomplete' | 'aggregating' | 'precipitated';
  /** Share of the metal the chemistry itself drives into aggregates (0 or 1). */
  chemAggregationTarget: number;
  /** Au only: τ(T)/τ_ref for the transient purple stage. */
  transientTimeScale: number | null;
  ratios: SimulationResult['ratios'];
  optics: SimulationResult['optics'];
  warnings: SimWarning[];
}

function amount(params: SimParams, id: ReagentId): ReagentAmount {
  const a = params.reagents[id];
  if (!a) throw new Error(`${params.experimentId}: missing reagent ${id}`);
  if (!(a.volume >= 0 && a.concentration >= 0 && a.additionTime >= 0)) {
    throw new RangeError(`${id}: volume, concentration and addition time must be ≥ 0`);
  }
  return a;
}

const moles = (a: ReagentAmount) => a.volume * a.concentration;
const warn = (code: WarningCode, t = 0): SimWarning => ({ code, messageAr: WARNINGS_AR[code], t });

export function makePlan(params: SimParams): Plan {
  const exp = EXPERIMENTS[params.experimentId];
  if (!exp) throw new Error(`unknown experiment ${params.experimentId}`);
  if (!(params.temperatureK > 0)) throw new RangeError('temperature must be > 0 K');
  if (!(params.durationS >= 0)) throw new RangeError('duration must be ≥ 0');

  const totalVolumeL = exp.steps.reduce((sum, s) => sum + amount(params, s.reagentId).volume, 0);
  if (!(totalVolumeL > 0)) throw new RangeError('total volume must be > 0');
  const precursor = exp.steps.find((s) => s.role === 'precursor');
  if (!precursor) throw new Error(`${exp.id}: no precursor`);
  const molMetal = moles(amount(params, precursor.reagentId));
  if (!(molMetal > 0)) throw new RangeError('the precursor amount must be > 0');
  const metalMolPerL = molMetal / totalVolumeL;
  const water = WATER.refractiveIndex.value;
  const warnings: SimWarning[] = [];
  // Ag and Pt kinetics do not depend on temperature in the model (docs/model.md §8).
  if (exp.id !== 'au-turkevich' && Math.abs(params.temperatureK - exp.temperature.default) > 0.5) {
    warnings.push(warn('temperature-not-modelled'));
  }

  /** Electron ratio and the NaBH₄-limited cap on X. */
  const borohydride = (metal: MetalId) => {
    const r = amount(params, 'NaBH4');
    const electronRatio =
      (ELECTRON_BALANCE.perBorohydride.value * moles(r)) /
      (ELECTRON_BALANCE.perMetalIon[metal].value * molMetal);
    const ceiling = Math.min(1, electronRatio);
    if (electronRatio < 1) warnings.push(warn('nabh4-insufficient'));
    return {
      reagent: r,
      electronRatio,
      cap: (t: number) => fractionAdded(t, r.additionTime) * ceiling,
    };
  };

  switch (exp.id) {
    case 'ag-nabh4': {
      const b = borohydride('Ag');
      const msaToAg = moles(amount(params, 'MSA')) / molMetal;
      let baseStatus: Plan['baseStatus'] = b.electronRatio < 1 ? 'incomplete' : 'normal';
      let chemAggregationTarget = 0;
      if (msaToAg < AG_MODEL.aggregationBelowRatio.value) {
        baseStatus = 'aggregating';
        chemAggregationTarget = 1;
        warnings.push(warn('ag-low-msa'));
      }
      if (b.reagent.additionTime < AG_MODEL.minAdditionTime.value) {
        baseStatus = 'precipitated';
        chemAggregationTarget = 1;
        warnings.push(warn('ag-fast-addition'));
      }
      const dFinal = agFinalDiameter(msaToAg);
      const atLimit = dFinal <= AG_MODEL.dMin.value || dFinal >= AG_MODEL.dMax.value;
      if (atLimit && chemAggregationTarget === 0) warnings.push(warn('ag-size-at-limit'));
      return {
        metal: 'Ag',
        totalVolumeL,
        metalMolPerL,
        tau: AG_MODEL.tau.value,
        cap: b.cap,
        dFinal,
        sigma0: AG_MODEL.sigma0.value,
        sigmaFinal: AG_MODEL.sigmaFinal.value,
        tauRipen: AG_MODEL.tauRipen.value,
        broadening0: AG_MODEL.broadening0.value,
        broadeningFinal: AG_MODEL.broadeningFinal.value,
        baseStatus,
        chemAggregationTarget,
        transientTimeScale: null,
        ratios: {
          reducerToMetal: moles(b.reagent) / molMetal,
          stabilizerToMetal: msaToAg,
          electronRatio: b.electronRatio,
        },
        optics: { dampingA: AG_MODEL.dampingA.value, nLocal: AG_MODEL.nLocal.value },
        warnings,
      };
    }

    case 'au-turkevich': {
      const citrate = amount(params, 'citrate');
      const citrateToAu = moles(citrate) / molMetal;
      const size = auFinalDiameter(citrateToAu);
      if (size.clamped) warnings.push(warn('au-ratio-outside-frens'));
      if (params.temperatureK < AU_MODEL.slowBelow.value) warnings.push(warn('au-slow'));
      const tau = auTau(params.temperatureK);
      const sigmaFinal = auSigmaFinal(citrateToAu);
      // Slow kinetics (low temperature) can leave the reduction unfinished at the end of the session.
      const end = params.durationS;
      const incomplete =
        reducedFraction(end, tau, fractionAdded(end, citrate.additionTime)) < SERIES_LIMITS.completion.value;
      if (incomplete) warnings.push(warn('au-incomplete'));
      return {
        metal: 'Au',
        totalVolumeL,
        metalMolPerL,
        tau,
        // Frens: full reduction even at low ratios, so only the addition limits X.
        cap: (t: number) => fractionAdded(t, citrate.additionTime),
        dFinal: size.diameter,
        sigma0: sigmaFinal,
        sigmaFinal,
        tauRipen: Infinity,
        broadening0: 0,
        broadeningFinal: 0,
        baseStatus: incomplete ? 'incomplete' : 'normal',
        chemAggregationTarget: 0,
        transientTimeScale: tau / AU_MODEL.tauRef.value,
        ratios: { reducerToMetal: citrateToAu, stabilizerToMetal: citrateToAu },
        optics: { dampingA: DAMPING_A.default, nLocal: water },
        warnings,
      };
    }

    case 'pt-nabh4': {
      const b = borohydride('Pt');
      const nabh4ToPt = moles(b.reagent) / molMetal;
      const citrateToPt = moles(amount(params, 'citrate')) / molMetal;
      let baseStatus: Plan['baseStatus'] = b.electronRatio < 1 ? 'incomplete' : 'normal';
      let chemAggregationTarget = 0;
      if (citrateToPt < PT_MODEL.aggregationBelowRatio.value) {
        baseStatus = 'aggregating';
        chemAggregationTarget = 1;
        warnings.push(warn('pt-low-citrate'));
      }
      const dFinal = ptFinalDiameter(nabh4ToPt);
      if (dFinal >= PT_MODEL.dMax.value && chemAggregationTarget === 0) warnings.push(warn('pt-size-at-limit'));
      return {
        metal: 'Pt',
        totalVolumeL,
        metalMolPerL,
        tau: PT_MODEL.tau.value,
        cap: b.cap,
        dFinal,
        sigma0: PT_MODEL.sigmaFinal.value,
        sigmaFinal: PT_MODEL.sigmaFinal.value,
        tauRipen: Infinity,
        broadening0: 0,
        broadeningFinal: 0,
        baseStatus,
        chemAggregationTarget,
        transientTimeScale: null,
        ratios: { reducerToMetal: nabh4ToPt, stabilizerToMetal: citrateToPt, electronRatio: b.electronRatio },
        optics: { dampingA: DAMPING_A.default, nLocal: water },
        warnings,
      };
    }
  }
}
