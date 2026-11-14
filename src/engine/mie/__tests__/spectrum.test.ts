import { describe, expect, it } from 'vitest';
import type { MetalId } from '../../../data/metals';
import { AG_MODEL } from '../../../data/synthesis';
import { clearCrossSectionCache, crossSectionCacheSize } from '../crossSections';
import { WAVELENGTHS_NM } from '../grid';
import { findLambdaMax, localMaxima } from '../peaks';
import { spectrum, type SpectrumInput } from '../spectrum';

const BASE = { metalMolPerL: 1e-3, pathCm: 1, dilutionFactor: 1, dampingA: 1 };

function lambdaMax(metal: MetalId, d: number, sigmaG = 1): number | undefined {
  const s = spectrum({ ...BASE, metal, dMedian: d, sigmaG });
  return findLambdaMax(s.wl, s.absorbance)?.wl;
}

describe('plasmon peak positions in water (monodisperse, A = 1)', () => {
  it.each([
    [15, 517, 523],
    [50, 527, 535],
    [80, 544, 553],
  ])('Au %i nm: λmax between %i and %i nm', (d, lo, hi) => {
    const wl = lambdaMax('Au', d);
    expect(wl).toBeDefined();
    expect(wl!).toBeGreaterThanOrEqual(lo);
    expect(wl!).toBeLessThanOrEqual(hi);
  });

  /*
   * The prompt 2 gap, now closed by the calibration (prompt 3): with J&C data
   * in plain water (n = 1.333) 10 nm Ag peaks at ≈384 nm. The measured
   * ≈400 nm needs the higher local index of the MSA thiolate shell, given by
   * the calibrated nLocal (src/data/synthesis.ts, docs/model.md).
   */
  it('Ag 10 nm with the calibrated local index nLocal: λmax between 392 and 405 nm', () => {
    const s = spectrum({
      ...BASE,
      metal: 'Ag',
      dMedian: 10,
      sigmaG: 1,
      dampingA: AG_MODEL.dampingA.value,
      nLocal: AG_MODEL.nLocal.value,
    });
    const wl = findLambdaMax(s.wl, s.absorbance)?.wl;
    expect(wl).toBeDefined();
    expect(wl!).toBeGreaterThanOrEqual(392);
    expect(wl!).toBeLessThanOrEqual(405);
  });

  it('nLocal red-shifts the Ag peak and defaults to water', () => {
    const base = { ...BASE, metal: 'Ag' as const, dMedian: 10, sigmaG: 1 };
    const water = findLambdaMax(spectrum(base).wl, spectrum(base).absorbance)!.wl;
    const explicit = spectrum({ ...base, nLocal: 1.333 });
    expect(findLambdaMax(explicit.wl, explicit.absorbance)!.wl).toBeCloseTo(water, 6);
    const shell = spectrum({ ...base, nLocal: 1.45 });
    expect(findLambdaMax(shell.wl, shell.absorbance)!.wl).toBeGreaterThan(water + 5);
    expect(() => spectrum({ ...base, nLocal: 0.9 })).toThrow(RangeError);
  });

  it('Ag 10 nm: λmax sits at the Fröhlich condition of the J&C data (380–388 nm)', () => {
    const wl = lambdaMax('Ag', 10);
    expect(wl!).toBeGreaterThanOrEqual(380);
    expect(wl!).toBeLessThanOrEqual(388);
  });

  it('Au red-shifts with size', () => {
    expect(lambdaMax('Au', 80)!).toBeGreaterThan(lambdaMax('Au', 50)!);
    expect(lambdaMax('Au', 50)!).toBeGreaterThan(lambdaMax('Au', 15)!);
  });

  it('Pt 3 nm: no local maximum between 350 and 800 nm, absorbance rising toward the UV', () => {
    const s = spectrum({ ...BASE, metal: 'Pt', dMedian: 3, sigmaG: 1 });
    expect(localMaxima(s.wl, s.absorbance, 350, 800)).toEqual([]);
    const from = WAVELENGTHS_NM.indexOf(350);
    const to = WAVELENGTHS_NM.indexOf(800);
    for (let i = from; i < to; i++) {
      expect(s.absorbance[i]!).toBeGreaterThan(s.absorbance[i + 1]!);
    }
    expect(findLambdaMax(s.wl, s.absorbance, 350, 800)).toBeNull();
  });
});

describe('spectrum', () => {
  const input: SpectrumInput = { ...BASE, metal: 'Au', dMedian: 15, sigmaG: 1.15 };

  it('returns arrays on the 701-point grid', () => {
    const s = spectrum(input);
    for (const arr of [s.wl, s.absorbance, s.extinctionCross, s.scatteringFraction]) {
      expect(arr.length).toBe(701);
    }
  });

  it('follows Beer–Lambert: linear in concentration and path, inverse in dilution', () => {
    const a = spectrum(input).absorbance;
    const conc = spectrum({ ...input, metalMolPerL: 2e-3 }).absorbance;
    const path = spectrum({ ...input, pathCm: 0.5 }).absorbance;
    const dil = spectrum({ ...input, dilutionFactor: 5 }).absorbance;
    const i = 320;
    expect(conc[i]! / a[i]!).toBeCloseTo(2, 10);
    expect(path[i]! / a[i]!).toBeCloseTo(0.5, 10);
    expect(dil[i]! / a[i]!).toBeCloseTo(0.2, 10);
  });

  it('A = N·C_ext·L / ln 10 with N in cm⁻³ and C in cm²', () => {
    const s = spectrum({ ...input, sigmaG: 1 });
    // 1 mM Au in 15 nm spheres: N = c·M / (ρ·V) per cm³
    const volCm3 = (Math.PI / 6) * 15 ** 3 * 1e-21;
    const n = (1e-3 * 196.97) / (19.32 * volCm3) / 1000;
    const i = 320;
    expect(s.absorbance[i]!).toBeCloseTo((n * s.extinctionCross[i]! * 1e-14) / Math.LN10, 8);
  });

  it('scattering fraction is between 0 and 1 and grows with size', () => {
    const small = spectrum({ ...input, dMedian: 15 }).scatteringFraction;
    const large = spectrum({ ...input, dMedian: 80 }).scatteringFraction;
    const i = WAVELENGTHS_NM.indexOf(530);
    for (const v of small) expect(v >= 0 && v <= 1).toBe(true);
    expect(large[i]!).toBeGreaterThan(small[i]!);
  });

  it('caches cross-sections per (metal, d to 0.1 nm, A)', () => {
    clearCrossSectionCache();
    spectrum({ ...input, sigmaG: 1, dMedian: 20.04 });
    spectrum({ ...input, sigmaG: 1, dMedian: 19.96 }); // both round to 20.0 nm
    expect(crossSectionCacheSize()).toBe(1);
    spectrum({ ...input, sigmaG: 1, dMedian: 20, dampingA: 2 });
    expect(crossSectionCacheSize()).toBe(2);
  });

  // Wall-clock budget: other test files run in parallel workers, so a contended run may retry.
  it('computes a polydisperse spectrum from a cold cache in under 200 ms', { retry: 2 }, () => {
    clearCrossSectionCache();
    const t0 = performance.now();
    spectrum({ ...input, dMedian: 40, sigmaG: 1.25 });
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
