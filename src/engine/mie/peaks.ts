export interface Peak {
  /** Peak wavelength, nm (refined by a parabola through the top three points). */
  wl: number;
  value: number;
  index: number;
}

/** Indices of strict interior local maxima of y with wl inside [minNm, maxNm]. */
export function localMaxima(
  wl: ArrayLike<number>,
  y: ArrayLike<number>,
  minNm = -Infinity,
  maxNm = Infinity,
): number[] {
  const out: number[] = [];
  for (let i = 1; i < y.length - 1; i++) {
    const w = wl[i] as number;
    if (w < minNm || w > maxNm) continue;
    const v = y[i] as number;
    if (v > (y[i - 1] as number) && v >= (y[i + 1] as number)) out.push(i);
  }
  return out;
}

/**
 * Wavelength of the highest local maximum within [minNm, maxNm], or null
 * when the curve has no maximum there (e.g. Pt, which only rises toward the UV).
 */
export function findLambdaMax(
  wl: ArrayLike<number>,
  y: ArrayLike<number>,
  minNm = 300,
  maxNm = 900,
): Peak | null {
  let best = -1;
  for (const i of localMaxima(wl, y, minNm, maxNm)) {
    if (best < 0 || (y[i] as number) > (y[best] as number)) best = i;
  }
  if (best < 0) return null;
  return refinePeak(wl, y, best);
}

/** The peak at interior index i, its wavelength refined by a parabola through i − 1, i, i + 1. */
export function refinePeak(wl: ArrayLike<number>, y: ArrayLike<number>, i: number): Peak {
  const y0 = y[i - 1] as number;
  const y1 = y[i] as number;
  const y2 = y[i + 1] as number;
  const step = (wl[i + 1] as number) - (wl[i] as number);
  const den = y0 - 2 * y1 + y2;
  const shift = den !== 0 ? (0.5 * (y0 - y2)) / den : 0;
  return { wl: (wl[i] as number) + shift * step, value: y1, index: i };
}

/**
 * Full width at half maximum of the peak at `peakIndex`, nm: the distance
 * between the two half-height crossings on either side, each found by
 * linear interpolation between grid points. Null when the curve does not
 * fall to half height on both sides within the grid.
 */
export function peakFwhm(wl: ArrayLike<number>, y: ArrayLike<number>, peakIndex: number): number | null {
  const half = (y[peakIndex] as number) / 2;
  const crossing = (i: number, j: number): number => {
    const yi = y[i] as number;
    const yj = y[j] as number;
    const f = (half - yi) / (yj - yi);
    return (wl[i] as number) + f * ((wl[j] as number) - (wl[i] as number));
  };
  let left: number | null = null;
  for (let i = peakIndex; i > 0; i--) {
    if ((y[i - 1] as number) <= half) {
      left = crossing(i - 1, i);
      break;
    }
  }
  let right: number | null = null;
  for (let i = peakIndex; i < y.length - 1; i++) {
    if ((y[i + 1] as number) <= half) {
      right = crossing(i, i + 1);
      break;
    }
  }
  return left === null || right === null ? null : right - left;
}
