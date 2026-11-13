import { describe, expect, it } from 'vitest';
import { METALS } from '../../../data/metals';
import {
  atomsPerParticle,
  lognormalBins,
  meanParticleVolumeNm3,
  MIN_BINS,
  particleNumberDensity,
} from '../distribution';

describe('atomsPerParticle', () => {
  it('Ag, 10 nm ≈ 30,700 atoms (±1%)', () => {
    expect(Math.abs(atomsPerParticle(METALS.Ag, 10) / 30_700 - 1)).toBeLessThan(0.01);
  });

  it('scales with d³', () => {
    expect(atomsPerParticle(METALS.Au, 20) / atomsPerParticle(METALS.Au, 10)).toBeCloseTo(8, 10);
  });
});

describe('lognormalBins', () => {
  it('uses at least 40 bins spanning d·σg⁻³ to d·σg³, with weights summing to 1', () => {
    const b = lognormalBins(15, 1.2, 10);
    expect(b.diameters.length).toBeGreaterThanOrEqual(MIN_BINS);
    expect(b.weights.reduce((s, w) => s + w, 0)).toBeCloseTo(1, 12);
    expect(b.diameters[0]!).toBeGreaterThan(15 / 1.2 ** 3);
    expect(b.diameters[b.diameters.length - 1]!).toBeLessThan(15 * 1.2 ** 3);
  });

  it('is symmetric in ln d around the median', () => {
    const b = lognormalBins(10, 1.3);
    const n = b.diameters.length;
    expect(b.diameters[0]! * b.diameters[n - 1]!).toBeCloseTo(100, 8);
    expect(b.weights[0]).toBeCloseTo(b.weights[n - 1]!, 12);
  });

  it('collapses to a single size for σg = 1', () => {
    expect(lognormalBins(12, 1)).toEqual({ diameters: [12], weights: [1] });
  });

  it('gives the analytic lognormal mean volume (π/6)·d³·exp(4.5 ln²σg) within 1%', () => {
    const d = 15;
    const s = 1.25;
    const analytic = (Math.PI / 6) * d ** 3 * Math.exp(4.5 * Math.log(s) ** 2);
    expect(Math.abs(meanParticleVolumeNm3(lognormalBins(d, s)) / analytic - 1)).toBeLessThan(0.01);
  });

  it('rejects σg < 1', () => {
    expect(() => lognormalBins(10, 0.9)).toThrow(RangeError);
  });
});

describe('particleNumberDensity', () => {
  const ag = METALS.Ag;

  it('conserves mass: particles × mean particle mass = metal mass', () => {
    const bins = lognormalBins(10, 1.2);
    const mol = 1.2e-4;
    const volumeL = 0.225;
    const perCm3 = particleNumberDensity(ag, mol, volumeL, bins);
    const particles = perCm3 * volumeL * 1000;
    const massG = particles * ag.density.value * meanParticleVolumeNm3(bins) * 1e-21;
    expect(massG / (mol * ag.molarMass.value)).toBeCloseTo(1, 10);
  });

  it('uses the mean volume, not the volume at the median diameter', () => {
    const mono = particleNumberDensity(ag, 1e-3, 1, lognormalBins(10, 1));
    const broad = particleNumberDensity(ag, 1e-3, 1, lognormalBins(10, 1.4));
    // A broad distribution has a larger mean volume, so fewer particles.
    expect(broad).toBeLessThan(mono);
  });

  it('matches atomsPerParticle for a monodisperse colloid', () => {
    const perCm3 = particleNumberDensity(ag, 1e-3, 1, lognormalBins(10, 1));
    const expected = (1e-3 * 6.02214076e23) / atomsPerParticle(ag, 10) / 1000;
    expect(perCm3 / expected).toBeCloseTo(1, 10);
  });
});
