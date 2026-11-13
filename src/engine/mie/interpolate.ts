/**
 * Monotone piecewise-cubic Hermite interpolation (PCHIP, Fritsch & Carlson,
 * SIAM J. Numer. Anal. 17, 238 (1980)).
 *
 * The tabulated optical constants are sparse (about 20–40 nm apart in the
 * visible). Linear interpolation leaves kinks at the data points that pin
 * spectral peaks to them; PCHIP is smooth and, unlike a plain cubic spline,
 * never overshoots between points.
 */
export function pchip(xs: readonly number[], ys: readonly number[], at: readonly number[]): Float64Array {
  const n = xs.length;
  if (n !== ys.length || n < 2) throw new RangeError('pchip needs at least two matching points');
  for (let i = 1; i < n; i++) {
    if (!((xs[i] as number) > (xs[i - 1] as number))) throw new RangeError('x must increase strictly');
  }

  const h = new Float64Array(n - 1);
  const delta = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = (xs[i + 1] as number) - (xs[i] as number);
    delta[i] = ((ys[i + 1] as number) - (ys[i] as number)) / (h[i] as number);
  }

  const slope = new Float64Array(n);
  if (n === 2) {
    slope[0] = slope[1] = delta[0] as number;
  } else {
    for (let i = 1; i < n - 1; i++) {
      const d0 = delta[i - 1] as number;
      const d1 = delta[i] as number;
      if (d0 * d1 <= 0) {
        slope[i] = 0;
      } else {
        const w1 = 2 * (h[i] as number) + (h[i - 1] as number);
        const w2 = (h[i] as number) + 2 * (h[i - 1] as number);
        slope[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
      }
    }
    slope[0] = endSlope(h[0] as number, h[1] as number, delta[0] as number, delta[1] as number);
    slope[n - 1] = endSlope(
      h[n - 2] as number,
      h[n - 3] as number,
      delta[n - 2] as number,
      delta[n - 3] as number,
    );
  }

  const out = new Float64Array(at.length);
  let seg = 0;
  for (let j = 0; j < at.length; j++) {
    const t = at[j] as number;
    if (t < (xs[0] as number) || t > (xs[n - 1] as number)) {
      throw new RangeError(`${t} is outside the data range ${xs[0]}–${xs[n - 1]}`);
    }
    while (seg < n - 2 && t > (xs[seg + 1] as number)) seg++;
    while (seg > 0 && t < (xs[seg] as number)) seg--;
    const hs = h[seg] as number;
    const s = (t - (xs[seg] as number)) / hs;
    const s2 = s * s;
    const s3 = s2 * s;
    out[j] =
      (2 * s3 - 3 * s2 + 1) * (ys[seg] as number) +
      (s3 - 2 * s2 + s) * hs * (slope[seg] as number) +
      (-2 * s3 + 3 * s2) * (ys[seg + 1] as number) +
      (s3 - s2) * hs * (slope[seg + 1] as number);
  }
  return out;
}

/** Three-point end slope, kept shape-preserving. */
function endSlope(h0: number, h1: number, d0: number, d1: number): number {
  let d = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
  if (Math.sign(d) !== Math.sign(d0)) d = 0;
  else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(d) > Math.abs(3 * d0)) d = 3 * d0;
  return d;
}
