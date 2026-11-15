import { HAISS } from '../../data/uvvis';
import type { MetalId } from '../../data/metals';
import { findLambdaMax } from '../mie/peaks';
import { spectrum } from '../mie/spectrum';

/** A diameter estimate with the range of diameters its equation is valid for. */
export interface SizeEstimate {
  /** nm; null when the input lies outside what the equation or table can give. */
  d: number | null;
  validMin: number;
  validMax: number;
  /** d is outside [validMin, validMax] (or could not be computed). */
  outside: boolean;
  /** Mie table only: every diameter whose λmax is within the tolerance of the reading, nm. */
  compatible?: [number, number] | null;
}

const estimate = (d: number | null, validMin: number, validMax: number): SizeEstimate => ({
  d,
  validMin,
  validMax,
  outside: d === null || !Number.isFinite(d) || d < validMin || d > validMax,
});

/** Haiss et al. 2007, from the absorbance ratio: d = exp(B₁·A_spr/A₄₅₀ − B₂), nm. */
export function haissFromRatio(aSpr: number, a450: number): SizeEstimate {
  const { b1, b2, validity } = HAISS.ratio;
  const d = a450 > 0 && aSpr > 0 ? Math.exp(b1.value * (aSpr / a450) - b2.value) : null;
  return estimate(d, validity.min, validity.max);
}

/** Haiss et al. 2007, from the peak position: d = ln((λ_spr − λ₀)/L₁)/L₂, nm. */
export function haissFromPeak(lambdaSpr: number): SizeEstimate {
  const { lambda0, l1, l2, validity } = HAISS.peak;
  const x = (lambdaSpr - lambda0.value) / l1.value;
  const d = x > 0 ? Math.log(x) / l2.value : null;
  return estimate(d, validity.min, validity.max);
}

/** λmax of monodisperse spheres against diameter, from Mie theory. */
export interface PeakTable {
  diameters: number[];
  /** nm; NaN where the spectrum has no peak. */
  lambdaMax: number[];
}

/**
 * Builds the λmax(d) table for monodisperse particles of `metal` with the
 * given optics (surface damping A, local index), searching from `searchMin`.
 */
export function buildPeakTable(
  metal: MetalId,
  optics: { dampingA: number; nLocal: number },
  diameters: number[],
  searchMin: number,
): PeakTable {
  const lambdaMax = diameters.map((d) => {
    const s = spectrum({
      metal,
      dMedian: d,
      sigmaG: 1,
      metalMolPerL: 1e-4,
      pathCm: 1,
      dilutionFactor: 1,
      dampingA: optics.dampingA,
      nLocal: optics.nLocal,
    });
    return findLambdaMax(s.wl, s.absorbance, searchMin, 900)?.wl ?? Number.NaN;
  });
  return { diameters, lambdaMax };
}

/**
 * Inverts the table. λmax(d) is not monotonic: strong surface damping
 * red-shifts the smallest particles, so λmax has a minimum at some d*. The
 * estimate uses the branch d ≥ d* (the usual size red-shift); a reading at or
 * just below the minimum (within `tolerance`) gives d*. `compatible` is the
 * span of all table diameters whose λmax is within `tolerance` of the reading,
 * which shows how little the peak position says about the size there.
 */
export function diameterFromPeak(table: PeakTable, lambda: number, tolerance = 1): SizeEstimate {
  const { diameters: d, lambdaMax: l } = table;
  const lo = d[0] ?? 0;
  const hi = d[d.length - 1] ?? 0;
  let iMin = -1;
  for (let i = 0; i < l.length; i++) {
    if (Number.isFinite(l[i]) && (iMin < 0 || (l[i] as number) < (l[iMin] as number))) iMin = i;
  }
  const near = d.filter((_, i) => Math.abs((l[i] as number) - lambda) <= tolerance);
  const compatible: [number, number] | null = near.length > 0 ? [Math.min(...near), Math.max(...near)] : null;
  if (iMin < 0) return { ...estimate(null, lo, hi), compatible };

  let found: number | null = null;
  for (let i = iMin; i < d.length - 1; i++) {
    const a = l[i] as number;
    const b = l[i + 1] as number;
    if (!Number.isFinite(a) || !Number.isFinite(b)) break;
    if (b < a) break; // end of the rising branch
    if ((lambda - a) * (lambda - b) <= 0 && a !== b) {
      const t = (lambda - a) / (b - a);
      found = (d[i] as number) + t * ((d[i + 1] as number) - (d[i] as number));
      break;
    }
  }
  if (found === null && lambda < (l[iMin] as number) && (l[iMin] as number) - lambda <= tolerance) found = d[iMin] as number;
  return { ...estimate(found, lo, hi), compatible };
}
