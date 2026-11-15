import { describe, expect, it } from 'vitest';
import { EXPERIMENT_IDS, type ExperimentId } from '../../../data/experiments';
import {
  AG_MODEL,
  AU_MODEL,
  COLLOID_STABILITY,
  PRECURSOR_BANDS,
  WARNINGS_AR,
} from '../../../data/synthesis';
import { analyzeSpectrum } from '../../analysis/uvvis';
import { findLambdaMax, localMaxima } from '../../mie/peaks';
import {
  addNaCl,
  agFinalDiameter,
  auAnchors,
  auFinalDiameter,
  auSigmaFinal,
  auTau,
  defaultSimParams,
  flaskView,
  frensRatio,
  getColorAt,
  getSpectrumAt,
  ptFinalDiameter,
  simulate,
  stateAt,
  vialView,
  type SimParams,
  type SimulationResult,
} from '../index';

const MIN = 60;
const idx = (wl: number) => wl - 200;

const cache = new Map<ExperimentId, SimulationResult>();
function sim(id: ExperimentId): SimulationResult {
  let s = cache.get(id);
  if (!s) {
    s = simulate(defaultSimParams(id));
    cache.set(id, s);
  }
  return s;
}

function withChange(id: ExperimentId, change: (p: SimParams) => void): SimulationResult {
  const p = defaultSimParams(id);
  change(p);
  return simulate(p);
}

function peakAt(s: SimulationResult, t: number) {
  const spec = getSpectrumAt(s, t, vialView(s));
  const p = findLambdaMax(spec.wl, spec.absorbance, 350, 900);
  // FWHM with the paper's baseline method, as the calibration (docs/model.md §5.3).
  const a = analyzeSpectrum(spec.wl, spec.absorbance, { rangeMin: 300, rangeMax: 800, peakSearchMin: 350 });
  return { spec, peak: p, fwhm: a.kind === 'peak' ? a.width.fwhm : null };
}

/**
 * True when hue h (degrees) lies on the arc from `from` to `to`, going up through 360.
 * Colour tests use the CIELAB hue h°ab. The ranges were converted from earlier HSL
 * ranges by taking the CIELAB hue of each boundary's fully saturated sRGB colour
 * (S = 100 %, L = 50 %): HSL 15° → 45°, 40° → 75°, 70° → 113°, 290° → 322°, 330° → 3°.
 */
const onArc = (h: number, from: number, to: number) => (from <= to ? h >= from && h <= to : h >= from || h <= to);

// ---------------------------------------------------------------------------

describe('timeline', () => {
  it.each(EXPERIMENT_IDS)('%s: samples every 5 s from 0 to 30 min', (id) => {
    const s = sim(id);
    expect(s.points.length).toBe(361);
    s.points.forEach((p, i) => expect(p.t).toBe(i * 5));
  });

  it.each(EXPERIMENT_IDS)('%s: X increases monotonically and d never decreases in the normal status', (id) => {
    const pts = sim(id).points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      expect(b.X).toBeGreaterThanOrEqual(a.X);
      if (a.status === 'normal' && b.status === 'normal') expect(b.dMedian).toBeGreaterThanOrEqual(a.dMedian);
      expect(b.precursorRemaining).toBeCloseTo(1 - b.X, 12);
    }
    expect(pts[0]!.X).toBe(0);
    expect(pts[pts.length - 1]!.X).toBeGreaterThan(0.999);
  });

  it.each(EXPERIMENT_IDS)('%s: the default run is normal throughout with no warnings', (id) => {
    const s = sim(id);
    expect(s.warnings).toEqual([]);
    expect(s.points.every((p) => p.status === 'normal')).toBe(true);
  });

  it('X follows the reductant: it cannot exceed the share of NaBH₄ added so far', () => {
    const s = sim('ag-nabh4');
    const add = defaultSimParams('ag-nabh4').reagents.NaBH4!.additionTime;
    for (const p of s.points) expect(p.X).toBeLessThanOrEqual(Math.min(1, p.t / add) + 1e-12);
  });

  it('the particle count is fixed after nucleation (Au, σg constant)', () => {
    const s = sim('au-turkevich');
    const early = stateAt(s, 30).particlesPerL;
    const late = stateAt(s, 30 * MIN).particlesPerL;
    expect(late / early).toBeCloseTo(1, 6);
  });

  it('stateAt interpolates between samples', () => {
    const s = sim('ag-nabh4');
    const mid = stateAt(s, 7.5);
    expect(mid.X).toBeCloseTo((s.points[1]!.X + s.points[2]!.X) / 2, 12);
  });
});

// ---------------------------------------------------------------------------

describe('Ag (NaBH₄ + MSA)', () => {
  it('d_final = 10 nm at MSA/Ag = 2.5; trend d = 10·(2.5/r)^0.3 clamped to 6–25 nm', () => {
    expect(sim('ag-nabh4').dFinal).toBeCloseTo(10, 10);
    expect(agFinalDiameter(5)).toBeCloseTo(10 * 0.5 ** 0.3, 10);
    expect(agFinalDiameter(1000)).toBe(6);
    expect(agFinalDiameter(0.01)).toBe(25);
  });

  it('default at 30 min: λmax 395–405 nm and FWHM 77–97 nm (paper method)', () => {
    const { peak, fwhm } = peakAt(sim('ag-nabh4'), 30 * MIN);
    expect(peak!.wl).toBeGreaterThanOrEqual(395);
    expect(peak!.wl).toBeLessThanOrEqual(405);
    expect(fwhm!).toBeGreaterThanOrEqual(77);
    expect(fwhm!).toBeLessThanOrEqual(97);
  });

  it('the peak narrows during ripening: FWHM(5 min) > FWHM(15 min) > FWHM(30 min), λmax 400 ± 5 nm at 30 min', () => {
    const s = sim('ag-nabh4');
    const f5 = peakAt(s, 5 * MIN).fwhm!;
    const f15 = peakAt(s, 15 * MIN).fwhm!;
    const r30 = peakAt(s, 30 * MIN);
    expect(f5).toBeGreaterThan(f15);
    expect(f15).toBeGreaterThan(r30.fwhm!);
    expect(Math.abs(r30.peak!.wl - 400)).toBeLessThanOrEqual(5);
  });

  it('uses the calibrated optics, flagged calibrated and approximate', () => {
    const s = sim('ag-nabh4');
    expect(s.optics).toEqual({ dampingA: AG_MODEL.dampingA.value, nLocal: AG_MODEL.nLocal.value });
    for (const q of [AG_MODEL.nLocal, AG_MODEL.dampingA, AG_MODEL.sigmaFinal, AG_MODEL.broadeningFinal, AG_MODEL.broadening0]) {
      expect(q.calibrated).toBe(true);
      expect(q.isApproximate).toBe(true);
    }
    expect(AG_MODEL.nLocal.value).toBeGreaterThanOrEqual(1.333);
    expect(AG_MODEL.nLocal.value).toBeLessThanOrEqual(1.5);
    expect(AG_MODEL.dampingA.value).toBeGreaterThanOrEqual(0.5);
    expect(AG_MODEL.dampingA.value).toBeLessThanOrEqual(3);
  });

  it('vial colour is yellow (CIELAB hue 75°–113°); the flask is darker', () => {
    const s = sim('ag-nabh4');
    const vial = getColorAt(s, 30 * MIN, vialView(s));
    const flask = getColorAt(s, 30 * MIN, flaskView());
    expect(vial.lab.h).toBeGreaterThanOrEqual(75);
    expect(vial.lab.h).toBeLessThanOrEqual(113);
    expect(flask.lab.L).toBeLessThan(vial.lab.L);
  });

  it('NaBH₄ added over 0.2 min: status precipitated, with the pH message', () => {
    const s = withChange('ag-nabh4', (p) => {
      p.reagents.NaBH4!.additionTime = 0.2 * MIN;
    });
    expect(s.points.every((p) => p.status === 'precipitated')).toBe(true);
    expect(s.warnings.map((w) => w.messageAr)).toContain('ارتفاع مفاجئ في pH يُرسّب المعدن');
    expect(stateAt(s, 30 * MIN).settledFraction).toBeGreaterThan(0.8);
  });

  it('MSA/Ag below 0.5: aggregating, with an aggregate band at 550 nm', () => {
    const s = withChange('ag-nabh4', (p) => {
      p.reagents.MSA!.volume = 0.01; // 0.03 mmol MSA → r = 0.25
    });
    expect(s.ratios.stabilizerToMetal).toBeCloseTo(0.25, 10);
    expect(s.points[10]!.status).toBe('aggregating');
    expect(s.warnings.map((w) => w.code)).toContain('ag-low-msa');
    const spec = getSpectrumAt(s, 3 * MIN, vialView(s));
    expect(spec.parts.aggregates[idx(550)]!).toBeGreaterThan(0);
    expect(spec.parts.aggregates[idx(550)]!).toBeGreaterThan(spec.parts.aggregates[idx(400)]!);
  });

  it('too little NaBH₄ (electron ratio < 1): status incomplete and X stops at the ratio', () => {
    const s = withChange('ag-nabh4', (p) => {
      p.reagents.NaBH4!.concentration = 0.5e-3; // 25 mL × 0.5 mM → 8 × 12.5 µmol = 100 µmol e⁻ for 120 µmol Ag⁺
    });
    expect(s.ratios.electronRatio).toBeCloseTo(100 / 120, 10);
    expect(s.points.every((p) => p.status === 'incomplete')).toBe(true);
    expect(stateAt(s, 30 * MIN).X).toBeCloseTo(100 / 120, 6);
    expect(s.warnings.map((w) => w.code)).toContain('nabh4-insufficient');
  });
});

// ---------------------------------------------------------------------------

describe('Au (Turkevich–Frens)', () => {
  it('computes the Frens molar ratios from the recipe (V = 1 mL → 3.06)', () => {
    // 1 mL × 38.8 mM ÷ (50 mL × 0.1 g/L ÷ 393.83 g/mol)
    expect(frensRatio(1e-3)).toBeCloseTo((1e-3 * 38.8e-3) / ((0.05 * 0.1) / 393.83), 10);
    expect(frensRatio(1e-3)).toBeCloseTo(3.056, 3);
  });

  it('reproduces every Frens point exactly (V = 0.5 mL → 41 nm) and the Turkevich point', () => {
    expect(auFinalDiameter(frensRatio(0.5e-3)).diameter).toBeCloseTo(41, 10);
    for (const p of AU_MODEL.frens.points) {
      const d = auFinalDiameter(frensRatio(p.citrateVolume.value));
      expect(d.diameter).toBeCloseTo(p.diameter.value, 10);
      expect(d.clamped).toBe(false);
    }
    expect(auFinalDiameter(3.88).diameter).toBeCloseTo(13, 10);
    expect(sim('au-turkevich').dFinal).toBeCloseTo(13, 10);
    expect(auAnchors().length).toBe(7);
  });

  it('interpolates log d linearly in log ratio between anchors', () => {
    const a = auAnchors();
    const lo = a[2]!;
    const hi = a[3]!;
    const r = Math.sqrt(lo.ratio * hi.ratio);
    expect(auFinalDiameter(r).diameter).toBeCloseTo(Math.sqrt(lo.diameter * hi.diameter), 10);
  });

  it('clamps to the edge value outside the anchors, with a warning', () => {
    expect(auFinalDiameter(10)).toEqual({ diameter: 13, clamped: true });
    expect(auFinalDiameter(0.1)).toEqual({ diameter: 147, clamped: true });
    const s = withChange('au-turkevich', (p) => {
      p.reagents.citrate!.volume = 10e-3; // ratio 19.4
    });
    expect(s.warnings.map((w) => w.code)).toContain('au-ratio-outside-frens');
  });

  it('σ_final: 1.10 at the highest ratio, 1.35 at the lowest, clamped outside', () => {
    const a = auAnchors();
    expect(auSigmaFinal(a[a.length - 1]!.ratio)).toBeCloseTo(1.1, 10);
    expect(auSigmaFinal(a[0]!.ratio)).toBeCloseTo(1.35, 10);
    expect(auSigmaFinal(100)).toBeCloseTo(1.1, 10);
    expect(auSigmaFinal(0.01)).toBeCloseTo(1.35, 10);
    expect(auSigmaFinal(1)).toBeGreaterThan(1.1);
    expect(auSigmaFinal(1)).toBeLessThan(1.35);
  });

  it('default at 15 min: λmax 517–523 nm and the colour is red (CIELAB hue 3°–45°)', () => {
    const s = sim('au-turkevich');
    const { peak } = peakAt(s, 15 * MIN);
    expect(peak!.wl).toBeGreaterThanOrEqual(517);
    expect(peak!.wl).toBeLessThanOrEqual(523);
    expect(onArc(getColorAt(s, 15 * MIN, vialView(s)).lab.h, 3, 45)).toBe(true);
    expect(onArc(getColorAt(s, 15 * MIN, flaskView()).lab.h, 3, 45)).toBe(true);
  });

  it('τ follows Arrhenius (Ea = 80 kJ/mol); below 70 °C it warns "التفاعل بطيء جداً"', () => {
    expect(auTau(373.15)).toBeCloseTo(120, 10);
    expect(auTau(353.15)).toBeGreaterThan(3 * auTau(373.15));
    const s = withChange('au-turkevich', (p) => {
      p.temperatureK = 273.15 + 65;
    });
    expect(s.warnings.map((w) => w.messageAr)).toContain('التفاعل بطيء جداً');
    expect(stateAt(s, 15 * MIN).X).toBeLessThan(stateAt(sim('au-turkevich'), 15 * MIN).X);
  });

  it('the transient purple stage appears between 1 and 4 min, then fades', () => {
    const s = sim('au-turkevich');
    expect(stateAt(s, 50).aggFraction).toBe(0);
    expect(stateAt(s, 3 * MIN).aggFraction).toBeGreaterThan(0.25);
    expect(stateAt(s, 15 * MIN).aggFraction).toBeLessThan(1e-3);
    const mid = getSpectrumAt(s, 3 * MIN, vialView(s));
    const late = getSpectrumAt(s, 15 * MIN, vialView(s));
    expect(mid.parts.aggregates[idx(650)]!).toBeGreaterThan(0.01);
    expect(late.parts.aggregates[idx(650)]!).toBeLessThan(1e-4);
  });

  it('precursor band: AuCl₄⁻ at 313 nm with A = ε·c·(1 − X)·L', () => {
    const s = sim('au-turkevich');
    const view = vialView(s);
    const spec = getSpectrumAt(s, 0, view);
    const band = PRECURSOR_BANDS.Au!;
    const expected = (band.molarAbsorptivity.value * s.metalMolPerL * view.pathCm) / view.dilutionFactor;
    expect(spec.parts.precursor[idx(313)]!).toBeCloseTo(expected, 10);
    const later = getSpectrumAt(s, 60, view);
    expect(later.parts.precursor[idx(313)]!).toBeCloseTo(expected * later.state.precursorRemaining, 10);
  });
});

// ---------------------------------------------------------------------------

describe('Pt (NaBH₄ + citrate)', () => {
  it('d_final = 2.5 nm at NaBH₄/Pt = 6, larger at lower ratios, at most 5 nm', () => {
    expect(sim('pt-nabh4').dFinal).toBeCloseTo(2.5, 10);
    expect(ptFinalDiameter(3)).toBeGreaterThan(2.5);
    expect(ptFinalDiameter(0.1)).toBe(5);
    expect(ptFinalDiameter(20)).toBe(2.5);
    expect(sim('pt-nabh4').sigmaFinal).toBe(1.25);
  });

  it('no visible peak at any time', () => {
    const s = sim('pt-nabh4');
    for (const t of [1, 5, 15, 30]) {
      const spec = getSpectrumAt(s, t * MIN, vialView(s));
      expect(localMaxima(spec.wl, spec.absorbance, 350, 800)).toEqual([]);
    }
  });

  it('the 262 nm band decreases steadily with time', () => {
    const s = sim('pt-nabh4');
    const view = vialView(s);
    let prevBand = Infinity;
    let prevTotal = Infinity;
    for (let t = 0; t <= 30 * MIN; t += 15) {
      const spec = getSpectrumAt(s, t, view);
      const band = spec.parts.precursor[idx(262)]!;
      expect(band).toBeLessThanOrEqual(prevBand);
      if (t <= 3 * MIN) expect(spec.absorbance[idx(262)]!).toBeLessThan(prevTotal);
      prevBand = band;
      prevTotal = spec.absorbance[idx(262)]!;
    }
    expect(prevBand).toBeLessThan(1e-6);
  });

  it('colour is brown (CIELAB hue 50°–90°, C* < 45), the flask darker than the vial', () => {
    const s = sim('pt-nabh4');
    const flask = getColorAt(s, 30 * MIN, flaskView());
    const vial = getColorAt(s, 30 * MIN, vialView(s));
    expect(flask.lab.h).toBeGreaterThanOrEqual(50);
    expect(flask.lab.h).toBeLessThanOrEqual(90);
    expect(flask.lab.C).toBeLessThan(45);
    expect(flask.lab.L).toBeLessThan(vial.lab.L);
  });

  it('citrate/Pt below 0.5: aggregating, then a precipitate', () => {
    const s = withChange('pt-nabh4', (p) => {
      p.reagents.citrate!.volume = 0.2e-3; // 7.76 µmol citrate for 25 µmol Pt → 0.31
    });
    expect(s.ratios.stabilizerToMetal).toBeCloseTo(0.3104, 4);
    expect(s.warnings.map((w) => w.code)).toContain('pt-low-citrate');
    expect(stateAt(s, 2 * MIN).status).toBe('aggregating');
    expect(stateAt(s, 30 * MIN).status).toBe('precipitated');
  });
});

// ---------------------------------------------------------------------------

describe('addNaCl', () => {
  const threshold = COLLOID_STABILITY.naclThreshold.value;

  it('below the 20 mM threshold nothing happens', () => {
    const s = simulate(defaultSimParams('au-turkevich'), [addNaCl(threshold * 0.9, 15 * MIN)]);
    expect(s.points.every((p) => p.status === 'normal')).toBe(true);
    expect(stateAt(s, 30 * MIN).aggFraction).toBeLessThan(1e-3);
  });

  it('above it, metal moves into aggregates that settle over minutes', () => {
    const s = simulate(defaultSimParams('au-turkevich'), [addNaCl(0.05, 15 * MIN)]);
    expect(s.warnings.find((w) => w.code === 'nacl-aggregation')).toMatchObject({
      t: 15 * MIN,
      messageAr: WARNINGS_AR['nacl-aggregation'],
    });
    expect(stateAt(s, 14 * MIN).status).toBe('normal');
    expect(stateAt(s, 16 * MIN).status).toBe('aggregating');
    expect(stateAt(s, 16 * MIN).aggFraction).toBeGreaterThan(0.3);
    expect(stateAt(s, 30 * MIN).settledFraction).toBeGreaterThan(stateAt(s, 20 * MIN).settledFraction);

    const before = getSpectrumAt(s, 14 * MIN, vialView(s));
    const after = getSpectrumAt(s, 17 * MIN, vialView(s));
    expect(after.absorbance[idx(650)]!).toBeGreaterThan(before.absorbance[idx(650)]!);
    expect(after.parts.particles[idx(520)]!).toBeLessThan(before.parts.particles[idx(520)]!);
  });

  it('rejects invalid events', () => {
    expect(() => simulate(defaultSimParams('ag-nabh4'), [addNaCl(-1, 0)])).toThrow(RangeError);
    expect(() => simulate(defaultSimParams('ag-nabh4'), [addNaCl(0.1, -5)])).toThrow(RangeError);
  });
});
