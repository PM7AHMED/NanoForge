import { CIE_1931_2DEG, CIE_D65, CIELAB, SRGB } from '../../data/color';
import { WAVELENGTHS_NM, WL_MIN_NM, WL_STEP_NM } from '../mie/grid';

export type Vec3 = [number, number, number];

export interface Lab {
  L: number;
  a: number;
  b: number;
  /** Chroma C*ab = √(a² + b²). */
  C: number;
  /** Hue angle h_ab in degrees, 0–360. */
  h: number;
}

export interface Hsl {
  /** Hue, degrees 0–360. */
  h: number;
  /** Saturation 0–1. */
  s: number;
  /** Lightness 0–1. */
  l: number;
}

export interface SrgbColor {
  /** Gamma-encoded sRGB, each clipped to 0–1. */
  rgb: Vec3;
  /** "#rrggbb". */
  hex: string;
  /** Linear sRGB before clipping (may fall outside 0–1). */
  linear: Vec3;
  /** CIE XYZ, Y of the unfiltered illuminant = 1. */
  xyz: Vec3;
  /** CIELAB relative to the unfiltered D65 white. */
  lab: Lab;
  /** HSL of the clipped, encoded sRGB. */
  hsl: Hsl;
  /** True when a linear channel had to be clipped. */
  outOfGamut: boolean;
}

/** Colour is integrated over 380–780 nm. */
const VIS_MIN = CIE_1931_2DEG.value.wlMin;
const VIS_MAX = CIE_1931_2DEG.value.wlMax;

interface Weights {
  /** S_D65·x̄, S_D65·ȳ, S_D65·z̄ per nm, scaled so that T = 1 gives Y = 1. */
  wx: Float64Array;
  wy: Float64Array;
  wz: Float64Array;
  white: Vec3;
}

let weights: Weights | null = null;

function getWeights(): Weights {
  if (weights) return weights;
  const cmf = CIE_1931_2DEG.value.data;
  const d65 = CIE_D65.value.data;
  if (CIE_D65.value.wlMin !== VIS_MIN || cmf.length !== d65.length) {
    throw new Error('CIE tables are not on the same grid');
  }
  const n = cmf.length;
  const wx = new Float64Array(n);
  const wy = new Float64Array(n);
  const wz = new Float64Array(n);
  let ySum = 0;
  for (let i = 0; i < n; i++) {
    const s = (d65[i] as number[])[0] as number;
    const [x, y, z] = cmf[i] as [number, number, number];
    wx[i] = s * x;
    wy[i] = s * y;
    wz[i] = s * z;
    ySum += s * y;
  }
  const white: Vec3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    wx[i] = (wx[i] as number) / ySum;
    wy[i] = (wy[i] as number) / ySum;
    wz[i] = (wz[i] as number) / ySum;
    white[0] += wx[i] as number;
    white[1] += wy[i] as number;
    white[2] += wz[i] as number;
  }
  weights = { wx, wy, wz, white };
  return weights;
}

/** XYZ of the D65 illuminant itself (Y = 1). */
export function whitePointXyz(): Vec3 {
  const w = getWeights().white;
  return [w[0], w[1], w[2]];
}

/**
 * CIE XYZ of D65 light after passing through a sample with transmittance
 * T(λ), summed at 1 nm from 380 to 780 nm and normalised so T = 1 gives Y = 1.
 *
 * @param transmittance function of wavelength (nm) returning T in 0–1
 */
export function transmittanceToXyz(transmittance: (wlNm: number) => number): Vec3 {
  const { wx, wy, wz } = getWeights();
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let i = 0; i < wx.length; i++) {
    const t = transmittance(VIS_MIN + i);
    X += t * (wx[i] as number);
    Y += t * (wy[i] as number);
    Z += t * (wz[i] as number);
  }
  return [X, Y, Z];
}

/** XYZ → linear sRGB with the IEC 61966-2-1 matrix. */
export function xyzToLinearSrgb(xyz: Vec3): Vec3 {
  const m = SRGB.xyzToLinear.value;
  const row = (r: number[]) => (r[0] as number) * xyz[0] + (r[1] as number) * xyz[1] + (r[2] as number) * xyz[2];
  return [row(m[0] as number[]), row(m[1] as number[]), row(m[2] as number[])];
}

/** sRGB transfer function (gamma) for one linear channel in 0–1. */
export function encodeSrgb(linear: number): number {
  const c = Math.min(1, Math.max(0, linear));
  if (c <= SRGB.linearThreshold.value) return SRGB.linearSlope.value * c;
  return (1 + SRGB.offset.value) * c ** (1 / SRGB.exponent.value) - SRGB.offset.value;
}

/** CIELAB of an XYZ colour relative to a white point. */
export function xyzToLab(xyz: Vec3, white: Vec3 = whitePointXyz()): Lab {
  const d = CIELAB.delta.value;
  const f = (t: number) => (t > d ** 3 ? Math.cbrt(t) : t / (3 * d * d) + 4 / 29);
  const fx = f(xyz[0] / white[0]);
  const fy = f(xyz[1] / white[1]);
  const fz = f(xyz[2] / white[2]);
  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const b = 200 * (fy - fz);
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { L, a, b, C: Math.hypot(a, b), h };
}

/** HSL of an encoded sRGB colour (channels 0–1). */
export function rgbToHsl([r, g, b]: Vec3): Hsl {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function toHex(rgb: Vec3): string {
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Full colour description of an XYZ value. */
export function xyzToColor(xyz: Vec3): SrgbColor {
  const linear = xyzToLinearSrgb(xyz);
  const outOfGamut = linear.some((c) => c < -1e-6 || c > 1 + 1e-6);
  const rgb = linear.map(encodeSrgb) as Vec3;
  return { rgb, hex: toHex(rgb), linear, xyz, lab: xyzToLab(xyz), hsl: rgbToHsl(rgb), outOfGamut };
}

/**
 * Colour of D65 light seen through a sample.
 *
 *   T(λ) = 10^(−A(λ)·L),  XYZ = Σ T·S_D65·(x̄, ȳ, z̄) / Σ S_D65·ȳ  (380–780 nm, 1 nm)
 *
 * then XYZ → linear sRGB (D65), gamma encoding, and clipping to the gamut.
 *
 * @param absorbancePerCm decadic absorbance for a 1 cm path on the engine
 *                        grid (200–900 nm, 1 nm)
 * @param pathCm          path length through the sample, cm
 */
export function spectrumToSRGB(absorbancePerCm: ArrayLike<number>, pathCm: number): SrgbColor {
  if (absorbancePerCm.length !== WAVELENGTHS_NM.length) {
    throw new RangeError(`expected ${WAVELENGTHS_NM.length} points on the 200–900 nm grid`);
  }
  if (!(pathCm >= 0)) throw new RangeError('path length must be ≥ 0');
  const xyz = transmittanceToXyz((wl) => {
    const i = Math.round((wl - WL_MIN_NM) / WL_STEP_NM);
    return 10 ** (-Math.max(0, absorbancePerCm[i] as number) * pathCm);
  });
  return xyzToColor(xyz);
}

export { VIS_MAX as COLOR_WL_MAX_NM, VIS_MIN as COLOR_WL_MIN_NM };
