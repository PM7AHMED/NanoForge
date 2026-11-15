/**
 * The simulated spectrophotometer: repeatable read noise and baseline drift,
 * and the smoothing applied before a noisy spectrum is analysed.
 */

/** 32-bit FNV-1a hash of a string, used as a seed. */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32: a small seeded generator of uniform numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface NoiseOptions {
  /** σ of the Gaussian read noise, absorbance units. */
  sigma: number;
  /** Largest baseline offset, and largest change of it across the range, absorbance units. */
  drift: number;
  seed: number;
}

/**
 * Adds Gaussian noise (Box–Muller) and a linear baseline drift (offset and
 * tilt drawn uniformly within ±drift). The same seed gives the same result.
 */
export function addInstrumentNoise(wl: ArrayLike<number>, y: ArrayLike<number>, opts: NoiseOptions): Float64Array {
  const rand = mulberry32(opts.seed);
  const offset = (2 * rand() - 1) * opts.drift;
  const tilt = (2 * rand() - 1) * opts.drift;
  const n = y.length;
  const w0 = wl[0] as number;
  const span = Math.max(1e-9, (wl[n - 1] as number) - w0);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u1 = Math.max(rand(), 1e-12);
    const u2 = rand();
    const g = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    out[i] = (y[i] as number) + opts.sigma * g + offset + tilt * (((wl[i] as number) - w0) / span);
  }
  return out;
}

/**
 * Savitzky–Golay smoothing (quadratic, window 2m + 1). Near the ends the
 * window shrinks symmetrically, so the end points are kept as they are.
 */
export function savitzkyGolay(y: ArrayLike<number>, m: number): Float64Array {
  const n = y.length;
  const out = new Float64Array(n);
  const weights = (k: number) => {
    const den = (2 * k - 1) * (2 * k + 1) * (2 * k + 3);
    return Array.from({ length: 2 * k + 1 }, (_, j) => {
      const i = j - k;
      return (3 * (3 * k * k + 3 * k - 1 - 5 * i * i)) / den;
    });
  };
  const cache = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const k = Math.min(m, i, n - 1 - i);
    if (k < 1) {
      out[i] = y[i] as number;
      continue;
    }
    let c = cache.get(k);
    if (!c) {
      c = weights(k);
      cache.set(k, c);
    }
    let s = 0;
    for (let j = -k; j <= k; j++) s += (c[j + k] as number) * (y[i + j] as number);
    out[i] = s;
  }
  return out;
}
