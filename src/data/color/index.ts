import type { Quantity, Sourced } from '../types';
import cmfJson from './cie1931-2deg.json';
import d65Json from './d65.json';

/**
 * CIE colorimetric tables, 380–780 nm at 1 nm, downloaded from the CIE by
 * scripts/fetch-cie.mjs (checksums verified). Never edit the JSON by hand.
 * Licence: CC BY-SA 4.0, © CIE.
 */
export interface CieTable {
  title: string;
  reference: string;
  doi: string;
  sourceUrl: string;
  sha256: string;
  downloadedAt: string;
  license: string;
  wlMin: number;
  wlMax: number;
  wlStep: number;
  columns: string[];
  /** One row per wavelength from wlMin to wlMax, values in `columns` order. */
  data: number[][];
}

const cite = (t: CieTable) => `${t.reference}, DOI: ${t.doi} (${t.sourceUrl})`;

export const CIE_1931_2DEG: Sourced<CieTable> = {
  value: cmfJson,
  source: cite(cmfJson),
  isApproximate: false,
};

export const CIE_D65: Sourced<CieTable> = {
  value: d65Json,
  source: cite(d65Json),
  isApproximate: false,
};

const SRC_SRGB =
  'IEC 61966-2-1:1999, Multimedia systems and equipment — Colour measurement and management — Default RGB colour space — sRGB';
const SRC_CIELAB = 'CIE 015:2018 Colorimetry, 4th Edition, DOI: 10.25039/TR.015.2018 (CIELAB, CIELCh)';

/** sRGB (D65) encoding constants. */
export const SRGB = {
  /** CIE XYZ (Y of white = 1) → linear sRGB, rows R, G, B. */
  xyzToLinear: {
    value: [
      [3.2406, -1.5372, -0.4986],
      [-0.9689, 1.8758, 0.0415],
      [0.0557, -0.204, 1.057],
    ],
    source: SRC_SRGB,
    isApproximate: false,
  } satisfies Sourced<number[][]>,
  /** Linear segment below this linear value. */
  linearThreshold: { value: 0.0031308, unit: '1', source: SRC_SRGB, isApproximate: false },
  linearSlope: { value: 12.92, unit: '1', source: SRC_SRGB, isApproximate: false },
  /** Encoded = (1 + offset)·linear^(1/exponent) − offset above the threshold. */
  exponent: { value: 2.4, unit: '1', source: SRC_SRGB, isApproximate: false },
  offset: { value: 0.055, unit: '1', source: SRC_SRGB, isApproximate: false } satisfies Quantity,
};

/** CIELAB constants: f(t) = t^(1/3) above ε = (6/29)³, else t/(3δ²) + 4/29 with δ = 6/29. */
export const CIELAB = {
  delta: { value: 6 / 29, unit: '1', source: SRC_CIELAB, isApproximate: false },
} satisfies Record<string, Quantity>;
