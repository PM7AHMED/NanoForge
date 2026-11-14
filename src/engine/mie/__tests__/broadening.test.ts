import { describe, expect, it } from 'vitest';
import { broadenInEnergy } from '../broadening';
import { WAVELENGTHS_NM } from '../grid';
import { findLambdaMax, peakFwhm } from '../peaks';

const HC = 1239.84198;

/** Gaussian in photon energy centred at e0 (eV) with FWHM w (eV), sampled on the wavelength grid. */
function gaussianInEnergy(e0: number, w: number): Float64Array {
  const sd = w / (2 * Math.sqrt(2 * Math.LN2));
  return Float64Array.from(WAVELENGTHS_NM, (wl) => Math.exp(-0.5 * ((HC / wl - e0) / sd) ** 2));
}

/** FWHM in eV of a peak on the wavelength grid. */
function fwhmEv(y: Float64Array): number {
  const p = findLambdaMax(WAVELENGTHS_NM, y, 200, 900)!;
  const half = p.value / 2;
  const cross: number[] = [];
  for (let i = 1; i < y.length; i++) {
    const a = y[i - 1]! - half;
    const b = y[i]! - half;
    if (a * b < 0) {
      const wl = WAVELENGTHS_NM[i - 1]! + a / (a - b);
      cross.push(HC / wl);
    }
  }
  return Math.abs(cross[0]! - cross[1]!);
}

describe('peakFwhm', () => {
  it('measures a Gaussian in wavelength', () => {
    const sd = 20;
    const y = Float64Array.from(WAVELENGTHS_NM, (wl) => Math.exp(-0.5 * ((wl - 500) / sd) ** 2));
    const p = findLambdaMax(WAVELENGTHS_NM, y)!;
    expect(peakFwhm(WAVELENGTHS_NM, y, p.index)!).toBeCloseTo(2 * Math.sqrt(2 * Math.LN2) * sd, 1);
  });

  it('is null when the curve never falls to half height on one side', () => {
    const y = Float64Array.from(WAVELENGTHS_NM, (wl) => (wl < 500 ? 1 : Math.exp(-(wl - 500) / 30)));
    expect(peakFwhm(WAVELENGTHS_NM, y, 300)).toBeNull();
  });
});

describe('broadenInEnergy', () => {
  it('returns an unchanged copy for zero width', () => {
    const y = gaussianInEnergy(3, 0.2);
    const out = broadenInEnergy(WAVELENGTHS_NM, y, 0);
    expect(out).not.toBe(y);
    expect(Array.from(out)).toEqual(Array.from(y));
  });

  it('adds widths in quadrature for a Gaussian in energy, and keeps the centre', () => {
    const y = gaussianInEnergy(3.1, 0.3);
    const out = broadenInEnergy(WAVELENGTHS_NM, y, 0.4);
    expect(fwhmEv(out)).toBeCloseTo(Math.hypot(0.3, 0.4), 2);
    const centre = HC / findLambdaMax(WAVELENGTHS_NM, out, 200, 900)!.wl;
    expect(centre).toBeCloseTo(3.1, 2);
  });

  it('conserves the area in energy away from the grid edges', () => {
    const y = gaussianInEnergy(2.5, 0.25);
    const out = broadenInEnergy(WAVELENGTHS_NM, y, 0.3);
    const area = (v: Float64Array) => {
      let s = 0;
      for (let i = 1; i < v.length; i++) {
        s += 0.5 * (v[i]! + v[i - 1]!) * Math.abs(HC / WAVELENGTHS_NM[i]! - HC / WAVELENGTHS_NM[i - 1]!);
      }
      return s;
    };
    expect(area(out) / area(y)).toBeCloseTo(1, 2);
  });
});
