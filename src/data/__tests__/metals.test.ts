import { describe, expect, it } from 'vitest';
import { d111, METAL_IDS, METALS, nearestNeighbour } from '../metals';

describe('metals', () => {
  it('holds the three metals with the reference constants', () => {
    expect(METAL_IDS).toEqual(['Ag', 'Au', 'Pt']);
    expect(METALS.Ag.molarMass.value).toBe(107.87);
    expect(METALS.Ag.density.value).toBe(10.49);
    expect(METALS.Ag.latticeParameter.value).toBe(0.4086);
    expect(METALS.Au.molarMass.value).toBe(196.97);
    expect(METALS.Au.density.value).toBe(19.32);
    expect(METALS.Au.latticeParameter.value).toBe(0.4078);
    expect(METALS.Pt.molarMass.value).toBe(195.08);
    expect(METALS.Pt.density.value).toBe(21.45);
    expect(METALS.Pt.latticeParameter.value).toBe(0.3924);
  });

  it('nearestNeighbour(Ag) = 0.289 nm (±0.001)', () => {
    expect(Math.abs(nearestNeighbour(METALS.Ag) - 0.289)).toBeLessThanOrEqual(0.001);
  });

  it('d111(Pt) = 0.227 nm (±0.001)', () => {
    expect(Math.abs(d111(METALS.Pt) - 0.227)).toBeLessThanOrEqual(0.001);
  });

  it('derives both distances from the lattice parameter', () => {
    for (const id of METAL_IDS) {
      const metal = METALS[id];
      const a = metal.latticeParameter.value;
      expect(nearestNeighbour(metal) * Math.SQRT2).toBeCloseTo(a, 12);
      expect(d111(metal) * Math.sqrt(3)).toBeCloseTo(a, 12);
    }
  });
});
