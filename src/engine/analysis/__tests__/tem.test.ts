import { describe, expect, it } from 'vitest';
import { HRTEM_LEVEL, TEM, TEM_LEVELS } from '../../../data/tem';
import {
  atomsAcross,
  autoMeasure,
  chooseLevel,
  closestD111,
  clusteredShare,
  D111_NM,
  diametersCsv,
  fringeSpacing,
  generateSpecimen,
  histogram,
  lognormalFit,
  magnification,
  particleCount,
  renderTem,
  rulerLengthNm,
  scaleBar,
  sizeStats,
  specificSurfaceArea,
  surfaceAtomFraction,
  toImage,
  toSpecimen,
  viewFor,
  type TemSampleInput,
} from '../tem';

const sample = (over: Partial<TemSampleInput> = {}): TemSampleInput => ({
  id: 'run-a:aliquot-30',
  metal: 'Ag',
  dMedian: 10,
  sigmaG: 1.2,
  status: 'normal',
  aggFraction: 0,
  settledFraction: 0,
  ...over,
});

describe('TEM specimen', () => {
  it('d = 10 nm, σg = 1.2, 300 particles: the automatic analysis gives a median of 10 ± 0.5 nm', () => {
    const spec = generateSpecimen(sample(), { count: 300 });
    expect(spec.particles).toHaveLength(300);
    const m = autoMeasure(spec, viewFor(spec, 0));
    expect(m.diameters.length).toBeGreaterThan(250);
    expect(m.excludedAggregated).toBe(0);
    expect(m.diameters.length + m.excludedEdge).toBe(300);
    const st = sizeStats(m.diameters);
    expect(Math.abs(st.median - 10)).toBeLessThanOrEqual(0.5);
    // The fitted lognormal recovers σg too.
    expect(Math.abs(lognormalFit(m.diameters).sigmaG - 1.2)).toBeLessThan(0.04);
  });

  it('separate particles never overlap and keep the gap between them', () => {
    const spec = generateSpecimen(sample(), { count: 300 });
    const ps = spec.particles;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i]!;
        const b = ps[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.d / 2 + b.d / 2 + TEM.specimen.minGap.value - 1e-6);
      }
    }
  });

  it('the same aliquot gives the same specimen and the same image every time; another aliquot does not', () => {
    const a = generateSpecimen(sample());
    const b = generateSpecimen(sample());
    expect(b).toEqual(a);
    for (const level of TEM_LEVELS) {
      const view = viewFor(a, level);
      const img1 = renderTem(a, view, { size: 96, hrtem: level === HRTEM_LEVEL });
      const img2 = renderTem(b, viewFor(b, level), { size: 96, hrtem: level === HRTEM_LEVEL });
      expect(img2).toEqual(img1);
    }
    const other = generateSpecimen(sample({ id: 'run-a:aliquot-25' }));
    expect(renderTem(other, viewFor(other, 0), { size: 96, hrtem: false })).not.toEqual(renderTem(a, viewFor(a, 0), { size: 96, hrtem: false }));
  });

  it('an aggregating sample has touching clusters in proportion to aggFraction, left out of the analysis', () => {
    const spec = generateSpecimen(sample({ status: 'aggregating', aggFraction: 0.5 }), { count: 400 });
    const clustered = spec.particles.filter((p) => p.cluster >= 0);
    expect(clustered.length / spec.particles.length).toBeGreaterThan(0.4);
    expect(clustered.length / spec.particles.length).toBeLessThan(0.6);
    // Every cluster member touches another member.
    for (const p of clustered) {
      const touches = clustered.some((q) => q !== p && q.cluster === p.cluster && Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - (p.d + q.d) / 2) < 1e-6);
      expect(touches).toBe(true);
    }
    const m = autoMeasure(spec, viewFor(spec, 0));
    expect(m.excludedAggregated).toBeGreaterThan(0);
    expect(m.diameters.length + m.excludedAggregated + m.excludedEdge).toBe(spec.particles.length);
  });

  it('a normal colloid has no clusters even with a transient aggFraction; settled metal is not in the aliquot', () => {
    expect(clusteredShare({ status: 'normal', aggFraction: 0.3, settledFraction: 0 })).toBe(0);
    expect(clusteredShare({ status: 'precipitated', aggFraction: 0.2, settledFraction: 0.6 })).toBeCloseTo(0.5, 10);
  });

  it('the particle count follows the grid coverage and stays within the limit', () => {
    const n = particleCount(10, 1.2);
    const meanArea = (Math.PI / 4) * 100 * Math.exp(2 * Math.log(1.2) ** 2);
    expect(n).toBe(Math.round((TEM.specimen.coverage.value * 2000 * 2000) / meanArea));
    expect(particleCount(1, 1.3)).toBe(TEM.specimen.maxParticles.value);
    expect(generateSpecimen(sample({ dMedian: 0 })).particles).toHaveLength(0);
  });

  it('heavier metals are darker at the same size', () => {
    const centre = (metal: 'Ag' | 'Au' | 'Pt') => {
      const spec = generateSpecimen(sample({ metal, sigmaG: 1, dMedian: 20 }), { count: 1 });
      const p = spec.particles[0]!;
      const view = { level: 1 as const, cx: p.x, cy: p.y, fov: 150 };
      const img = renderTem(spec, view, { size: 101, hrtem: false });
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += img[4 * ((50 + dy) * 101 + 50 + dx)]!;
      return s / 9;
    };
    expect(centre('Au')).toBeLessThan(centre('Ag'));
    expect(centre('Pt')).toBeLessThan(centre('Ag'));
  });

  it('the highest magnification centres on a separate particle', () => {
    const spec = generateSpecimen(sample());
    const v = viewFor(spec, HRTEM_LEVEL);
    expect(spec.particles.some((p) => p.cluster < 0 && p.x === v.cx && p.y === v.cy)).toBe(true);
  });
});

describe('TEM ruler and scale bar', () => {
  it('the ruler is accurate at every magnification level', () => {
    const spec = generateSpecimen(sample());
    for (const level of TEM_LEVELS) {
      const view = viewFor(spec, level);
      const bar = scaleBar(level);
      // A ruler laid along the scale bar reads its length.
      expect(rulerLengthNm({ x: 0.1, y: 0.9 }, { x: 0.1 + bar.fraction, y: 0.9 }, view)).toBeCloseTo(bar.nm, 9);
      // A diagonal ruler between two known grid points reads their distance.
      const a = { x: view.cx - view.fov / 4, y: view.cy - view.fov / 5 };
      const b = { x: view.cx + view.fov / 3, y: view.cy + view.fov / 6 };
      expect(rulerLengthNm(toImage(a, view), toImage(b, view), view)).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y), 9);
      // Across a particle in view: its diameter.
      const p = spec.particles.find((q) => Math.abs(q.x - view.cx) < view.fov / 2 - q.d && Math.abs(q.y - view.cy) < view.fov / 2 - q.d)!;
      const l = toImage({ x: p.x - p.d / 2, y: p.y }, view);
      const r = toImage({ x: p.x + p.d / 2, y: p.y }, view);
      expect(rulerLengthNm(l, r, view)).toBeCloseTo(p.d, 9);
      expect(toSpecimen(l, view).x).toBeCloseTo(p.x - p.d / 2, 9);
    }
  });

  it('scale bars and fields of view are 500/100/20/5 nm on 2000/500/150/30 nm; magnification rises with the level', () => {
    expect(TEM_LEVELS.map((l) => scaleBar(l).nm)).toEqual([500, 100, 20, 5]);
    expect(TEM_LEVELS.map((l) => TEM.fieldOfView[l].value)).toEqual([2000, 500, 150, 30]);
    expect(magnification(2) / magnification(1)).toBeCloseTo(500 / 150, 9);
    expect(magnification(1) / magnification(0)).toBeCloseTo(2000 / 500, 9);
    expect(magnification(HRTEM_LEVEL)).toBeGreaterThan(magnification(2));
    expect(HRTEM_LEVEL).toBe(3);
  });
});

describe('TEM default magnification', () => {
  const min = TEM.minAnalysable.value;
  const fieldOf = (level: number) => TEM.fieldOfView[level as 0]!.value;

  it('the specimen covers the 2 µm field, so large particles have room', () => {
    expect(generateSpecimen(sample()).field).toBe(2000);
  });

  it('keeps 500 nm for 10 nm silver and 13 nm gold, and 150 nm for 2.5 nm platinum', () => {
    expect(fieldOf(chooseLevel(generateSpecimen(sample())).level)).toBe(500);
    expect(fieldOf(chooseLevel(generateSpecimen(sample({ metal: 'Au', dMedian: 13, sigmaG: 1.1 }))).level)).toBe(500);
    const pt = chooseLevel(generateSpecimen(sample({ metal: 'Pt', dMedian: 2.5, sigmaG: 1.15 })));
    expect(fieldOf(pt.level)).toBe(150);
    expect(pt.enough).toBe(true);
  });

  it('picks the highest magnification that still holds enough particles', () => {
    for (const d of [5, 10, 13, 20, 40, 82]) {
      const spec = generateSpecimen(sample({ metal: 'Au', dMedian: d, sigmaG: 1.1 }));
      const c = chooseLevel(spec);
      expect(c.enough, `${d} nm`).toBe(true);
      expect(c.analysable).toBeGreaterThanOrEqual(min);
      expect(autoMeasure(spec, viewFor(spec, c.level)).diameters).toHaveLength(c.analysable);
      // The next higher magnification holds too few.
      if (c.level < HRTEM_LEVEL) {
        const up = (c.level + 1) as 1 | 2 | 3;
        expect(autoMeasure(spec, viewFor(spec, up)).diameters.length, `${d} nm`).toBeLessThan(min);
      }
    }
  });

  it('82 nm gold: the 2 µm field gives at least 30 particles where 500 nm gave about four', () => {
    const spec = generateSpecimen(sample({ metal: 'Au', dMedian: 82, sigmaG: 1.1 }));
    const c = chooseLevel(spec);
    expect(fieldOf(c.level)).toBe(2000);
    expect(c.analysable).toBeGreaterThanOrEqual(min);
    expect(autoMeasure(spec, viewFor(spec, 1)).diameters.length).toBeLessThan(10);
  });

  it('142 nm gold cannot give enough particles: widest field, flagged', () => {
    const spec = generateSpecimen(sample({ metal: 'Au', dMedian: 142, sigmaG: 1.1 }));
    const c = chooseLevel(spec);
    expect(c.level).toBe(0);
    expect(c.enough).toBe(false);
    expect(c.analysable).toBeGreaterThan(1);
    expect(c.analysable).toBeLessThan(min);
  });

  it('a mostly clustered sample is flagged with the clusters as the cause', () => {
    const spec = generateSpecimen(sample({ status: 'aggregating', aggFraction: 0.995, dMedian: 40 }));
    const c = chooseLevel(spec);
    expect(c.enough).toBe(false);
    expect(c.excludedAggregated).toBeGreaterThan(c.analysable);
  });
});

describe('TEM statistics', () => {
  it('mean, standard deviation, median and polydispersity', () => {
    const st = sizeStats([8, 9, 10, 11, 12]);
    expect(st.n).toBe(5);
    expect(st.mean).toBeCloseTo(10, 12);
    expect(st.sd).toBeCloseTo(Math.sqrt(2.5), 12);
    expect(st.median).toBe(10);
    expect(st.pdi).toBeCloseTo((Math.sqrt(2.5) / 10) * 100, 10);
  });

  it('bins follow Freedman–Diaconis and hold every value', () => {
    const ds = Array.from({ length: 64 }, (_, i) => 5 + (i % 16) * 0.5);
    const h = histogram(ds);
    const st = sizeStats(ds);
    expect(h.width).toBeCloseTo((2 * (st.q3 - st.q1)) / Math.cbrt(64), 12);
    expect(h.counts.reduce((s, c) => s + c, 0)).toBe(64);
    expect(h.edges[0]!).toBeLessThanOrEqual(st.min);
    expect(h.edges.at(-1)!).toBeGreaterThan(st.max);
    expect(histogram([7, 7, 7]).counts).toEqual([3]);
  });

  it('CSV has one row per diameter', () => {
    expect(diametersCsv([10.123, 9.5], 'auto')).toBe('index,diameter_nm,method\n1,10.12,auto\n2,9.50,auto\n');
  });
});

describe('nano readouts', () => {
  it('SSA of 10 nm silver is 57.2 m²/g', () => {
    expect(Math.abs(specificSurfaceArea('Ag', 10) - 57.2)).toBeLessThanOrEqual(0.2);
  });

  it('about 69 atoms across a 20 nm silver particle', () => {
    expect(Math.round(atomsAcross('Ag', 20))).toBe(69);
  });

  it('surface-atom fraction: 1 − ((d − 2·d_nn)/d)³, all surface for the tiniest particles', () => {
    const dnn = 0.4086 / Math.SQRT2;
    expect(surfaceAtomFraction('Ag', 10)).toBeCloseTo(1 - ((10 - 2 * dnn) / 10) ** 3, 12);
    expect(surfaceAtomFraction('Ag', 0.5)).toBe(1);
    expect(surfaceAtomFraction('Ag', 5)).toBeGreaterThan(surfaceAtomFraction('Ag', 20));
  });

  it('d111 is 0.236 / 0.235 / 0.227 nm; ten fringes ÷ 10 gives the spacing back', () => {
    expect(D111_NM.Ag).toBeCloseTo(0.236, 3);
    expect(D111_NM.Au).toBeCloseTo(0.235, 3);
    expect(D111_NM.Pt).toBeCloseTo(0.227, 3);
    expect(fringeSpacing(10 * D111_NM.Pt)).toBeCloseTo(D111_NM.Pt, 12);
    expect(closestD111(0.2265)).toBe('Pt');
    // Ag and Au differ by only 0.0005 nm.
    expect(Math.abs(D111_NM.Ag - D111_NM.Au)).toBeLessThan(0.001);
  });
});
