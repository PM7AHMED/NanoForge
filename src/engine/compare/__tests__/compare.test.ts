import { describe, expect, it } from 'vitest';
import { SERIES_VARIABLES, type SeriesVariableId } from '../../../data/compare';
import { EXPERIMENT_IDS } from '../../../data/experiments';
import { defaultSimParams } from '../../synthesis';
import { applyVariable, auSizeCurve, completionTime, frensPoints, metalsAtSize, seriesValues, summarizeRun, variableValue } from '..';

const series = (id: SeriesVariableId, start: number, end: number, n: number, spacing: 'linear' | 'log') => {
  const v = SERIES_VARIABLES[id];
  const base = defaultSimParams(v.experimentId);
  return seriesValues(start, end, n, spacing).map((x) => ({ x, run: summarizeRun(applyVariable(base, v, x)) }));
};

describe('series values', () => {
  it('spaces linearly and logarithmically, ending exactly on the end value', () => {
    expect(seriesValues(1, 5, 5, 'linear')).toEqual([1, 2, 3, 4, 5]);
    const log = seriesValues(0.43, 3.88, 6, 'log');
    expect(log[0]).toBeCloseTo(0.43, 12);
    expect(log[5]).toBe(3.88);
    for (let i = 1; i < 6; i++) expect(log[i]! / log[i - 1]!).toBeCloseTo((3.88 / 0.43) ** 0.2, 10);
    expect(() => seriesValues(0, 1, 4, 'log')).toThrow();
  });

  it('sets a ratio through the concentration and reads it back', () => {
    for (const v of Object.values(SERIES_VARIABLES)) {
      const base = defaultSimParams(v.experimentId);
      const p = applyVariable(base, v, v.end);
      expect(variableValue(p, v)).toBeCloseTo(v.end, 9);
      if (v.target.kind === 'ratio') {
        const id = v.target.reagentId;
        expect(p.reagents[id]!.volume).toBe(base.reagents[id]!.volume);
      }
    }
  });
});

describe('gold series against citrate ratio (Frens)', () => {
  const runs = series('au-citrate-ratio', 0.43, 3.88, 6, 'log');

  it('d and λmax fall monotonically', () => {
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i]!.run.dMedian).toBeLessThan(runs[i - 1]!.run.dMedian);
      expect(runs[i]!.run.lambdaMax!).toBeLessThan(runs[i - 1]!.run.lambdaMax!);
    }
  });

  it('the curve passes through the Frens points and the runs lie on it', () => {
    const pts = frensPoints();
    expect(pts).toHaveLength(6);
    for (const p of pts) {
      const c = auSizeCurve(p.ratio * 0.999, p.ratio * 1.001, 3);
      expect(c.y[1]! / p.diameter).toBeCloseTo(1, 2);
    }
    const curve = auSizeCurve(0.43, 3.88, 2);
    expect(runs[0]!.run.dMedian / curve.y[0]!).toBeCloseTo(1, 2);
    expect(runs[5]!.run.dMedian / curve.y[1]!).toBeCloseTo(1, 2);
    for (const r of runs) expect(r.run.X).toBeGreaterThan(0.999);
  });

  it('flags the ratio below the Frens table as outside the model', () => {
    expect(runs[0]!.run.outOfRange.map((n) => n.code)).toContain('au-ratio-outside-frens');
    expect(runs[5]!.run.outOfRange).toEqual([]);
  });
});

describe('t95', () => {
  it('interpolates the time X reaches 95 %', () => {
    const pts = [
      { t: 0, X: 0 },
      { t: 10, X: 0.9 },
      { t: 20, X: 1 },
    ];
    expect(completionTime({ points: pts as never }, 0.95)).toBeCloseTo(15, 9);
    expect(completionTime({ points: pts.slice(0, 2) as never }, 0.95)).toBeNull();
  });

  it('NaBH₄ finishes faster than citrate at the defaults, without heating', () => {
    const [ag, au, pt] = EXPERIMENT_IDS.map((id) => summarizeRun(defaultSimParams(id)));
    expect(ag!.t95!).toBeLessThan(au!.t95!);
    expect(pt!.t95!).toBeLessThan(au!.t95!);
  });

  it('Au slows down as the temperature drops', () => {
    const runs = series('au-temperature', 343.15, 373.15, 4, 'linear');
    const t = runs.map((r) => r.run.t95 ?? Infinity);
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeLessThan(t[i - 1]!);
  });
});

describe('metals at the same size', () => {
  it('20 nm: Ag near 400 nm, Au 518–524 nm, Pt without a peak', () => {
    const r = metalsAtSize(20);
    const by = Object.fromEntries(r.metals.map((m) => [m.metal, m]));
    expect(by.Ag!.lambdaMax!).toBeGreaterThan(385);
    expect(by.Ag!.lambdaMax!).toBeLessThan(410);
    expect(by.Au!.lambdaMax!).toBeGreaterThanOrEqual(518);
    expect(by.Au!.lambdaMax!).toBeLessThanOrEqual(524);
    expect(by.Pt!.lambdaMax).toBeNull();
    for (const m of r.metals) expect(Math.max(...m.normalized)).toBeCloseTo(1, 12);
  });
});

describe('speed', () => {
  it('runs a 6-run series well under 3 s', () => {
    const t0 = performance.now();
    series('ag-msa-ratio', 1, 8, 6, 'log');
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});
