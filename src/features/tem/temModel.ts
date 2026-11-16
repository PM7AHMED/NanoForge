import type { MetalId } from '../../data/metals';
import { TEM, type TemLevel } from '../../data/tem';
import { chooseLevel, D111_NM, magnification, type TemSampleInput, type TemSpecimen } from '../../engine/analysis';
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

/** Level shown before a specimen exists (500 nm field). */
const FALLBACK_LEVEL: TemLevel = 1;

/**
 * Starting magnification of a specimen: the highest whose field holds enough
 * particles for a size distribution (chooseLevel).
 */
export const defaultLevel = (specimen: TemSpecimen | null): TemLevel => (specimen ? chooseLevel(specimen).level : FALLBACK_LEVEL);

/** Magnification as shown on a TEM, e.g. "57 kx" (two significant figures). */
export function magnificationLabel(level: TemLevel): string {
  const k = magnification(level) / 1000;
  const digits = Math.max(0, 1 - Math.floor(Math.log10(k)));
  const rounded = Number(k.toPrecision(2));
  return `${formatNumber(rounded, digits)} kx`;
}

/** Field of view, "500 nm" or "2 µm" from 1000 nm up. */
export function fovLabel(level: TemLevel): string {
  const nm = TEM.fieldOfView[level].value;
  return nm >= 1000 ? `${formatNumber(nm / 1000, 0)} µm` : `${formatNumber(nm, 0)} nm`;
}

/** Teaching note shown with the d111 comparison. */
export const AG_AU_NOTE =
  `تباعد المستويات {111} في الفضة (${formatNumber(D111_NM.Ag, 3)} nm) والذهب (${formatNumber(D111_NM.Au, 3)} nm) شبه متطابق، ` +
  'لأن ثابتَي شبيكتيهما متقاربان جداً. لذلك لا يكفي هذا القياس وحده للتمييز بينهما، ويلزم تحليل عنصري مثل EDS.';
