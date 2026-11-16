import { describe, expect, it } from 'vitest';
import { logTicks } from '../../../components/chart/scale';
import { SERIES_IDS_BY_EXPERIMENT, SERIES_VARIABLES } from '../../../data/compare';
import { EXPERIMENT_IDS } from '../../../data/experiments';
import { metalsAtSize, summarizeRun } from '../../../engine/compare';
import { defaultSimParams } from '../../../engine/synthesis';
import {
  defaultSetup,
  defaultsCsv,
  formatVariable,
  fromShown,
  metalsCsv,
  normalized,
  outcomeOf,
  seriesCsv,
  setupProblem,
  toShown,
  variableDomain,
} from '../compareModel';

describe('series setup', () => {
  it('offers two variables per experiment, each with valid defaults', () => {
    for (const id of EXPERIMENT_IDS) {
      expect(SERIES_IDS_BY_EXPERIMENT[id]).toHaveLength(2);
      for (const v of SERIES_IDS_BY_EXPERIMENT[id]) {
        expect(SERIES_VARIABLES[v].experimentId).toBe(id);
        expect(setupProblem(defaultSetup(v))).toBeNull();
      }
    }
  });

  it('rejects equal ends, values outside the limits and log spacing through zero', () => {
    const s = defaultSetup('au-citrate-ratio');
    expect(setupProblem({ ...s, end: s.start })).not.toBeNull();
    expect(setupProblem({ ...s, end: 1000 })).not.toBeNull();
    const t = defaultSetup('ag-nabh4-time');
    expect(setupProblem({ ...t, start: 0, spacing: 'log' })).not.toBeNull();
    expect(setupProblem({ ...t, start: 0, spacing: 'linear' })).toBeNull();
  });

  it('shows time in minutes and temperature in °C, ratios as they are', () => {
    const time = SERIES_VARIABLES['ag-nabh4-time'];
    expect(toShown(time, 90)).toBeCloseTo(1.5, 12);
    expect(fromShown(time, 1.5)).toBeCloseTo(90, 12);
    expect(formatVariable(time, 90)).toBe('1.5 min');
    expect(formatVariable(SERIES_VARIABLES['au-temperature'], 373.15)).toBe('100 °C');
    expect(formatVariable(SERIES_VARIABLES['au-citrate-ratio'], 0.43)).toBe('0.43');
  });

  it('pads the x domain in ratio for a log series', () => {
    const [a, b] = variableDomain(0.43, 3.88, 'log');
    expect(a).toBeLessThan(0.43);
    expect(b).toBeGreaterThan(3.88);
    expect(0.43 / a).toBeCloseTo(b / 3.88, 12);
  });
});

describe('reading a run', () => {
  const au = summarizeRun(defaultSimParams('au-turkevich'));
  const pt = summarizeRun(defaultSimParams('pt-nabh4'));

  it('normalises to 1 at the peak, or at the highest point without one', () => {
    const n = normalized(au);
    expect(n[Math.round(au.lambdaMax!) - au.rangeMin]).toBeCloseTo(1, 12);
    expect(Math.max(...normalized(pt))).toBeCloseTo(1, 12);
  });

  it('gives NaN for an outcome the run does not have', () => {
    expect(outcomeOf(pt, 'lambdaMax')).toBeNaN();
    expect(outcomeOf(au, 't95')).toBeCloseTo(au.t95! / 60, 12);
  });

  it('writes CSV with one row per run and Western digits', () => {
    const v = SERIES_VARIABLES['au-citrate-ratio'];
    const csv = seriesCsv(v, [3.88], [au]);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('lambda_max_nm');
    expect(lines[1]).toMatch(/^3\.8800,13\.00,/);
    expect(csv).not.toMatch(/[٠-٩]/);
    expect(defaultsCsv([au, pt]).trim().split('\n')).toHaveLength(3);
    const m = metalsCsv(metalsAtSize(20));
    expect(m).toContain('Pt,,#');
  });
});

describe('log axis ticks', () => {
  it('uses 1-2-5 per decade, filling in short ranges', () => {
    expect(logTicks(0.8, 25).ticks).toEqual([1, 2, 5, 10, 20]);
    expect(logTicks(0.41, 4.07).ticks).toEqual([0.5, 1, 2, 3]);
    expect(logTicks(0.41, 4.07).decimals).toEqual([1, 0, 0, 0]);
  });
});
