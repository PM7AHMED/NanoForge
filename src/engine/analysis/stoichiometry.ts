import { EXPERIMENTS, type ReagentRole } from '../../data/experiments';
import { METALS, type MetalId } from '../../data/metals';
import { REAGENTS, type ReagentId } from '../../data/reagents';
import { ELECTRON_BALANCE } from '../../data/synthesis';
import type { SimParams } from '../synthesis/types';

/**
 * Quantities of an experiment design: what to weigh, how many moles go in,
 * molar ratios, electron balance and the theoretical yield.
 * Inputs and outputs are in internal units (mol/L, L, mol) except where the
 * name says mg.
 */

/** Mass of a reagent to weigh for a stock solution, mg: m = C × V_stock × M. */
export function stockMassMg(concentration: number, stockVolumeL: number, molarMass: number): number {
  if (!(concentration >= 0 && stockVolumeL >= 0 && molarMass > 0)) {
    throw new RangeError('concentration and volume must be ≥ 0 and the molar mass > 0');
  }
  return concentration * stockVolumeL * molarMass * 1e3;
}

export interface StockSolution {
  reagentId: ReagentId;
  role: ReagentRole;
  /** Concentration of the stock, mol/L. */
  concentration: number;
  /** Volume of stock prepared, L. */
  stockVolume: number;
  /** Molar mass of the form weighed, g/mol. */
  molarMass: number;
  /** Mass to weigh, mg. */
  massMg: number;
  /** Volume of this stock the synthesis uses, L. */
  volumeUsed: number;
  /** True when the synthesis needs more of this solution than is prepared. */
  insufficient: boolean;
}

export interface ReagentMoles {
  reagentId: ReagentId;
  role: ReagentRole;
  /** Amount of the reagent added to the flask, mol. */
  moles: number;
}

export interface ElectronBalance {
  /** Electrons NaBH₄ can supply, mol e⁻ (8 per BH₄⁻). */
  supplied: number;
  /** Electrons needed to reduce every metal ion, mol e⁻. */
  needed: number;
  /** supplied ÷ needed; ≥ 1 means enough reductant. */
  ratio: number;
}

export interface Stoichiometry {
  metal: MetalId;
  stocks: StockSolution[];
  moles: ReagentMoles[];
  /** Metal ions added, mol. */
  metalMoles: number;
  /** Reductant ÷ metal, mol/mol. */
  reducerToMetal: number;
  /** Capping agent ÷ metal, mol/mol. */
  stabilizerToMetal: number;
  /** Present when the reductant is NaBH₄. */
  electrons: ElectronBalance | null;
  /** Liquid volume once every solution is in, L. */
  finalVolume: number;
  /** Metal concentration in the final volume, mol/L. */
  finalMetalConcentration: number;
  /** Mass of metal if every ion is reduced, mg. */
  theoreticalMetalMassMg: number;
}

const isReducer = (role: ReagentRole) => role === 'reducer' || role === 'reducer-stabilizer';
const isStabilizer = (role: ReagentRole) => role === 'stabilizer' || role === 'reducer-stabilizer';

/** Every quantity of the design. `stockVolumeL` is the volume of each stock solution, L. */
export function computeStoichiometry(params: SimParams, stockVolumeL: number): Stoichiometry {
  const exp = EXPERIMENTS[params.experimentId];
  if (!exp) throw new Error(`unknown experiment ${params.experimentId}`);
  if (!(stockVolumeL > 0)) throw new RangeError('stock volume must be > 0');

  const steps = exp.steps.map((step) => {
    const a = params.reagents[step.reagentId];
    if (!a) throw new Error(`${exp.id}: missing reagent ${step.reagentId}`);
    if (!(a.volume >= 0 && a.concentration >= 0)) {
      throw new RangeError(`${step.reagentId}: volume and concentration must be ≥ 0`);
    }
    return { step, amount: a, moles: a.volume * a.concentration };
  });

  const stocks: StockSolution[] = steps.map(({ step, amount }) => {
    const molarMass = REAGENTS[step.reagentId].molarMass.value;
    return {
      reagentId: step.reagentId,
      role: step.role,
      concentration: amount.concentration,
      stockVolume: stockVolumeL,
      molarMass,
      massMg: stockMassMg(amount.concentration, stockVolumeL, molarMass),
      volumeUsed: amount.volume,
      insufficient: amount.volume > stockVolumeL * (1 + 1e-9),
    };
  });

  const precursor = steps.find((s) => s.step.role === 'precursor');
  const reducer = steps.find((s) => isReducer(s.step.role));
  const stabilizer = steps.find((s) => isStabilizer(s.step.role));
  if (!precursor || !reducer || !stabilizer) throw new Error(`${exp.id}: incomplete reagent roles`);
  const metalMoles = precursor.moles;
  if (!(metalMoles > 0)) throw new RangeError('the precursor amount must be > 0');

  let electrons: ElectronBalance | null = null;
  if (reducer.step.reagentId === 'NaBH4') {
    const supplied = ELECTRON_BALANCE.perBorohydride.value * reducer.moles;
    const needed = ELECTRON_BALANCE.perMetalIon[exp.metal].value * metalMoles;
    electrons = { supplied, needed, ratio: supplied / needed };
  }

  const finalVolume = steps.reduce((sum, s) => sum + s.amount.volume, 0);
  return {
    metal: exp.metal,
    stocks,
    moles: steps.map((s) => ({ reagentId: s.step.reagentId, role: s.step.role, moles: s.moles })),
    metalMoles,
    reducerToMetal: reducer.moles / metalMoles,
    stabilizerToMetal: stabilizer.moles / metalMoles,
    electrons,
    finalVolume,
    finalMetalConcentration: metalMoles / finalVolume,
    theoreticalMetalMassMg: metalMoles * METALS[exp.metal].molarMass.value * 1e3,
  };
}
