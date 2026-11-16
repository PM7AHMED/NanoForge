import type { Quantity, QuantityRange } from './types';

/**
 * The simulated transmission electron microscope of /tem: magnification
 * levels, how the specimen is laid out on the grid, the image contrast and
 * the measurement error of the automatic analysis. Reasoning in docs/model.md (§10).
 */

const SRC_SPEC = 'مواصفات نموذج NanoForge: قيمة تعليمية تقريبية حدّدها مصمّم المقرر (docs/model.md)';
const SRC_CHOICE =
  'اختيار تعليمي في NanoForge يحدّد شكل السلوك الموصوف في المواصفات فقط، وليس قيمة مقيسة (docs/model.md)';
const SRC_REIMER =
  'Reimer & Kohl, Transmission Electron Microscopy, 5th ed. (Springer 2008), ch. 6 (scattering contrast): mass-thickness contrast I/I₀ = exp(−ρt/x_k); the scale of μ here is a qualitative NanoForge choice';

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

/** One value per magnification level. */
type PerLevel = [Quantity, Quantity, Quantity, Quantity];

export const TEM = {
  /**
   * Width of the square field of view at each magnification level, nm (low → high).
   * The 2 µm field is for large particles (≈ 50 nm and up), where 500 nm holds too few.
   */
  fieldOfView: [q(2000, 'nm', SRC_SPEC), q(500, 'nm', SRC_SPEC), q(150, 'nm', SRC_SPEC), q(30, 'nm', SRC_SPEC)] as PerLevel,
  /** Scale bar drawn at each level, nm. */
  scaleBar: [
    q(500, 'nm', SRC_SPEC, false),
    q(100, 'nm', SRC_SPEC, false),
    q(20, 'nm', SRC_SPEC, false),
    q(5, 'nm', SRC_SPEC, false),
  ] as PerLevel,
  /**
   * Width of a reference detector, mm (2048 pixels of 14 µm). The magnification
   * shown in the corner is this width ÷ the field of view.
   */
  detectorWidth: q(28.7, 'mm', SRC_CHOICE),
  /** Side of the rendered image, pixels. */
  imageSize: q(1024, 'px', SRC_CHOICE, false),
  /** Standard deviation of the simulated error of the automatic analysis, nm. */
  measurementError: q(0.3, 'nm', SRC_SPEC),
  /**
   * Analysable particles (separate, wholly inside the image) the default
   * magnification should hold for a size distribution.
   */
  minAnalysable: q(30, '1', SRC_SPEC),
  /** Particles the student measures by hand. */
  manualTarget: q(20, '1', SRC_SPEC, false),
  /** Lattice fringes measured across in HRTEM. */
  fringesToMeasure: q(10, '1', SRC_SPEC, false),
  specimen: {
    /** Fraction of the grid area covered by particles (sets how many are drawn). */
    coverage: q(0.1, '1', SRC_CHOICE),
    /**
     * Most particles drawn on the 2 µm grid (the same cap per area as 5000 on
     * 500 nm); only platinum below ≈ 2.4 nm reaches it.
     */
    maxParticles: q(80000, '1', SRC_CHOICE, false),
    /** Smallest gap between separate particles (the capping layer keeps them apart), nm. */
    minGap: q(1, 'nm', SRC_CHOICE),
    /** Particles per cluster in an aggregating sample. */
    clusterSize: range(5, 40, '1', SRC_CHOICE),
  },
  contrast: {
    /** μ = k·ρ in I = exp(−μ·t), per nm of thickness per g/cm³ of density. */
    muPerDensity: q(0.01, 'cm³/(g·nm)', SRC_REIMER),
    /** Grey level of the bare carbon film, 0–1. */
    background: q(0.78, '1', SRC_CHOICE),
    /** Amplitude of the carbon-film value noise, grey levels. */
    filmNoise: q(0.05, '1', SRC_CHOICE),
    /** Grain sizes of the film noise octaves, nm. */
    filmGrains: [q(24, 'nm', SRC_CHOICE), q(7, 'nm', SRC_CHOICE), q(2, 'nm', SRC_CHOICE)],
    /** Weight of each octave (sum 1). */
    filmWeights: [q(0.5, '1', SRC_CHOICE), q(0.3, '1', SRC_CHOICE), q(0.2, '1', SRC_CHOICE)],
    /** Standard deviation of the final per-pixel noise, grey levels. */
    shotNoise: q(0.025, '1', SRC_CHOICE),
    /** Gaussian blur, pixels of the 1024 px image. */
    blur: q(0.8, 'px', SRC_CHOICE),
    /** HRTEM: mass-thickness contrast is weaker and lattice fringes modulate the particle. */
    hrtemMuScale: q(0.5, '1', SRC_CHOICE),
    fringeContrast: q(0.22, '1', SRC_CHOICE),
  },
};

/** Magnification levels: 0 = widest field (2 µm), 3 = highest (HRTEM possible). */
export type TemLevel = 0 | 1 | 2 | 3;
export const TEM_LEVELS: readonly TemLevel[] = [0, 1, 2, 3];
export const HRTEM_LEVEL: TemLevel = 3;
