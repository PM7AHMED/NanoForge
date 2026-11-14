import { describe, expect, it } from 'vitest';
import { TYNDALL, VIEWS } from '../../../data/synthesis';
import {
  addNaCl,
  defaultSimParams,
  flaskView,
  getColorAt,
  getScatteringAt,
  getSpectrumAt,
  reactorFrameAt,
  reactorFrames,
  simulate,
  vialView,
} from '../index';

const SPARK = { min: 300, max: 900, step: 5 };

describe('reactor frames', () => {
  // Platinum: the cheapest run (no energy-space broadening), enough for the bookkeeping checks.
  const sim = simulate(defaultSimParams('pt-nabh4'));
  const all = reactorFrames(sim, SPARK);

  it('cover every 5 s sample from fromT', () => {
    expect(all).toHaveLength(sim.points.length);
    const late = reactorFrames(sim, SPARK, 600);
    expect(late[0]?.t).toBe(600);
    expect(late).toHaveLength(sim.points.filter((p) => p.t >= 600).length);
  });

  it('give the same colours as getColorAt for the flask and the vial', () => {
    const p = sim.points[24];
    if (!p) throw new Error('no point');
    const f = reactorFrameAt(sim, p, SPARK);
    expect(f.flaskHex).toBe(getColorAt(sim, p.t, flaskView()).hex);
    expect(f.vialHex).toBe(getColorAt(sim, p.t, vialView(sim)).hex);
  });

  it('give a sparkline of the diluted 1 cm spectrum on the grid', () => {
    const p = sim.points[sim.points.length - 1];
    if (!p) throw new Error('no point');
    const f = reactorFrameAt(sim, p, SPARK);
    expect(f.spark).toHaveLength(121);
    const spec = getSpectrumAt(sim, p.t, vialView(sim));
    // 400 nm is index 20 on the spark grid and 200 on the engine grid.
    expect(f.spark[20]).toBeCloseTo(spec.absorbance[200] as number, 9);
  });

  it('start clear and turn darker as the metal forms', () => {
    const first = all[0];
    const last = all[all.length - 1];
    if (!first || !last) throw new Error('no frames');
    expect(first.flaskHex).toBe('#ffffff');
    expect(first.meanAbsorbance).toBeCloseTo(0, 6);
    expect(last.meanAbsorbance).toBeGreaterThan(0.3);
    expect(last.lab.L).toBeLessThan(first.lab.L - 25);
    // The flask view's path is VIEWS.flaskPath.
    expect(VIEWS.flaskPath.value).toBe(3);
  });
});

describe('light scattering at 532 nm (Tyndall)', () => {
  const lambda = TYNDALL.laserWavelength.value;

  it('is zero before any particles form', () => {
    const s = getScatteringAt(simulate(defaultSimParams('ag-nabh4')), 0, lambda);
    expect(s.mu).toBe(0);
    expect(s.particlesPerCm3).toBe(0);
  });

  it('is N·C_sca for isolated particles', () => {
    const sim = simulate(defaultSimParams('au-turkevich'));
    const s = getScatteringAt(sim, 1800, lambda);
    expect(s.muAggregates).toBeCloseTo(0, 9);
    expect(s.mu / (s.particlesPerCm3 * s.cScaCm2)).toBeCloseTo(1, 9);
    expect(s.cScaCm2).toBeGreaterThan(0);
  });

  it('is far weaker for tiny Pt particles than for gold', () => {
    const pt = getScatteringAt(simulate(defaultSimParams('pt-nabh4')), 1800, lambda);
    const au = getScatteringAt(simulate(defaultSimParams('au-turkevich')), 1800, lambda);
    expect(pt.mu).toBeGreaterThan(0);
    expect(au.mu / pt.mu).toBeGreaterThan(100);
  });

  it('grows strongly once salt aggregates the colloid', () => {
    const params = { ...defaultSimParams('ag-nabh4'), durationS: 2400 };
    const clean = getScatteringAt(simulate(params), 900, lambda);
    const salted = getScatteringAt(simulate(params, [addNaCl(0.1, 600)]), 900, lambda);
    expect(salted.muAggregates).toBeGreaterThan(0);
    expect(salted.mu).toBeGreaterThan(10 * clean.mu);
  });
});
