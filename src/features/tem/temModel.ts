import type { MetalId } from '../../data/metals';
import { TEM, type TemLevel } from '../../data/tem';
import { D111_NM, magnification, type TemSampleInput } from '../../engine/analysis';
import type { TimelinePoint } from '../../engine/synthesis';
import { formatNumber } from '../../lib/units';

/** A ruler on the grid (nm), so it stays on the same spot when the magnification changes. */
export interface Ruler {
  a: { x: number; y: number };
  b: { x: number; y: number };
  /** nm */
  length: number;
}

/** What the microscope needs from an aliquot's stored state. */
export function sampleInput(id: string, metal: MetalId, state: TimelinePoint): TemSampleInput {
  return {
    id,
    metal,
    dMedian: state.dMedian,
    sigmaG: state.sigmaG,
    status: state.status,
    aggFraction: state.aggFraction,
    settledFraction: state.settledFraction,
  };
}

/** Starting magnification: the highest for platinum (2–3 nm particles), the widest field otherwise. */
export const defaultLevel = (metal: MetalId): TemLevel => (metal === 'Pt' ? 2 : 0);

/** Magnification as shown on a TEM, e.g. "57 kx" (two significant figures). */
export function magnificationLabel(level: TemLevel): string {
  const k = magnification(level) / 1000;
  const digits = Math.max(0, 1 - Math.floor(Math.log10(k)));
  const rounded = Number(k.toPrecision(2));
  return `${formatNumber(rounded, digits)} kx`;
}

export const fovLabel = (level: TemLevel) => `${formatNumber(TEM.fieldOfView[level].value, 0)} nm`;

/** Teaching note shown with the d111 comparison. */
export const AG_AU_NOTE =
  `تباعد المستويات {111} في الفضة (${formatNumber(D111_NM.Ag, 3)} nm) والذهب (${formatNumber(D111_NM.Au, 3)} nm) شبه متطابق، ` +
  'لأن ثابتَي شبيكتيهما متقاربان جداً. لذلك لا يكفي هذا القياس وحده للتمييز بينهما، ويلزم تحليل عنصري مثل EDS.';
