/**
 * Reading a UV-Vis spectrum the way the Orbaek et al. (2015) handout does:
 *
 *  1. Locate the peak (highest local maximum, refined by a parabola).
 *  2. Draw a linear baseline from the local minimum on the blue side of the
 *     peak to the absorbance at the end of the scanned range.
 *  3. Take half the peak height above that baseline.
 *  4. Find where the curve, measured above the baseline, crosses that half
 *     height on each side (linear interpolation); the width is the distance.
 *
 * When the blue side never comes down to half height (gold: interband
 * absorption keeps rising toward the UV) the full width is estimated as
 * twice the red-side half width, 2 × HWHM. When there is no peak at all
 * (platinum) the result says so; no width is invented.
 */

export interface SpectrumPoint {
  /** nm */
  wl: number;
  /** Absorbance */
  a: number;
}

export type FwhmMethod = 'full' | 'red-hwhm';

export interface Baseline {
  /**
   * 'two-point': from the blue-side minimum to the end of the range.
   * 'flat': no minimum on the blue side (the curve only falls toward the UV
   * end of the range), so the baseline is the end-of-range absorbance.
   */
  kind: 'two-point' | 'flat';
  from: SpectrumPoint;
  to: SpectrumPoint;
}

export interface PeakWidthSteps {
  fwhm: number;
  method: FwhmMethod;
  /** Step 1. */
  peak: SpectrumPoint;
  /** Step 2. */
  baseline: Baseline;
  /** Step 3: the point half way between the baseline and the peak, at λmax. */
  baselineAtPeak: number;
  halfPoint: SpectrumPoint;
  /** Step 4: crossings on the curve; `blue` is null when it is not reached. */
  blue: SpectrumPoint | null;
  red: SpectrumPoint;
}

export interface AnalysisOptions {
  /** Scanned range, nm. The baseline ends at `rangeMax`. */
  rangeMin: number;
  rangeMax: number;
  /** The peak is searched from here to `rangeMax`, nm (above precursor bands). */
  peakSearchMin: number;
  /** Least height above the baseline for a maximum to count as a peak (absorbance). Default 0. */
  minProminence?: number;
}

export type SpectrumAnalysis =
  | { kind: 'peak'; lambdaMax: number; aMax: number; width: PeakWidthSteps }
  | { kind: 'no-peak' };

function rangeIndices(wl: ArrayLike<number>, lo: number, hi: number): [number, number] {
  let i0 = 0;
  while (i0 < wl.length && (wl[i0] as number) < lo - 1e-9) i0++;
  let i1 = wl.length - 1;
  while (i1 >= 0 && (wl[i1] as number) > hi + 1e-9) i1--;
  return [i0, i1];
}

/**
 * Step 1: the highest strict local maximum with wl in [minNm, maxNm], refined
 * by a parabola through it and its two neighbours. Null when there is none.
 */
export function locatePeak(
  wl: ArrayLike<number>,
  y: ArrayLike<number>,
  minNm: number,
  maxNm: number,
): (SpectrumPoint & { index: number }) | null {
  const [i0, i1] = rangeIndices(wl, minNm, maxNm);
  let best = -1;
  for (let i = Math.max(1, i0); i <= Math.min(i1, y.length - 2); i++) {
    const v = y[i] as number;
    if (v > (y[i - 1] as number) && v >= (y[i + 1] as number) && (best < 0 || v > (y[best] as number))) best = i;
  }
  if (best < 0) return null;
  const y0 = y[best - 1] as number;
  const y1 = y[best] as number;
  const y2 = y[best + 1] as number;
  const den = y0 - 2 * y1 + y2;
  const shift = den !== 0 ? (0.5 * (y0 - y2)) / den : 0;
  const step = (wl[best + 1] as number) - (wl[best] as number);
  return { wl: (wl[best] as number) + shift * step, a: y1 - 0.25 * (y0 - y2) * shift, index: best };
}

/** Linear interpolation of the wavelength where f crosses `level` between i and j. */
function crossAt(wl: ArrayLike<number>, f: (i: number) => number, i: number, j: number, level: number): number {
  const fi = f(i);
  const fj = f(j);
  const t = fj === fi ? 0 : (level - fi) / (fj - fi);
  return (wl[i] as number) + t * ((wl[j] as number) - (wl[i] as number));
}

/** Linear interpolation of y at wavelength x (x within the data). */
export function valueAt(wl: ArrayLike<number>, y: ArrayLike<number>, x: number): number {
  const n = wl.length;
  if (x <= (wl[0] as number)) return y[0] as number;
  if (x >= (wl[n - 1] as number)) return y[n - 1] as number;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((wl[mid] as number) <= x) lo = mid;
    else hi = mid;
  }
  const t = (x - (wl[lo] as number)) / ((wl[hi] as number) - (wl[lo] as number));
  return (y[lo] as number) + t * ((y[hi] as number) - (y[lo] as number));
}

/**
 * Steps 2–4 for the peak at `peakIndex`, refined to `peak`. Null when the peak
 * does not stand above the baseline by more than `minProminence`.
 */
export function paperFwhm(
  wl: ArrayLike<number>,
  y: ArrayLike<number>,
  peak: SpectrumPoint & { index: number },
  rangeMin: number,
  rangeMax: number,
  minProminence = 0,
): PeakWidthSteps | null {
  if (wl.length !== y.length) throw new RangeError('wl and y must have the same length');
  const [i0, iEnd] = rangeIndices(wl, rangeMin, rangeMax);
  const ip = peak.index;
  if (!(ip > i0 && ip < iEnd)) throw new RangeError('peak outside the range');

  // Step 2: the lowest point between the start of the range and the peak. It is a
  // minimum only if the curve rises again on its blue side (it is not the range start).
  let im = i0;
  for (let i = i0; i < ip; i++) if ((y[i] as number) < (y[im] as number)) im = i;
  const end: SpectrumPoint = { wl: wl[iEnd] as number, a: y[iEnd] as number };
  const baseline: Baseline =
    im > i0
      ? { kind: 'two-point', from: { wl: wl[im] as number, a: y[im] as number }, to: end }
      : { kind: 'flat', from: { wl: wl[i0] as number, a: end.a }, to: end };
  const slope = (baseline.to.a - baseline.from.a) / (baseline.to.wl - baseline.from.wl);
  const base = (x: number) => baseline.from.a + slope * (x - baseline.from.wl);

  // Step 3.
  const baselineAtPeak = base(peak.wl);
  const height = peak.a - baselineAtPeak;
  if (!(height > minProminence) || !(height > 0)) return null;
  const half = height / 2;

  // Step 4: crossings of the curve above the baseline.
  const above = (i: number) => (y[i] as number) - base(wl[i] as number);
  let blueWl: number | null = null;
  for (let i = ip; i > i0; i--) {
    if (above(i - 1) <= half) {
      blueWl = crossAt(wl, above, i - 1, i, half);
      break;
    }
  }
  let redWl: number | null = null;
  for (let i = ip; i < iEnd; i++) {
    if (above(i + 1) <= half) {
      redWl = crossAt(wl, above, i, i + 1, half);
      break;
    }
  }
  if (redWl === null) return null;

  const onCurve = (x: number): SpectrumPoint => ({ wl: x, a: base(x) + half });
  const common = {
    peak: { wl: peak.wl, a: peak.a },
    baseline,
    baselineAtPeak,
    halfPoint: { wl: peak.wl, a: baselineAtPeak + half },
    red: onCurve(redWl),
  };
  if (blueWl !== null) return { ...common, fwhm: redWl - blueWl, method: 'full', blue: onCurve(blueWl) };
  return { ...common, fwhm: 2 * (redWl - peak.wl), method: 'red-hwhm', blue: null };
}

/** λmax and FWHM of a spectrum (paper method), or 'no-peak'. */
export function analyzeSpectrum(wl: ArrayLike<number>, y: ArrayLike<number>, opts: AnalysisOptions): SpectrumAnalysis {
  const peak = locatePeak(wl, y, opts.peakSearchMin, opts.rangeMax);
  if (!peak) return { kind: 'no-peak' };
  const width = paperFwhm(wl, y, peak, opts.rangeMin, opts.rangeMax, opts.minProminence ?? 0);
  if (!width) return { kind: 'no-peak' };
  return { kind: 'peak', lambdaMax: peak.wl, aMax: peak.a, width };
}

/** Highest absorbance within [lo, hi], nm. */
export function maxAbsorbance(wl: ArrayLike<number>, y: ArrayLike<number>, lo: number, hi: number): number {
  const [i0, i1] = rangeIndices(wl, lo, hi);
  let m = -Infinity;
  for (let i = i0; i <= i1; i++) m = Math.max(m, y[i] as number);
  return m;
}
