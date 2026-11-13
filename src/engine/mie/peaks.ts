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

  const y0 = y[best - 1] as number;
  const y1 = y[best] as number;
  const y2 = y[best + 1] as number;
  const step = (wl[best + 1] as number) - (wl[best] as number);
  const den = y0 - 2 * y1 + y2;
  const shift = den !== 0 ? (0.5 * (y0 - y2)) / den : 0;
  return { wl: (wl[best] as number) + shift * step, value: y1, index: best };
}
