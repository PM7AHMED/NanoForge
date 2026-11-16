import { AU_MODEL } from '../../data/synthesis';
import { auFinalDiameter, frensRatio } from '../synthesis/sizeLaws';

/** One published point of Frens (1973): citrate/Au molar ratio and diameter, nm. */
export interface FrensMarker {
  ratio: number;
  diameter: number;
}

/** Frens' table as citrate/Au ratios (ascending), for the gold series chart. */
export function frensPoints(): FrensMarker[] {
  return AU_MODEL.frens.points
    .map((p) => ({ ratio: frensRatio(p.citrateVolume.value), diameter: p.diameter.value }))
    .sort((a, b) => a.ratio - b.ratio);
}

/**
 * The model's Au size law d_final(citrate/Au), sampled at `n` ratios evenly
 * spaced in log ratio from `from` to `to`. The runs of a series sit on it
 * (their reduction is complete at the end), so it is drawn as the curve.
 */
export function auSizeCurve(from: number, to: number, n = 120): { x: number[]; y: number[] } {
  if (!(from > 0 && to > from)) throw new RangeError('need 0 < from < to');
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = from * (to / from) ** (i / (n - 1));
    x.push(r);
    y.push(auFinalDiameter(r).diameter);
  }
  return { x, y };
}
