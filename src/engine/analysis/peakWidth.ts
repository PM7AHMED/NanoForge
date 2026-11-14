/**
 * Width of an absorption peak.
 *
 * FWHM is the distance between the two half-maximum crossings. On gold the
 * blue side often never falls to half the plasmon height, because interband
 * absorption keeps rising toward the UV. Then the width is estimated from
 * the red side alone: FWHM ≈ 2 × HWHM_red, which assumes a symmetric peak.
 */

export type PeakWidthMethod = 'full' | 'red-hwhm';

export interface PeakWidth {
  /** Full width at half maximum, nm (measured or estimated). */
  fwhm: number;
  /** 'full': both crossings found; 'red-hwhm': 2 × (red crossing − peak). */
  method: PeakWidthMethod;
  /** Half-maximum crossings, nm; null when not reached within the data. */
  blue: number | null;
  red: number | null;
}

/** Linear interpolation of the wavelength where y crosses `level` between points i and j. */
function crossing(wl: ArrayLike<number>, y: ArrayLike<number>, i: number, j: number, level: number): number {
  const yi = y[i] as number;
  const yj = y[j] as number;
  const f = yj === yi ? 0 : (level - yi) / (yj - yi);
  return (wl[i] as number) + f * ((wl[j] as number) - (wl[i] as number));
}

/**
 * Peak width at `peakIndex`. `peakWl` is the (refined) peak wavelength used
 * for the half-width estimate; it defaults to the grid point. Returns null
 * when the red side does not reach half maximum either.
 */
export function peakWidth(
  wl: ArrayLike<number>,
  y: ArrayLike<number>,
  peakIndex: number,
  peakWl: number = wl[peakIndex] as number,
): PeakWidth | null {
  if (wl.length !== y.length) throw new RangeError('wl and y must have the same length');
  if (!(peakIndex >= 0 && peakIndex < y.length)) throw new RangeError('peak index out of range');
  const half = (y[peakIndex] as number) / 2;

  let blue: number | null = null;
  for (let i = peakIndex; i > 0; i--) {
    if ((y[i - 1] as number) <= half) {
      blue = crossing(wl, y, i - 1, i, half);
      break;
    }
  }
  let red: number | null = null;
  for (let i = peakIndex; i < y.length - 1; i++) {
    if ((y[i + 1] as number) <= half) {
      red = crossing(wl, y, i, i + 1, half);
      break;
    }
  }

  if (blue !== null && red !== null) return { fwhm: red - blue, method: 'full', blue, red };
  if (red !== null) return { fwhm: 2 * (red - peakWl), method: 'red-hwhm', blue, red };
  return null;
}
