import { SRC_ORBAEK } from './experiments';
import type { MetalId } from './metals';
import type { Quantity, QuantityRange } from './types';

/**
 * The simulated spectrophotometer of /uvvis and the size estimates read
 * from its spectra. Equations and reasoning are in docs/model.md (§9).
 */

const SRC_SPEC = 'مواصفات نموذج NanoForge: قيمة تعليمية تقريبية حدّدها مصمّم المقرر (docs/model.md)';
const SRC_CHOICE =
  'اختيار تعليمي في NanoForge يحدّد شكل السلوك الموصوف في المواصفات فقط، وليس قيمة مقيسة (docs/model.md)';
export const SRC_HAISS =
  'Haiss, Thanh, Aveyard & Fernig, Anal. Chem. 79 (2007) 4215–4221, DOI: 10.1021/ac0702084 — verify against the original paper';
const SRC_BEER =
  'حدّ الخطية المعتاد لمقاييس الطيف: فوق A ≈ 1.5 يصل نحو 3% فقط من الضوء إلى الكاشف ويصبح الضوء الشارد مؤثراً';

const q = (value: number, unit: string, source: string, isApproximate = true): Quantity => ({
  value,
  unit,
  source,
  isApproximate,
});
const range = (min: number, max: number, unit: string, source: string, isApproximate = true): QuantityRange => ({
  min,
  max,
  unit,
  source,
  isApproximate,
});
const mL = (v: number) => v * 1e-3;

export const UVVIS = {
  /** Scanned wavelength range per metal, nm. Pt starts at 200 nm to show the PtCl₆²⁻ band at 262 nm. */
  range: {
    Ag: range(300, 800, 'nm', SRC_SPEC, false),
    Au: range(300, 800, 'nm', SRC_SPEC, false),
    Pt: range(200, 800, 'nm', SRC_SPEC, false),
  } satisfies Record<MetalId, QuantityRange>,
  /** The plasmon is looked for from here up, above the precursor bands at 262 and 313 nm. */
  peakSearchMin: q(350, 'nm', SRC_CHOICE, false),
  pathLength: q(1, 'cm', `${SRC_ORBAEK}: cuvette path 1 cm`, false),
  /** Volume of one drop from a Pasteur pipette, L. */
  dropVolume: q(mL(0.05), 'L', `${SRC_ORBAEK}: 5 drops ≈ 0.25 mL`),
  /** Sample and diluent controls (limits of the simulator, not literature values). */
  dropsLimits: range(1, 40, 'drop', SRC_CHOICE, false),
  diluentLimits: range(mL(0), mL(30), 'L', SRC_CHOICE, false),
  /** Above this absorbance the reading leaves the Beer–Lambert linear range. */
  beerLambertMax: q(1.5, '1', SRC_BEER),
  noise: {
    /** Standard deviation of the Gaussian read noise, absorbance units. */
    sigma: q(0.002, '1', SRC_SPEC),
    /** Largest baseline offset and largest change of the offset across the range, absorbance units. */
    drift: q(0.003, '1', SRC_CHOICE),
    /** Half width of the Savitzky–Golay smoothing applied before the analysis of a noisy spectrum, points. */
    smoothHalfWindow: q(7, '1', SRC_CHOICE, false),
    /** A peak must stand this many noise σ above the baseline to count. */
    minProminenceSigmas: q(5, '1', SRC_CHOICE, false),
  },
  /** Mie table used to turn λmax into a diameter (monodisperse spheres), nm. */
  sizeTable: {
    Ag: range(2, 100, 'nm', SRC_CHOICE, false),
    Au: range(2, 150, 'nm', SRC_CHOICE, false),
    step: q(1, 'nm', SRC_CHOICE, false),
    /** Diameters whose λmax lies within this of the reading are all compatible with it, nm. */
    tolerance: q(1, 'nm', `${SRC_CHOICE}; the spectrum grid is 1 nm`, false),
  },
};

/**
 * Haiss et al. 2007, gold in water:
 *   d = exp(B₁·A_spr/A₄₅₀ − B₂)                 (absorbance ratio)
 *   d = ln((λ_spr − λ₀)/L₁) / L₂                (peak position, d > 25 nm)
 */
export const HAISS = {
  ratio: {
    b1: q(3.0, '1', SRC_HAISS),
    b2: q(2.2, '1', SRC_HAISS),
    /** Wavelength of the reference absorbance, nm. */
    referenceWl: q(450, 'nm', SRC_HAISS, false),
    validity: range(5, 80, 'nm', `${SRC_HAISS} (5–80 nm as quoted by secondary sources)`),
  },
  peak: {
    lambda0: q(512, 'nm', SRC_HAISS),
    l1: q(6.53, 'nm', SRC_HAISS),
    l2: q(0.0216, '1/nm', SRC_HAISS),
    validity: range(25, 100, 'nm', `${SRC_HAISS} (d > 25 nm; particles studied up to 100 nm)`),
  },
};
