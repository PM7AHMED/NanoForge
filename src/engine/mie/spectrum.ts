import { METALS, type MetalId } from '../../data/metals';
import { crossSectionsCached, DEFAULT_MEDIUM_INDEX } from './crossSections';
import { lognormalBins, particleNumberDensity } from './distribution';
import { WAVELENGTHS_NM } from './grid';

export interface SpectrumInput {
  metal: MetalId;
  /** Median diameter of the number-weighted lognormal distribution, nm. */
  dMedian: number;
  /** Geometric standard deviation, ≥ 1 (1 = monodisperse). */
  sigmaG: number;
  /** Reduced metal in the colloid before dilution, mol/L. */
  metalMolPerL: number;
  /** Cuvette path length, cm. */
  pathCm: number;
  /** Total volume ÷ sample volume of the measurement dilution (1 = undiluted). */
  dilutionFactor: number;
  /** Surface-damping factor A (dimensionless). */
  dampingA: number;
  /**
   * Local refractive index around the particles (default 1.333, water).
   * A value above water stands in for a ligand shell such as the MSA
   * thiolate layer on Ag; see docs/model.md.
   */
  nLocal?: number;
  /** Number of size bins (at least 40). */
  bins?: number;
}

export interface Spectrum {
  /** Wavelengths, nm. */
  wl: Float64Array;
  /** Decadic absorbance (extinction) for the given path. */
  absorbance: Float64Array;
  /** Mean extinction cross-section per particle, nm². */
  extinctionCross: Float64Array;
  /** Share of the extinction that is scattering, Csca/Cext (0–1). */
  scatteringFraction: Float64Array;
}

/**
 * UV-Vis extinction spectrum of a polydisperse colloid in water (or in a
 * medium of index `nLocal`).
 *
 *   A(λ) = N·⟨C_ext(λ)⟩·L / ln(10)
 *
 * with N in particles/cm³ (after dilution), ⟨C_ext⟩ the number-weighted mean
 * cross-section in cm² and L in cm. Cross-sections are computed at bin
 * diameters rounded to 0.1 nm (the cache resolution).
 */
export function spectrum(input: SpectrumInput): Spectrum {
  const { metal, dMedian, sigmaG, metalMolPerL, pathCm, dilutionFactor, dampingA } = input;
  if (!(dilutionFactor >= 1)) throw new RangeError('dilution factor must be ≥ 1');
  if (!(pathCm > 0)) throw new RangeError('path length must be > 0');
  if (!(metalMolPerL >= 0)) throw new RangeError('concentration must be ≥ 0');
  const nLocal = input.nLocal ?? DEFAULT_MEDIUM_INDEX;
  if (!(nLocal >= 1 && nLocal <= 2)) throw new RangeError(`nLocal must be within 1–2, got ${nLocal}`);

  const bins = lognormalBins(dMedian, sigmaG, input.bins);
  const len = WAVELENGTHS_NM.length;
  const cext = new Float64Array(len);
  const csca = new Float64Array(len);

  bins.diameters.forEach((d, b) => {
    const w = bins.weights[b] as number;
    const cs = crossSectionsCached(metal, d, dampingA, nLocal);
    for (let i = 0; i < len; i++) {
      cext[i] = (cext[i] as number) + w * (cs.ext[i] as number);
      csca[i] = (csca[i] as number) + w * (cs.sca[i] as number);
    }
  });

  // Particles per cm³ in the cuvette: 1 L of colloid, then diluted.
  const n = particleNumberDensity(METALS[metal], metalMolPerL, 1, bins) / dilutionFactor;

  const absorbance = new Float64Array(len);
  const scatteringFraction = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    const cCm2 = (cext[i] as number) * 1e-14;
    absorbance[i] = (n * cCm2 * pathCm) / Math.LN10;
    scatteringFraction[i] = (cext[i] as number) > 0 ? (csca[i] as number) / (cext[i] as number) : 0;
  }

  return { wl: Float64Array.from(WAVELENGTHS_NM), absorbance, extinctionCross: cext, scatteringFraction };
}
