/** Axis helpers for ScientificChart: nice ticks, padded domains, colour ramps. Pure. */

/** "Nice" tick values covering [lo, hi], about `count` of them (1, 2, 2.5, 5 × 10ⁿ steps). */
export function niceTicks(lo: number, hi: number, count = 6): { ticks: number[]; step: number } {
  if (!(hi > lo)) return { ticks: [lo], step: 1 };
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const first = Math.ceil(lo / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = first; v <= hi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { ticks, step };
}

/**
 * Ticks of a logarithmic axis over [lo, hi] (lo > 0): 1, 2 and 5 × 10ⁿ;
 * 1, 2, 3 and 5 × 10ⁿ, or every 1–9 × 10ⁿ, when the range is short. Each tick carries the decimals it
 * needs (0.2 → 1, 0.05 → 2).
 */
export function logTicks(lo: number, hi: number): { ticks: number[]; decimals: number[] } {
  if (!(lo > 0 && hi > lo)) return { ticks: [lo], decimals: [stepDecimals(lo)] };
  const make = (mantissas: number[]) => {
    const ticks: number[] = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
      for (const m of mantissas) {
        const v = Number((m * 10 ** e).toPrecision(12));
        if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) ticks.push(v);
      }
    }
    return ticks;
  };
  let ticks = make([1, 2, 5]);
  if (ticks.length < 4) ticks = make([1, 2, 3, 5]);
  if (ticks.length < 3) ticks = make([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  return { ticks, decimals: ticks.map((v) => Math.max(0, -Math.floor(Math.log10(v) + 1e-9))) };
}

/** Decimals needed to print ticks of this step without noise. */
export function stepDecimals(step: number): number {
  if (!(step > 0)) return 0;
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return Number.isInteger(Math.round(step * 10 ** d * 1000) / 1000) ? d : d + 1;
}

/** Min and max of the finite y values whose x lies in [x0, x1]. */
export function yExtent(
  series: { x: ArrayLike<number>; y: ArrayLike<number> }[],
  x0: number,
  x1: number,
): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    for (let i = 0; i < s.x.length; i++) {
      const x = s.x[i] as number;
      const y = s.y[i] as number;
      if (x < x0 || x > x1 || !Number.isFinite(y)) continue;
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
  }
  return Number.isFinite(lo) ? [lo, hi] : null;
}

/** Pads a y extent by `pad` of its span; keeps 0 as the floor when the data sit above it. */
export function padExtent([lo, hi]: [number, number], pad = 0.06, zeroFloor = true): [number, number] {
  const span = hi - lo || Math.abs(hi) || 1;
  const a = zeroFloor && lo >= 0 && lo < span ? 0 : lo - span * pad;
  return [a, hi + span * pad];
}

// ---------------------------------------------------------------------------
// OKLCH → sRGB (Björn Ottosson, "A perceptual color space for image processing", 2020)

function oklchToHex(l: number, c: number, hDeg: number): string {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return (
    '#' +
    lin
      .map((v) => {
        const x = Math.min(1, Math.max(0, v));
        const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(g * 255)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')
  );
}

/** OKLCH hue and peak chroma of each metal's time ramp. */
export const RAMP_HUES = { Ag: [255, 0.13], Au: [35, 0.17], Pt: [235, 0.05] } as const;

/**
 * Sequential single-hue ramp for curves ordered in time: pale and light for the
 * earliest, deep and saturated for the latest. Lightness stays ≥ 0.58 so the
 * last step is still readable on the dark chart surface.
 */
export function timeRamp(n: number, hue: number, chroma: number): string[] {
  if (n <= 0) return [];
  return Array.from({ length: n }, (_, i) => {
    const f = n === 1 ? 1 : i / (n - 1);
    return oklchToHex(0.93 - 0.35 * f, chroma * (0.35 + 0.65 * f), hue);
  });
}

/**
 * The same single-hue ramp for white paper (the run report): mid to dark
 * lightness so every step reads on white.
 */
export function paperRamp(n: number, hue: number, chroma: number): string[] {
  if (n <= 0) return [];
  return Array.from({ length: n }, (_, i) => {
    const f = n === 1 ? 1 : i / (n - 1);
    return oklchToHex(0.72 - 0.34 * f, Math.max(0.04, chroma) * (0.7 + 0.5 * f), hue);
  });
}
