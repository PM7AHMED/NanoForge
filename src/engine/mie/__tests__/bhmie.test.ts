import { describe, expect, it } from 'vitest';
import { bhmie, dipoleEfficiencies } from '../bhmie';
import { Complex } from '../complex';

describe('Complex', () => {
  it('does arithmetic', () => {
    const a = new Complex(1, 2);
    const b = new Complex(3, -4);
    expect(a.mul(b)).toEqual(new Complex(11, 2));
    const q = a.div(b);
    expect(q.mul(b).re).toBeCloseTo(1, 12);
    expect(q.mul(b).im).toBeCloseTo(2, 12);
    expect(new Complex(3, 4).abs()).toBe(5);
  });

  it('takes the principal square root with Im ≥ 0 for an absorbing ε', () => {
    const eps = new Complex(-10, 1.5); // metal-like
    const n = eps.sqrt();
    expect(n.im).toBeGreaterThan(0);
    expect(n.mul(n).re).toBeCloseTo(-10, 12);
    expect(n.mul(n).im).toBeCloseTo(1.5, 12);
    expect(new Complex(-4, 0).sqrt()).toEqual(new Complex(0, 2));
  });
});

describe('bhmie', () => {
  const cases: Array<[string, number, Complex]> = [
    ['Au-like, small', 0.3, new Complex(0.35, 2.4)],
    ['Ag-like, medium', 1.2, new Complex(0.1, 3.0)],
    ['Pt-like, large', 3.5, new Complex(1.6, 3.2)],
    ['dielectric, weakly absorbing', 5, new Complex(1.5, 0.01)],
  ];

  it.each(cases)('Qext = Qsca + Qabs to 1e-6 (%s)', (_, x, m) => {
    const q = bhmie(x, m);
    expect(Math.abs(q.qext - (q.qsca + q.qabs))).toBeLessThan(1e-6);
    expect(q.qabs).toBeGreaterThanOrEqual(0);
    expect(q.qsca).toBeGreaterThan(0);
  });

  it('conserves energy for a non-absorbing sphere (Qext from the forward amplitude equals Qsca)', () => {
    for (const x of [0.5, 2, 8, 20]) {
      const q = bhmie(x, new Complex(1.33, 0));
      expect(Math.abs(q.qext - q.qsca) / q.qext).toBeLessThan(1e-10);
    }
  });

  it('reproduces the Bohren & Huffman Appendix A example (m = 1.55, r = 0.525 µm, λ = 0.6328 µm)', () => {
    const x = (2 * Math.PI * 0.525) / 0.6328;
    const q = bhmie(x, new Complex(1.55, 0));
    expect(q.qext).toBeCloseTo(3.10543, 4);
    expect(q.qsca).toBeCloseTo(3.10543, 4);
  });

  it('uses nstop = x + 4x^(1/3) + 2 terms', () => {
    expect(bhmie(10, new Complex(1.5, 0.1)).nstop).toBe(Math.round(10 + 4 * Math.cbrt(10) + 2));
  });

  it.each([
    ['Au near the plasmon', new Complex(0.35, 2.4)],
    ['Ag near the plasmon', new Complex(0.05, 1.4)],
    ['Pt', new Complex(1.7, 3.0)],
  ])('at x = 0.01, Qabs matches the dipole approximation within 1%% (%s)', (_, m) => {
    const x = 0.01;
    const mie = bhmie(x, m);
    const dip = dipoleEfficiencies(x, m);
    expect(Math.abs(mie.qabs - dip.qabs) / dip.qabs).toBeLessThan(0.01);
  });

  it('rejects a non-positive size parameter', () => {
    expect(() => bhmie(0, new Complex(1.5, 0))).toThrow(RangeError);
  });
});
