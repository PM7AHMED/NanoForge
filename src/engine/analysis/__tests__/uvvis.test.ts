import { describe, expect, it } from 'vitest';
import { AG_MODEL } from '../../../data/synthesis';
import { UVVIS } from '../../../data/uvvis';
import { WAVELENGTHS_NM } from '../../mie/grid';
import { defaultSimParams, getSpectrumAt, simulate, vialView } from '../../synthesis';
import { addInstrumentNoise, hashSeed, mulberry32, savitzkyGolay } from '../instrument';
import { buildPeakTable, diameterFromPeak, haissFromPeak, haissFromRatio } from '../sizeEstimate';
import { analyzeSpectrum, locatePeak, maxAbsorbance, paperFwhm, valueAt } from '../uvvis';

const wl = Float64Array.from(WAVELENGTHS_NM);
const AGAU = { rangeMin: 300, rangeMax: 800, peakSearchMin: 350 };
const lorentzian = (center: number, fwhm: number) => wl.map((x) => 1 / (1 + ((x - center) / (fwhm / 2)) ** 2));
const gaussian = (center: number, fwhm: number) => {
  const sd = fwhm / (2 * Math.sqrt(2 * Math.LN2));
  return wl.map((x) => Math.exp(-0.5 * ((x - center) / sd) ** 2));
};

describe('λmax', () => {
  it('parabolic refinement finds a peak between grid points', () => {
    const y = gaussian(431.3, 60);
    const p = locatePeak(wl, y, 350, 800)!;
    expect(p.wl).toBeCloseTo(431.3, 1);
    expect(p.a).toBeCloseTo(1, 3);
  });

  it('only looks inside the search window', () => {
    const y = gaussian(320, 30);
    expect(locatePeak(wl, y, 350, 800)).toBeNull();
  });
});

describe('FWHM, the paper method', () => {
  it('a Lorentzian at 400 nm with an 80 nm width gives 80 ± 1 nm', () => {
    const r = analyzeSpectrum(wl, lorentzian(400, 80), AGAU);
    expect(r.kind).toBe('peak');
    if (r.kind !== 'peak') return;
    expect(r.lambdaMax).toBeCloseTo(400, 1);
    expect(r.width.method).toBe('full');
    expect(Math.abs(r.width.fwhm - 80)).toBeLessThanOrEqual(1);
  });

  it('a sloping linear background under the peak is removed by the baseline', () => {
    // Background rises linearly from the blue minimum at 330 nm to 800 nm, and toward the UV below it.
    const bg = (x: number) => 0.1 + 0.0002 * (x - 330);
    const y = wl.map((x, i) => (gaussian(500, 70)[i] as number) + bg(x) + (x < 330 ? 0.002 * (330 - x) : 0));
    const r = analyzeSpectrum(wl, y, AGAU);
    if (r.kind !== 'peak') throw new Error('no peak');
    expect(r.width.baseline.kind).toBe('two-point');
    expect(r.width.baseline.from.wl).toBeCloseTo(330, 0);
    expect(r.width.fwhm).toBeCloseTo(70, 0);
  });

  it('records the four steps for drawing', () => {
    const r = analyzeSpectrum(wl, gaussian(450, 80), AGAU);
    if (r.kind !== 'peak') throw new Error('no peak');
    const w = r.width;
    expect(w.peak.wl).toBeCloseTo(450, 3);
    expect(w.baseline.to.wl).toBe(800);
    expect(w.halfPoint.a).toBeCloseTo((w.peak.a + w.baselineAtPeak) / 2, 12);
    expect(w.red.wl - w.blue!.wl).toBeCloseTo(w.fwhm, 12);
  });

  it('no blue-side crossing: 2 × the red half width, labelled "red-hwhm" (2×HWHM)', () => {
    // Peak at 520 nm (red half width 40 nm); toward the UV it only falls to 0.8 of the peak.
    const y = gaussian(520, 80).map((v, i) => ((wl[i] as number) < 520 ? Math.max(v, 0.8) : v));
    const r = analyzeSpectrum(wl, y, AGAU);
    if (r.kind !== 'peak') throw new Error('no peak');
    expect(r.width.method).toBe('red-hwhm');
    expect(r.width.blue).toBeNull();
    expect(r.width.baseline.kind).toBe('flat');
    expect(r.width.fwhm).toBeCloseTo(80, 0);
  });

  it('a spectrum with no peak gives "no-peak", not a value', () => {
    // Rises monotonically toward the UV, like Pt.
    const y = wl.map((x) => Math.exp(-(x - 200) / 150));
    expect(analyzeSpectrum(wl, y, { rangeMin: 200, rangeMax: 800, peakSearchMin: 350 })).toEqual({ kind: 'no-peak' });
    expect(analyzeSpectrum(wl, new Float64Array(wl.length), AGAU)).toEqual({ kind: 'no-peak' });
  });

  it('a maximum smaller than minProminence is not a peak', () => {
    const y = gaussian(500, 60).map((v) => 0.004 * v);
    expect(analyzeSpectrum(wl, y, { ...AGAU, minProminence: 0.01 }).kind).toBe('no-peak');
    expect(analyzeSpectrum(wl, y, AGAU).kind).toBe('peak');
  });

  it('rejects mismatched arrays and a peak outside the range', () => {
    const y = gaussian(500, 60);
    const p = locatePeak(wl, y, 350, 800)!;
    expect(() => paperFwhm(wl, new Float64Array(3), p, 300, 800)).toThrow(RangeError);
    expect(() => paperFwhm(wl, y, p, 600, 800)).toThrow(RangeError);
  });

  it('valueAt and maxAbsorbance', () => {
    const y = wl.map((x) => x / 100);
    expect(valueAt(wl, y, 450.5)).toBeCloseTo(4.505, 12);
    expect(maxAbsorbance(wl, y, 300, 800)).toBeCloseTo(8, 12);
  });
});

describe('simulated aliquots', () => {
  const MIN = 60;
  it('the default silver aliquot at 30 min: λmax ≈ 400 nm, FWHM ≈ 87 nm (the calibration target)', () => {
    const s = simulate(defaultSimParams('ag-nabh4'));
    const sp = getSpectrumAt(s, 30 * MIN, vialView(s));
    const r = analyzeSpectrum(sp.wl, sp.absorbance, AGAU);
    if (r.kind !== 'peak') throw new Error('no peak');
    expect(Math.abs(r.lambdaMax - 400)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.width.fwhm - 87)).toBeLessThanOrEqual(1.5);
    expect(r.width.method).toBe('full');
    expect(AG_MODEL.broadeningFinal.source).toContain('baseline method');
  });

  it('the silver peak narrows from 5 to 30 min', () => {
    const s = simulate(defaultSimParams('ag-nabh4'));
    const f = [5, 15, 30].map((m) => {
      const sp = getSpectrumAt(s, m * MIN, vialView(s));
      const r = analyzeSpectrum(sp.wl, sp.absorbance, AGAU);
      return r.kind === 'peak' ? r.width.fwhm : NaN;
    });
    expect(f[0]!).toBeGreaterThan(f[1]!);
    expect(f[1]!).toBeGreaterThan(f[2]!);
  });

  it('platinum has no plasmon peak in the visible range', () => {
    const s = simulate(defaultSimParams('pt-nabh4'));
    const sp = getSpectrumAt(s, 30 * MIN, vialView(s));
    const r = UVVIS.range.Pt;
    expect(analyzeSpectrum(sp.wl, sp.absorbance, { rangeMin: r.min, rangeMax: r.max, peakSearchMin: 350 }).kind).toBe(
      'no-peak',
    );
  });

  it('with noise and smoothing the silver result stays close to the clean one', () => {
    const s = simulate(defaultSimParams('ag-nabh4'));
    const sp = getSpectrumAt(s, 30 * MIN, vialView(s));
    const noisy = addInstrumentNoise(sp.wl, sp.absorbance, { sigma: 0.002, drift: 0.003, seed: hashSeed('a1') });
    const smooth = savitzkyGolay(noisy, UVVIS.noise.smoothHalfWindow.value);
    const r = analyzeSpectrum(sp.wl, smooth, { ...AGAU, minProminence: 0.01 });
    if (r.kind !== 'peak') throw new Error('no peak');
    expect(Math.abs(r.lambdaMax - 400)).toBeLessThan(3);
    expect(Math.abs(r.width.fwhm - 87)).toBeLessThan(8);
  });
});

describe('instrument noise', () => {
  it('is repeatable for a seed and differs between seeds', () => {
    const y = gaussian(400, 80);
    const a = addInstrumentNoise(wl, y, { sigma: 0.002, drift: 0.003, seed: 7 });
    const b = addInstrumentNoise(wl, y, { sigma: 0.002, drift: 0.003, seed: 7 });
    const c = addInstrumentNoise(wl, y, { sigma: 0.002, drift: 0.003, seed: 8 });
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it('has σ ≈ 0.002 without drift', () => {
    const zero = new Float64Array(20000);
    const x = Float64Array.from({ length: 20000 }, (_, i) => i);
    const n = addInstrumentNoise(x, zero, { sigma: 0.002, drift: 0, seed: 3 });
    const mean = n.reduce((s, v) => s + v, 0) / n.length;
    const sd = Math.sqrt(n.reduce((s, v) => s + (v - mean) ** 2, 0) / n.length);
    expect(Math.abs(mean)).toBeLessThan(1e-4);
    expect(sd).toBeCloseTo(0.002, 4);
  });

  it('drift stays within ±2 × drift', () => {
    const n = addInstrumentNoise(wl, new Float64Array(wl.length), { sigma: 0, drift: 0.003, seed: 11 });
    for (const v of n) expect(Math.abs(v)).toBeLessThanOrEqual(0.006 + 1e-12);
  });

  it('mulberry32 is uniform in [0, 1) and hashSeed is stable', () => {
    const r = mulberry32(1);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
  });

  it('Savitzky–Golay keeps a quadratic unchanged', () => {
    const y = Float64Array.from({ length: 50 }, (_, i) => 0.3 * i * i - 2 * i + 1);
    const s = savitzkyGolay(y, 5);
    for (let i = 0; i < y.length; i++) expect(s[i]).toBeCloseTo(y[i]!, 9);
  });
});

describe('size from the spectrum', () => {
  it('Haiss, peak position: λspr = 531.2 nm → d = 50 ± 0.5 nm, inside its validity range', () => {
    const e = haissFromPeak(531.2);
    expect(Math.abs(e.d! - 50)).toBeLessThanOrEqual(0.5);
    expect(e.outside).toBe(false);
  });

  it('Haiss, peak position: a 13 nm colloid (λspr ≈ 520 nm) falls outside d > 25 nm', () => {
    const e = haissFromPeak(520);
    expect(e.outside).toBe(true);
    expect(haissFromPeak(510).d).toBeNull();
  });

  it('Haiss, absorbance ratio: d = exp(3·A_spr/A450 − 2.2)', () => {
    const e = haissFromRatio(1.6, 1);
    expect(e.d!).toBeCloseTo(Math.exp(3 * 1.6 - 2.2), 10);
    expect(e.outside).toBe(false);
    expect(haissFromRatio(1, 0).d).toBeNull();
  });

  it('Mie table inversion recovers a gold diameter', () => {
    const table = buildPeakTable('Au', { dampingA: 1, nLocal: 1.333 }, [10, 20, 30, 40, 50, 60, 70, 80], 450);
    expect(table.lambdaMax.every((l, i) => i === 0 || l >= table.lambdaMax[i - 1]!)).toBe(true);
    const l50 = table.lambdaMax[4]!;
    const e = diameterFromPeak(table, l50);
    expect(e.d!).toBeCloseTo(50, 6);
    expect(diameterFromPeak(table, 900).d).toBeNull();
    expect(diameterFromPeak(table, 900).outside).toBe(true);
  });

  it('a non-monotonic table: the rising branch is used, and every compatible diameter is reported', () => {
    // λmax falls from 2 to 10 nm (damping), then rises.
    const table = { diameters: [2, 6, 10, 14, 18, 30], lambdaMax: [416, 404, 400.4, 400.8, 402, 410] };
    const e = diameterFromPeak(table, 401.4, 1);
    expect(e.d!).toBeCloseTo(14 + (0.6 / 1.2) * 4, 9);
    expect(e.compatible).toEqual([10, 18]);
    // Just below the minimum: d at the minimum.
    expect(diameterFromPeak(table, 400, 1).d).toBe(10);
    expect(diameterFromPeak(table, 398, 1).d).toBeNull();
  });

  it('silver at 30 min: the Mie table gives a diameter near the model value of 10 nm', () => {
    const table = buildPeakTable('Ag', { dampingA: AG_MODEL.dampingA.value, nLocal: AG_MODEL.nLocal.value }, [4, 6, 8, 10, 12, 15, 20], 350);
    const e = diameterFromPeak(table, 400.0, UVVIS.sizeTable.tolerance.value);
    expect(e.d).not.toBeNull();
    expect(e.d!).toBeGreaterThan(5);
    expect(e.d!).toBeLessThan(15);
    expect(e.compatible![0]).toBeLessThan(e.compatible![1]);
  });
});
