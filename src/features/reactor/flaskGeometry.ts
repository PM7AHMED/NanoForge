import { ERLENMEYERS, type ErlenmeyerSpec } from '../../data/apparatus';

/**
 * Inner shape of an Erlenmeyer flask as a solid of revolution, in m, measured
 * from the inside of the base. Pure functions: the 3D scene, the 2D fallback
 * and the tests share them.
 *
 * Shape: flat base with a rounded heel (quarter circle), a straight cone up to
 * the shoulder, then a cylindrical neck. Model assumption: the nominal
 * capacity fills the body exactly to the shoulder, so the shoulder height is
 * solved from the capacity rather than given.
 */
export interface FlaskShape {
  /** Inner radius of the base, m. */
  bodyRadius: number;
  /** Inner radius of the neck, m. */
  neckRadius: number;
  /** Inner radius of the heel, m. */
  heelRadius: number;
  /** Height of the shoulder (start of the neck) above the inner base, m. */
  shoulderHeight: number;
  /** Inner height from the base to the rim, m. */
  innerHeight: number;
  wall: number;
  /** Nominal capacity, L. */
  capacity: number;
}

/** Inner radius at height y above the inner base, m. */
export function radiusAt(shape: Pick<FlaskShape, 'bodyRadius' | 'neckRadius' | 'heelRadius' | 'shoulderHeight'>, y: number): number {
  const { bodyRadius: R, neckRadius: rn, heelRadius: rh, shoulderHeight: hs } = shape;
  if (y <= 0) return R - rh;
  if (y < rh) {
    const d = rh - y;
    return R - rh + Math.sqrt(rh * rh - d * d);
  }
  if (y < hs) return R + ((rn - R) * (y - rh)) / (hs - rh);
  return rn;
}

const STEPS = 400;

/** Liquid volume below height y, L (numerical integral of π r² dy). */
export function volumeBelow(shape: Pick<FlaskShape, 'bodyRadius' | 'neckRadius' | 'heelRadius' | 'shoulderHeight'>, y: number): number {
  if (!(y > 0)) return 0;
  // Simpson's rule on each smooth piece so the kinks at rh and hs do not cost accuracy.
  const breaks = [0, shape.heelRadius, shape.shoulderHeight].filter((b) => b < y);
  breaks.push(y);
  let v = 0;
  for (let i = 0; i < breaks.length - 1; i++) {
    const a = breaks[i] as number;
    const b = breaks[i + 1] as number;
    const n = STEPS;
    const h = (b - a) / n;
    let s = 0;
    for (let k = 0; k <= n; k++) {
      const r = radiusAt(shape, a + k * h);
      const w = k === 0 || k === n ? 1 : k % 2 === 1 ? 4 : 2;
      s += w * r * r;
    }
    v += (Math.PI * s * h) / 3;
  }
  return v * 1000; // m³ → L
}

function bisect(f: (x: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** The smallest flask in the data file that holds `volumeL` (the largest if none does). */
export function flaskFor(volumeL: number): ErlenmeyerSpec {
  return ERLENMEYERS.find((f) => f.capacity.value >= volumeL - 1e-12) ?? (ERLENMEYERS[ERLENMEYERS.length - 1] as ErlenmeyerSpec);
}

/** The flask shape built from a data-file spec. */
export function flaskShape(f: ErlenmeyerSpec): FlaskShape {
  const wall = f.wall.value;
  const bodyRadius = f.bodyDiameter.value / 2 - wall;
  const neckRadius = f.neckDiameter.value / 2 - wall;
  const heelRadius = f.heelRadius.value;
  const innerHeight = f.height.value - wall;
  const capacity = f.capacity.value;
  const base = { bodyRadius, neckRadius, heelRadius };
  const shoulderHeight = bisect(
    (hs) => volumeBelow({ ...base, shoulderHeight: hs }, hs) - capacity,
    heelRadius * 2,
    innerHeight,
  );
  return { ...base, shoulderHeight, innerHeight, wall, capacity };
}

/** Height of the liquid surface for a volume, m. Clamped to the rim. */
export function heightForVolume(shape: FlaskShape, volumeL: number): number {
  if (!(volumeL > 0)) return 0;
  const full = volumeBelow(shape, shape.innerHeight);
  if (volumeL >= full) return shape.innerHeight;
  return bisect((y) => volumeBelow(shape, y) - volumeL, 0, shape.innerHeight);
}

/**
 * Inner profile as [r, y] points from the centre of the base to the rim, m.
 * `segments` per smooth piece.
 */
export function innerProfile(shape: FlaskShape, upTo = shape.innerHeight, segments = 12): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  const ys: number[] = [];
  const add = (a: number, b: number, n: number) => {
    for (let k = 0; k <= n; k++) ys.push(a + ((b - a) * k) / n);
  };
  add(0, Math.min(shape.heelRadius, upTo), segments);
  if (upTo > shape.heelRadius) add(shape.heelRadius, Math.min(shape.shoulderHeight, upTo), 2);
  if (upTo > shape.shoulderHeight) add(shape.shoulderHeight, upTo, 2);
  let last = -1;
  for (const y of ys) {
    if (y <= last) continue;
    last = y;
    pts.push([radiusAt(shape, y), y]);
  }
  return pts;
}
