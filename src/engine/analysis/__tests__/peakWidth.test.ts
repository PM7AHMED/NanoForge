import { describe, expect, it } from 'vitest';
import { WAVELENGTHS_NM } from '../../mie/grid';
import { findLambdaMax, peakFwhm } from '../../mie/peaks';
import { defaultSimParams, getSpectrumAt, simulate, vialView } from '../../synthesis';
import { peakWidth } from '../peakWidth';

const wl = Float64Array.from(WAVELENGTHS_NM);
const gaussian = (center: number, fwhm: number) => {
  const sd = fwhm / (2 * Math.sqrt(2 * Math.LN2));
  return wl.map((x) => Math.exp(-0.5 * ((x - center) / sd) ** 2));
};

describe('peakWidth', () => {
  it('a symmetric peak: both crossings, FWHM as set', () => {
    const y = gaussian(500, 60);
    const w = peakWidth(wl, y, 300)!;
    expect(w.method).toBe('full');
    expect(w.fwhm).toBeCloseTo(60, 0);
    expect(w.blue!).toBeCloseTo(470, 0);
    expect(w.red!).toBeCloseTo(530, 0);
  });

  it('a rising blue side: estimated as 2 × the red half width', () => {
    // Peak at 520 nm (red half width 40 nm); toward the UV it only falls to 0.8 of the peak.
    const y = gaussian(520, 80).map((v, i) => ((wl[i] as number) < 520 ? Math.max(v, 0.8) : v));
    const w = peakWidth(wl, y, 320)!;
    expect(w.method).toBe('red-hwhm');
    expect(w.blue).toBeNull();
    expect(w.fwhm).toBeCloseTo(80, 0);
  });

  it('agrees with peakFwhm when both crossings exist', () => {
    const y = gaussian(400, 90);
    expect(peakWidth(wl, y, 200)!.fwhm).toBeCloseTo(peakFwhm(wl, y, 200)!, 10);
  });

  it('returns null when the red side never reaches half maximum', () => {
    const y = wl.map((x) => (x <= 400 ? x / 400 : 1));
    expect(peakWidth(wl, y, 200)).toBeNull();
  });

  it('Au default at 30 min: no blue crossing, so the width comes from the red side', () => {
    const s = simulate(defaultSimParams('au-turkevich'));
    const spec = getSpectrumAt(s, 30 * 60, vialView(s));
    const peak = findLambdaMax(spec.wl, spec.absorbance, 350, 900)!;
    expect(peakFwhm(spec.wl, spec.absorbance, peak.index)).toBeNull();
    const w = peakWidth(spec.wl, spec.absorbance, peak.index, peak.wl)!;
    expect(w.method).toBe('red-hwhm');
    expect(w.fwhm).toBeGreaterThan(40);
    expect(w.fwhm).toBeLessThan(150);
  });

  it('rejects mismatched arrays and a bad index', () => {
    expect(() => peakWidth(wl, new Float64Array(3), 0)).toThrow(RangeError);
    expect(() => peakWidth(wl, wl, -1)).toThrow(RangeError);
  });
});
