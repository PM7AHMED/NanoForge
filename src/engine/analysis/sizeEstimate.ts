import { HAISS } from '../../data/uvvis';
import type { MetalId } from '../../data/metals';
import { broadenInEnergy } from '../mie/broadening';
import { WAVELENGTHS_NM } from '../mie/grid';
import { localMaxima, refinePeak } from '../mie/peaks';
import { spectrum } from '../mie/spectrum';

/** A diameter estimate with the range of diameters its equation is valid for. */
export interface SizeEstimate {
  /** nm; null when the input lies outside what the equation or table can give. */
  d: number | null;
  validMin: number;
  validMax: number;
  /** d is outside [validMin, validMax] (or could not be computed). */
  outside: boolean;
  /**
   * Mie table only: the diameters on the estimate's branch whose λmax lies
   * within the tolerance of the reading, nm.
   */
  compatible?: [number, number] | null;
  /**
   * Mie table only: diameters on the other branch (d < d*, where surface
   * damping red-shifts the smallest particles) that match the reading too, nm.
   */
  alternative?: [number, number] | null;
  /**
   * Mie table only: the reading is within the tolerance of the bluest peak of
   * the table, where the peak barely moves with size; d is then d* itself and
   * only `compatible` carries information.
   */
  nearMinimum?: boolean;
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
  // x ≤ 1 (λ_spr within L₁ of λ₀) would give d ≤ 0: outside the formula.
  const d = x > 1 ? Math.log(x) / l2.value : null;
  return estimate(d, validity.min, validity.max);
}

/** λmax of the dipole plasmon of monodisperse spheres against diameter (Mie). */
export interface PeakTable {
  diameters: number[];
  /** nm; NaN where the spectrum has no dipole peak. */
  lambdaMax: number[];
}

/** The optical settings of the sample that the table must share. */
export interface TableOptics {
  /** Surface-damping constant A of the size correction. */
  dampingA: number;
  /** Refractive index around the particles (medium plus shell). */
  nLocal: number;
  /** Inhomogeneous broadening of the band, Gaussian FWHM in eV (0 = none). */
  broadeningEv: number;
}

/**
 * Wavelength of the dipole plasmon: the longest-wavelength local maximum
 * at or above `searchMin`, refined by a parabola. Large particles also show
 * a quadrupole peak at shorter wavelengths, which can be the highest one
 * (silver above ≈ 100 nm), so the highest maximum is not used here.
 */
export function dipolePeak(wl: ArrayLike<number>, y: ArrayLike<number>, searchMin: number): number {
  const maxima = localMaxima(wl, y, searchMin);
  const last = maxima[maxima.length - 1];
  return last === undefined ? Number.NaN : refinePeak(wl, y, last).wl;
}

/**
 * Builds the λmax(d) table for monodisperse particles of `metal` with the
 * sample's own optics (damping A, local index, energy-space broadening),
 * searching for the dipole peak from `searchMin`.
 */
export function buildPeakTable(metal: MetalId, optics: TableOptics, diameters: number[], searchMin: number): PeakTable {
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
    const y = optics.broadeningEv > 0 ? broadenInEnergy(WAVELENGTHS_NM, s.absorbance, optics.broadeningEv) : s.absorbance;
    return dipolePeak(WAVELENGTHS_NM, y, searchMin);
  });
  return { diameters, lambdaMax };
}

/** d where a monotonic branch (ds ascending) reaches λ = target, by linear interpolation; null if it never does. */
function branchAt(ds: number[], ls: number[], target: number): number | null {
  for (let i = 0; i < ds.length - 1; i++) {
    const a = ls[i] as number;
    const b = ls[i + 1] as number;
    if ((target - a) * (target - b) <= 0 && a !== b) {
      return (ds[i] as number) + ((target - a) / (b - a)) * ((ds[i + 1] as number) - (ds[i] as number));
    }
  }
  return ds.length === 1 && ls[0] === target ? (ds[0] as number) : null;
}

/** The diameters of a monotonic branch whose λ lies in [lo, hi]; null when none does. */
function branchInterval(ds: number[], ls: number[], lo: number, hi: number): [number, number] | null {
  const pts: number[] = [];
  ds.forEach((d, i) => {
    const l = ls[i] as number;
    if (l >= lo && l <= hi) pts.push(d);
  });
  for (const target of [lo, hi]) {
    const d = branchAt(ds, ls, target);
    if (d !== null) pts.push(d);
  }
  return pts.length > 0 ? [Math.min(...pts), Math.max(...pts)] : null;
}

/**
 * Inverts the table. λmax(d) is not monotonic: strong surface damping
 * red-shifts the smallest particles, so λmax falls to a minimum at d* and
 * then rises (the usual size red-shift). The two branches are handled apart:
 *  - a reading within `tolerance` of the minimum cannot tell sizes around d*
 *    apart, so d = d* and `compatible` spans both branches (`nearMinimum`);
 *  - otherwise d is read on the rising branch, `compatible` is the interval
 *    of that branch within ±tolerance, and `alternative` the matching
 *    interval of the falling branch (very small particles), if any.
 * The table is used up to its first gap (NaN).
 */
export function diameterFromPeak(table: PeakTable, lambda: number, tolerance = 1): SizeEstimate {
  const { diameters, lambdaMax } = table;
  let n = 0;
  while (n < lambdaMax.length && Number.isFinite(lambdaMax[n])) n++;
  const ds = diameters.slice(0, n);
  const ls = lambdaMax.slice(0, n);
  const lo = ds[0] ?? diameters[0] ?? 0;
  const hi = ds[n - 1] ?? lo;
  const none: SizeEstimate = { ...estimate(null, lo, hi), compatible: null, alternative: null, nearMinimum: false };
  if (n < 2 || !Number.isFinite(lambda)) return none;

  let iMin = 0;
  for (let i = 1; i < n; i++) if ((ls[i] as number) < (ls[iMin] as number)) iMin = i;
  // The rising branch ends where λ stops increasing.
  let iEnd = iMin;
  while (iEnd < n - 1 && (ls[iEnd + 1] as number) >= (ls[iEnd] as number)) iEnd++;
  const falling = { ds: ds.slice(0, iMin + 1), ls: ls.slice(0, iMin + 1) };
  const rising = { ds: ds.slice(iMin, iEnd + 1), ls: ls.slice(iMin, iEnd + 1) };
  const lMin = ls[iMin] as number;
  const lo2 = lambda - tolerance;
  const hi2 = lambda + tolerance;

  if (lambda < lMin - tolerance || lambda > (ls[iEnd] as number) + tolerance) return none;

  if (lambda <= lMin + tolerance) {
    // Vertex of the parabola through the three table points around the minimum.
    let dStar = ds[iMin] as number;
    if (iMin > 0 && iMin < n - 1) {
      const y0 = ls[iMin - 1] as number;
      const y1 = lMin;
      const y2 = ls[iMin + 1] as number;
      const den = y0 - 2 * y1 + y2;
      if (den > 0) dStar += (0.5 * (y0 - y2) * ((ds[iMin + 1] as number) - (ds[iMin] as number))) / den;
    }
    const a = branchInterval(falling.ds, falling.ls, lo2, hi2);
    const b = branchInterval(rising.ds, rising.ls, lo2, hi2);
    const span = [a, b].filter((x): x is [number, number] => x !== null);
    const compatible: [number, number] | null =
      span.length > 0 ? [Math.min(...span.map((x) => x[0])), Math.max(...span.map((x) => x[1]))] : null;
    return { ...estimate(dStar, lo, hi), compatible, alternative: null, nearMinimum: true };
  }

  const d = branchAt(rising.ds, rising.ls, lambda);
  return {
    ...estimate(d, lo, hi),
    compatible: branchInterval(rising.ds, rising.ls, lo2, hi2),
    alternative: branchInterval(falling.ds, falling.ls, lo2, hi2),
    nearMinimum: false,
  };
}
