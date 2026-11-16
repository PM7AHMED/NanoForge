import { METALS_AT_SIZE } from '../../data/compare';
import { DAMPING_A } from '../../data/drude';
import { EXPERIMENTS, precursorOf } from '../../data/experiments';
import { WATER } from '../../data/medium';
import { METAL_IDS, type MetalId } from '../../data/metals';
import { PREVIEW } from '../../data/synthesis';
import { UVVIS } from '../../data/uvvis';
import { analyzeSpectrum, type FwhmMethod } from '../analysis/uvvis';
import { spectrumToSRGB } from '../color/srgb';
import { WAVELENGTHS_NM } from '../mie/grid';
import { spectrum } from '../mie/spectrum';
import { dilutionFactorOf } from '../synthesis/setup';

/**
 * Metal concentration used for every metal on the "same size" tab, mol/L:
 * the default gold experiment's aliquot in the cuvette (all HAuCl₄ reduced,
 * then the experiment's UV-Vis dilution). One value for all three metals,
 * so the colours compare equal amounts of metal.
 */
export function sameSizeConcentration(): number {
  const exp = EXPERIMENTS['au-turkevich'];
  const p = precursorOf(exp);
  const molAu = p.volume.default * p.concentration.default;
  const total = exp.steps.reduce((s, st) => s + st.volume.default, 0);
  return molAu / total / dilutionFactorOf(exp);
}

export interface MetalAtSize {
  metal: MetalId;
  /** Absorbance ÷ its maximum on the range (1 at the highest point). */
  normalized: Float64Array;
  /** Plasmon peak, nm; null when there is none in the range. */
  lambdaMax: number | null;
  fwhm: number | null;
  fwhmMethod: FwhmMethod | null;
  /** Colour of the dispersion in a 1 cm cuvette, "#rrggbb". */
  hex: string;
}

export interface MetalsAtSize {
  diameter: number;
  rangeMin: number;
  rangeMax: number;
  /** Metal concentration in the cuvette, mol/L. */
  concentration: number;
  metals: MetalAtSize[];
}

/**
 * Mie spectra of monodisperse spheres of Ag, Au and Pt of the same diameter
 * in water (n = 1.333), with the default surface damping A (no size
 * correction for Pt). Pure Mie: no ligand shell, no broadening.
 */
export function metalsAtSize(diameterNm: number): MetalsAtSize {
  if (!(diameterNm > 0)) throw new RangeError('diameter must be > 0');
  const { min, max } = METALS_AT_SIZE.range;
  const i0 = WAVELENGTHS_NM.indexOf(min);
  const i1 = WAVELENGTHS_NM.indexOf(max);
  const wl = WAVELENGTHS_NM.slice(i0, i1 + 1);
  const concentration = sameSizeConcentration();
  const metals = METAL_IDS.map((metal): MetalAtSize => {
    const s = spectrum({
      metal,
      dMedian: diameterNm,
      sigmaG: 1,
      metalMolPerL: concentration,
      pathCm: UVVIS.pathLength.value,
      dilutionFactor: 1,
      dampingA: DAMPING_A.default,
      nLocal: WATER.refractiveIndex.value,
    });
    const a = s.absorbance.slice(i0, i1 + 1);
    let top = 0;
    for (const v of a) top = Math.max(top, v);
    const normalized = a.map((v) => (top > 0 ? v / top : 0));
    const r = analyzeSpectrum(wl, a, { rangeMin: min, rangeMax: max, peakSearchMin: PREVIEW.peakSearchMin.value });
    return {
      metal,
      normalized,
      lambdaMax: r.kind === 'peak' ? r.lambdaMax : null,
      fwhm: r.kind === 'peak' ? r.width.fwhm : null,
      fwhmMethod: r.kind === 'peak' ? r.width.method : null,
      hex: spectrumToSRGB(s.absorbance.map((v) => v / UVVIS.pathLength.value), UVVIS.pathLength.value).hex,
    };
  });
  return { diameter: diameterNm, rangeMin: min, rangeMax: max, concentration, metals };
}
