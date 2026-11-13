import { describe, expect, it } from 'vitest';
import {
  defaultMolarRatio,
  EXPERIMENT_IDS,
  EXPERIMENTS,
  isExperimentId,
  precursorOf,
} from '../experiments';
import { REAGENTS } from '../reagents';
import type { Param } from '../types';

describe('default molar ratios', () => {
  it('Ag: NaBH₄/Ag = 0.417 and MSA/Ag = 2.5', () => {
    const exp = EXPERIMENTS['ag-nabh4'];
    expect(defaultMolarRatio(exp, 'NaBH4', 'AgNO3')).toBeCloseTo(0.417, 3);
    expect(defaultMolarRatio(exp, 'MSA', 'AgNO3')).toBeCloseTo(2.5, 6);
  });

  it('Au: citrate/Au = 3.88', () => {
    const exp = EXPERIMENTS['au-turkevich'];
    expect(defaultMolarRatio(exp, 'citrate', 'HAuCl4')).toBeCloseTo(3.88, 6);
  });

  it('Pt: NaBH₄/Pt = 6.0 and citrate/Pt = 1.55', () => {
    const exp = EXPERIMENTS['pt-nabh4'];
    expect(defaultMolarRatio(exp, 'NaBH4', 'H2PtCl6')).toBeCloseTo(6.0, 6);
    expect(defaultMolarRatio(exp, 'citrate', 'H2PtCl6')).toBeCloseTo(1.55, 2);
  });
});

describe('experiment definitions', () => {
  const params = (id: (typeof EXPERIMENT_IDS)[number]): Param[] => {
    const exp = EXPERIMENTS[id];
    return [
      exp.temperature,
      ...exp.steps.flatMap((s) => [
        s.volume,
        s.concentration,
        ...(s.additionTime ? [s.additionTime] : []),
      ]),
    ];
  };

  it.each(EXPERIMENT_IDS)('%s: every parameter is complete and its default is in range', (id) => {
    for (const p of params(id)) {
      expect(p.min).toBeLessThanOrEqual(p.default);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(p.step).toBeGreaterThan(0);
      expect(p.unit.length).toBeGreaterThan(0);
      expect(p.displayUnit.length).toBeGreaterThan(0);
      expect(p.source.length).toBeGreaterThan(0);
      expect(typeof p.isApproximate).toBe('boolean');
    }
  });

  it.each(EXPERIMENT_IDS)('%s: uses internal units only', (id) => {
    const exp = EXPERIMENTS[id];
    expect(exp.temperature.unit).toBe('K');
    for (const s of exp.steps) {
      expect(s.volume.unit).toBe('L');
      expect(s.concentration.unit).toBe('mol/L');
      if (s.additionTime) expect(s.additionTime.unit).toBe('s');
      expect(REAGENTS[s.reagentId]).toBeDefined();
    }
    expect(exp.duration.unit).toBe('s');
    expect(exp.aliquotInterval.unit).toBe('s');
  });

  it.each(EXPERIMENT_IDS)('%s: runs 30 min with an aliquot every 5 min', (id) => {
    expect(EXPERIMENTS[id].duration.value).toBe(1800);
    expect(EXPERIMENTS[id].aliquotInterval.value).toBe(300);
  });

  it('stores the reference conditions in internal units', () => {
    const ag = EXPERIMENTS['ag-nabh4'];
    expect(ag.temperature.default).toBeCloseTo(298.15, 10);
    expect(ag.steps[2]?.additionTime?.default).toBe(90);
    expect(ag.dilution.drops?.count.value).toBe(5);
    expect(ag.dilution.sampleVolume.value).toBeCloseTo(
      5 * (ag.dilution.drops?.dropVolume.value ?? NaN),
      12,
    );
    expect(ag.dilution.diluentVolume.value).toBeCloseTo(0.02, 12);

    const au = EXPERIMENTS['au-turkevich'];
    expect(au.temperature.default).toBeCloseTo(373.15, 10);
    expect(au.steps[1]?.additionTime?.default).toBe(0);
    expect(precursorOf(au).reagentId).toBe('HAuCl4');

    const pt = EXPERIMENTS['pt-nabh4'];
    expect(pt.isApproximate).toBe(true);
    expect(pt.steps[2]?.concentration.default).toBeCloseTo(0.1, 12);
    expect(pt.steps[2]?.additionTime?.default).toBe(60);
  });

  it('38.8 mM citrate is 1% w/v of the anhydrous salt, and the note matches the dihydrate mass', () => {
    const citrate = REAGENTS.citrate;
    const anhydrous = citrate.anhydrousMolarMass?.value ?? NaN;
    // 1% w/v = 10 g/L → 38.75 mM, which the recipes round to 38.8 mM
    expect(Math.abs((10 / anhydrous) * 1e3 - 38.8)).toBeLessThan(0.1);
    const auCitrate = EXPERIMENTS['au-turkevich'].steps[1];
    expect(auCitrate?.concentration.default).toBeCloseTo(0.0388, 12);
    expect(auCitrate?.concentration.source).toContain('10.1021/ed500036b');
    expect(auCitrate?.concentration.source).toContain('Turkevich');
    // grams of dihydrate per litre for the same molarity, as stated in the note
    const dihydrateGramsPerLitre = 0.0388 * citrate.molarMass.value;
    expect(dihydrateGramsPerLitre).toBeCloseTo(11.41, 2);
    expect(citrate.noteAr).toContain('11.41 g/L');
  });

  it('carries the expected results', () => {
    expect(EXPERIMENTS['ag-nabh4'].expected.lambdaMax.value).toBe(400);
    expect(EXPERIMENTS['ag-nabh4'].expected.fwhm?.value).toBe(87);
    expect(EXPERIMENTS['au-turkevich'].expected.lambdaMax.value).toBe(520);
    expect(EXPERIMENTS['au-turkevich'].expected.diameter).toMatchObject({ min: 13, max: 15 });
    expect(EXPERIMENTS['pt-nabh4'].expected.lambdaMax.value).toBeNull();
    expect(EXPERIMENTS['pt-nabh4'].expected.diameter).toMatchObject({ min: 2, max: 4 });
  });

  it('recognises experiment ids', () => {
    expect(isExperimentId('au-turkevich')).toBe(true);
    expect(isExperimentId('cu-something')).toBe(false);
    expect(isExperimentId(null)).toBe(false);
  });
});
