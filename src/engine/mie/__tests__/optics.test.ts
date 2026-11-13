import { describe, expect, it } from 'vitest';
import { OPTICAL_DATA } from '../../../data/optical';
import { METAL_IDS } from '../../../data/metals';
import { particleEpsilon, epsilonFromNk, sizeDampingEv } from '../dielectric';
import { WAVELENGTHS_NM } from '../grid';
import { pchip } from '../interpolate';
import { nkOnGrid } from '../opticalConstants';

describe('optical data files', () => {
  it.each(METAL_IDS)('%s: records reference, source URL, commit and download date', (id) => {
    const d = OPTICAL_DATA[id];
    expect(d.metal).toBe(id);
    expect(d.reference.length).toBeGreaterThan(20);
    expect(d.sourceUrl).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/polyanskiy\/refractiveindex\.info-database\/[0-9a-f]{40}\//,
    );
    expect(d.sourceUrl).toContain(d.commit);
    expect(d.downloadedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(d.data[0]!.wl_nm).toBeLessThanOrEqual(200);
    expect(d.data[d.data.length - 1]!.wl_nm).toBeGreaterThanOrEqual(900);
  });

  it('uses the requested references', () => {
    expect(OPTICAL_DATA.Ag.reference).toContain('Johnson and R. W. Christy');
    expect(OPTICAL_DATA.Au.reference).toContain('Johnson and R. W. Christy');
    expect(OPTICAL_DATA.Pt.reference).toContain('Werner');
    expect(OPTICAL_DATA.Pt.reference).toContain('2009');
  });
});

describe('interpolation onto the 200–900 nm grid', () => {
  it('has 701 points at 1 nm steps', () => {
    expect(WAVELENGTHS_NM.length).toBe(701);
    expect(WAVELENGTHS_NM[0]).toBe(200);
    expect(WAVELENGTHS_NM[700]).toBe(900);
  });

  it('passes through the data points and never overshoots between them', () => {
    const xs = [0, 1, 2, 3, 4];
    const ys = [0, 0, 1, 1, 1];
    const at = Array.from({ length: 41 }, (_, i) => i / 10);
    const out = pchip(xs, ys, at);
    expect(out[10]).toBeCloseTo(0, 12);
    expect(out[20]).toBeCloseTo(1, 12);
    for (const v of out) {
      expect(v).toBeGreaterThanOrEqual(-1e-12);
      expect(v).toBeLessThanOrEqual(1 + 1e-12);
    }
  });

  it.each(METAL_IDS)('%s: matches the tabulated n, k at a data point inside the grid', (id) => {
    const grid = nkOnGrid(id);
    const row = OPTICAL_DATA[id].data.find((r) => Number.isInteger(r.wl_nm) && r.wl_nm > 200 && r.wl_nm < 900);
    if (!row) return; // no data point falls exactly on the integer grid
    const i = WAVELENGTHS_NM.indexOf(row.wl_nm);
    expect(grid.n[i]).toBeCloseTo(row.n, 10);
    expect(grid.k[i]).toBeCloseTo(row.k, 10);
  });
});

describe('size-corrected dielectric function', () => {
  const i520 = WAVELENGTHS_NM.indexOf(520);

  it('tends to the bulk value for large particles', () => {
    const grid = nkOnGrid('Au');
    const bulk = epsilonFromNk(grid.n[i520]!, grid.k[i520]!);
    const big = particleEpsilon('Au', i520, 1e6, 1);
    expect(big.re).toBeCloseTo(bulk.re, 4);
    expect(big.im).toBeCloseTo(bulk.im, 4);
  });

  it('adds damping (larger Im ε) as the particle shrinks or A grows', () => {
    const r10 = particleEpsilon('Ag', 200, 10, 1).im;
    const r2 = particleEpsilon('Ag', 200, 2, 1).im;
    const r2a3 = particleEpsilon('Ag', 200, 2, 3).im;
    expect(r2).toBeGreaterThan(r10);
    expect(r2a3).toBeGreaterThan(r2);
  });

  it('computes γ(r) = γ_bulk + A·ħvF/r', () => {
    // ħ·vF/r for Au, r = 5 nm: 6.582e-16 eV·s × 1.40e6 m/s / 5e-9 m = 0.1843 eV
    expect(sizeDampingEv('Au', 5, 1)).toBeCloseTo(0.072 + 0.18430, 4);
    expect(sizeDampingEv('Au', 5, 0)).toBeCloseTo(0.072, 12);
  });

  it('leaves Pt uncorrected', () => {
    const grid = nkOnGrid('Pt');
    const bulk = epsilonFromNk(grid.n[i520]!, grid.k[i520]!);
    expect(particleEpsilon('Pt', i520, 1, 3)).toEqual(bulk);
  });
});
