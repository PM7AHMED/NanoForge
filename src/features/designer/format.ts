import { REAGENTS, type ReagentId } from '../../data/reagents';
import type { Param } from '../../data/types';
import { decimalsForStep, formatNumber, toDisplay, toDisplayDelta } from '../../lib/units';

/** Decimals that show every value a parameter's control can take. */
export function paramDecimals(param: Param): number {
  return Math.max(
    decimalsForStep(toDisplayDelta(param.step, param.displayUnit)),
    decimalsForStep(Math.abs(toDisplay(param.min, param.displayUnit))),
  );
}

/** A parameter value in its display unit, e.g. "1.2 mM". */
export function fmtParam(value: number, param: Param): string {
  return `${formatNumber(toDisplay(value, param.displayUnit), paramDecimals(param))} ${param.displayUnit}`;
}

export const fmtMl = (litres: number) => `${formatNumber(toDisplay(litres, 'mL'), 2)} mL`;
export const fmtMin = (seconds: number) => `${formatNumber(toDisplay(seconds, 'min'), 2)} min`;
/** Amount of substance: µmol, or mmol from 1000 µmol. */
export function fmtUmol(mol: number): string {
  const umol = toDisplay(mol, 'µmol');
  return Number(umol.toFixed(2)) >= 1000 ? `${formatNumber(umol / 1000, 2)} mmol` : `${formatNumber(umol, 2)} µmol`;
}
export const fmtMm = (molPerL: number) => `${formatNumber(toDisplay(molPerL, 'mM'), 3)} mM`;
/** Mass to weigh: two decimals, in mg, or in g from 1000 mg. */
export function fmtMg(mg: number): string {
  return Number(mg.toFixed(2)) >= 1000 ? `${formatNumber(mg / 1000, 2, 2)} g` : `${formatNumber(mg, 2, 2)} mg`;
}
export const fmtRatio = (r: number) => formatNumber(r, 2);
export const fmtNm = (nm: number) => `${formatNumber(nm, 1)} nm`;
export const fmtPercent = (fraction: number) => `${formatNumber(fraction * 100, 1)}%`;

/** Today's date as YYYY-MM-DD with Western digits. */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** How a reagent is named in running text. Full formulas (hydrates) appear only in the quantities table. */
const SHORT_NAME: Partial<Record<ReagentId, string>> = {
  HAuCl4: 'HAuCl₄',
  H2PtCl6: 'H₂PtCl₆',
  MSA: 'MSA',
  citrate: 'السترات',
};
export const reagentShort = (id: ReagentId) => SHORT_NAME[id] ?? REAGENTS[id].formula;
