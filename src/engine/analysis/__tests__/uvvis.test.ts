import { describe, expect, it } from 'vitest';
import { AG_MODEL } from '../../../data/synthesis';
import { UVVIS } from '../../../data/uvvis';
import { broadenInEnergy } from '../../mie/broadening';
import { WAVELENGTHS_NM } from '../../mie/grid';
import { spectrum } from '../../mie/spectrum';
import { defaultSimParams, getSpectrumAt, simulate, stateAt, vialView } from '../../synthesis';
import { addInstrumentNoise, hashSeed, mulberry32, savitzkyGolay } from '../instrument';
import { buildPeakTable, diameterFromPeak, dipolePeak, haissFromPeak, haissFromRatio, type TableOptics } from '../sizeEstimate';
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

  it('a hand-made non-monotonic table: the two branches are handled apart', () => {
    // λmax falls from 2 to 10 nm (surface damping), then rises.
    const table = { diameters: [2, 6, 10, 14, 18, 30], lambdaMax: [416, 404, 400.4, 400.8, 402, 410] };
    const e = diameterFromPeak(table, 405, 1);
    expect(e.nearMinimum).toBe(false);
    expect(e.d!).toBeCloseTo(18 + (3 / 8) * 12, 9);
    expect(e.compatible![0]).toBeCloseTo(21, 9);
    expect(e.compatible![1]).toBeCloseTo(24, 9);
    // The falling branch also reaches 404–406 nm, between 5.33 and 6 nm.
    expect(e.alternative![0]).toBeCloseTo(2 + (10 / 12) * 4, 9);
    expect(e.alternative![1]).toBeCloseTo(6, 9);
    // Within the tolerance of the minimum: d* (parabola vertex), compatible across both branches.
    const m = diameterFromPeak(table, 400.9, 1);
    expect(m.nearMinimum).toBe(true);
    expect(m.d!).toBeCloseTo(11.6, 9);
    expect(m.compatible![0]).toBeCloseTo(6 + (2.1 / 3.6) * 4, 9);
    expect(m.compatible![1]).toBeCloseTo(14 + (1.1 / 1.2) * 4, 9);
    expect(diameterFromPeak(table, 398, 1).d).toBeNull();
    expect(diameterFromPeak(table, 500, 1).d).toBeNull();
    expect(diameterFromPeak(table, 500, 1).outside).toBe(true);
  });

  it('the dipole is the longest-wavelength maximum, not the highest one', () => {
    const y = wl.map((x, i) => 1.0 * lorentzian(400, 40)[i]! + 0.4 * lorentzian(520, 80)[i]! + 0 * x);
    expect(Math.abs(dipolePeak(wl, y, 350) - 520)).toBeLessThan(1.5);
    expect(dipolePeak(wl, wl.map((x) => 1 / x), 350)).toBeNaN();
  });
});

/**
 * Mie inversion with the sample's own optics. Each table covers the page's
 * range (UVVIS.sizeTable), where silver above ≈ 60 nm also has a quadrupole peak.
 */
describe('size from the peak position, Mie table with the sample optics', () => {
  const range = (metal: 'Ag' | 'Au') => {
    const r = UVVIS.sizeTable[metal];
    return Array.from({ length: r.max - r.min + 1 }, (_, i) => r.min + i);
  };
  const ag = simulate(defaultSimParams('ag-nabh4'));
  const au = simulate(defaultSimParams('au-turkevich'));
  const agOptics = { ...ag.optics, broadeningEv: stateAt(ag, 30 * 60).broadeningEv };
  const auOptics = { ...au.optics, broadeningEv: 0 };
  const agTable = buildPeakTable('Ag', agOptics, range('Ag'), UVVIS.peakSearchMin.value);
  const auTable = buildPeakTable('Au', auOptics, range('Au'), UVVIS.peakSearchMin.value);
  const tol = UVVIS.sizeTable.tolerance.value;

  /** λmax read with the paper method from a monodisperse spectrum with the same optics. */
  const readMono = (metal: 'Ag' | 'Au', optics: TableOptics, d: number) => {
    const s = spectrum({ metal, dMedian: d, sigmaG: 1, metalMolPerL: 1e-4, pathCm: 1, dilutionFactor: 1, dampingA: optics.dampingA, nLocal: optics.nLocal });
    const y = optics.broadeningEv > 0 ? broadenInEnergy(WAVELENGTHS_NM, s.absorbance, optics.broadeningEv) : s.absorbance;
    const a = analyzeSpectrum(wl, y, AGAU);
    if (a.kind !== 'peak') throw new Error('no peak');
    return a.lambdaMax;
  };

  it('the silver dipole rises steadily after its minimum (no jump to the quadrupole)', () => {
    const l = agTable.lambdaMax;
    const iMin = l.indexOf(Math.min(...l));
    for (let i = iMin + 1; i < l.length; i++) expect(l[i]!).toBeGreaterThan(l[i - 1]!);
    expect(l.at(-1)!).toBeGreaterThan(480);
  });

  it('the default silver aliquot at 30 min inverts to ≈ 10 nm (± 2)', () => {
    const a = analyzeSpectrum(wl, getSpectrumAt(ag, 30 * 60, vialView(ag)).absorbance, AGAU);
    if (a.kind !== 'peak') throw new Error('no peak');
    const e = diameterFromPeak(agTable, a.lambdaMax, tol);
    expect(Math.abs(e.d! - 10)).toBeLessThanOrEqual(2);
    // Near the bluest peak of the table: the reading cannot pin the size down.
    expect(e.nearMinimum).toBe(true);
    expect(e.compatible![0]).toBeLessThan(10);
    expect(e.compatible![1]).toBeGreaterThan(10);
  });

  it('407.7 nm in silver no longer matches "26 to 99 nm"', () => {
    const e = diameterFromPeak(agTable, 407.7, tol);
    expect(e.d!).toBeGreaterThan(24);
    expect(e.d!).toBeLessThan(30);
    expect(e.compatible![1]).toBeLessThan(32);
  });

  for (const [metal, optics, sizes] of [
    ['Ag', agOptics, [20, 40, 60]],
    ['Au', auOptics, [40, 80]],
  ] as const) {
    for (const d of sizes) {
      it(`${metal}: a monodisperse ${d} nm spectrum inverts to ${d} nm ± 10 %, compatible range within ± 15 %`, () => {
        const e = diameterFromPeak(metal === 'Ag' ? agTable : auTable, readMono(metal, optics, d), tol);
        expect(e.nearMinimum).toBe(false);
        expect(Math.abs(e.d! - d) / d).toBeLessThanOrEqual(0.1);
        expect(e.compatible![0]).toBeGreaterThanOrEqual(0.85 * d);
        expect(e.compatible![1]).toBeLessThanOrEqual(1.15 * d);
      });
    }
  }

  it('Au: a monodisperse 15 nm spectrum sits on the flat bottom of λmax(d), so only a range is reported', () => {
    // λmax(d) of gold changes by < 0.2 nm between 8 and 20 nm: the position cannot give 15 ± 10 %.
    const e = diameterFromPeak(auTable, readMono('Au', auOptics, 15), tol);
    expect(e.nearMinimum).toBe(true);
    expect(e.compatible![0]).toBeLessThan(15);
    expect(e.compatible![1]).toBeGreaterThan(15);
    expect(e.compatible![1] - e.compatible![0]).toBeGreaterThan(10);
  });

});
