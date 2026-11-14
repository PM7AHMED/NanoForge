import { describe, expect, it } from 'vitest';
import { REAGENTS } from '../../../data/reagents';
import { defaultSimParams } from '../../synthesis';
import { computeStoichiometry, defaultStockVolume, stockMassMg } from '../stoichiometry';

const mL = (v: number) => v * 1e-3;
const mM = (c: number) => c * 1e-3;

describe('stock solutions: m = C × V_stock × M', () => {
  it('AgNO₃ at 1.2 mM, 100 mL needs 20.38 mg', () => {
    expect(stockMassMg(mM(1.2), mL(100), REAGENTS.AgNO3.molarMass.value).toFixed(2)).toBe('20.38');
  });

  it('HAuCl₄·3H₂O at 1.0 mM, 50 mL needs 19.69 mg', () => {
    expect(stockMassMg(mM(1.0), mL(50), REAGENTS.HAuCl4.molarMass.value).toFixed(2)).toBe('19.69');
  });

  it('citrate is weighed as the dihydrate: 38.8 mM, 100 mL → 1141.11 mg', () => {
    expect(stockMassMg(mM(38.8), mL(100), REAGENTS.citrate.molarMass.value).toFixed(2)).toBe('1141.11');
  });

  it('rejects negative amounts and a zero molar mass', () => {
    expect(() => stockMassMg(-1, 1, 1)).toThrow(RangeError);
    expect(() => stockMassMg(1, 1, 0)).toThrow(RangeError);
  });
});

describe('computeStoichiometry', () => {
  it('Ag defaults: moles, ratios, electron equivalents, volume and yield', () => {
    const s = computeStoichiometry(defaultSimParams('ag-nabh4'), mL(100));
    expect(s.stocks.map((x) => x.reagentId)).toEqual(['AgNO3', 'MSA', 'NaBH4']);
    expect(s.stocks[0]!.massMg.toFixed(2)).toBe('20.38');
    expect(s.metalMoles).toBeCloseTo(1.2e-4, 12);
    expect(s.moles.find((m) => m.reagentId === 'MSA')!.moles).toBeCloseTo(3e-4, 12);
    expect(s.moles.find((m) => m.reagentId === 'NaBH4')!.moles).toBeCloseTo(5e-5, 12);
    expect(s.stabilizerToMetal).toBeCloseTo(2.5, 10);
    expect(s.reducerToMetal).toBeCloseTo(5e-5 / 1.2e-4, 10);
    // 8 e⁻ per BH₄⁻, 1 e⁻ per Ag⁺
    expect(s.electrons!.supplied).toBeCloseTo(4e-4, 12);
    expect(s.electrons!.needed).toBeCloseTo(1.2e-4, 12);
    expect(s.electrons!.ratio).toBeCloseTo(10 / 3, 10);
    expect(s.finalVolume).toBeCloseTo(mL(225), 12);
    expect(s.finalMetalConcentration).toBeCloseTo(1.2e-4 / mL(225), 12);
    // 0.12 mmol × 107.87 g/mol = 12.94 mg
    expect(s.theoreticalMetalMassMg.toFixed(2)).toBe('12.94');
    expect(s.stocks.every((x) => !x.insufficient)).toBe(true);
  });

  it('Au: citrate is both reductant and capping agent, and there is no NaBH₄ balance', () => {
    const s = computeStoichiometry(defaultSimParams('au-turkevich'), mL(100));
    expect(s.reducerToMetal).toBeCloseTo(3.88, 10);
    expect(s.stabilizerToMetal).toBeCloseTo(3.88, 10);
    expect(s.electrons).toBeNull();
    expect(s.finalVolume).toBeCloseTo(mL(22), 12);
    // 0.02 mmol × 196.97 g/mol = 3.94 mg
    expect(s.theoreticalMetalMassMg.toFixed(2)).toBe('3.94');
  });

  it('Pt: 4 e⁻ per Pt⁴⁺', () => {
    const s = computeStoichiometry(defaultSimParams('pt-nabh4'), mL(100));
    expect(s.reducerToMetal).toBeCloseTo(6, 10);
    expect(s.electrons!.ratio).toBeCloseTo(12, 10);
  });

  it('flags a stock solution smaller than the volume the synthesis uses', () => {
    const s = computeStoichiometry(defaultSimParams('ag-nabh4'), mL(50));
    expect(s.stocks.find((x) => x.reagentId === 'AgNO3')!.insufficient).toBe(true);
    expect(s.stocks.find((x) => x.reagentId === 'NaBH4')!.insufficient).toBe(false);
  });

  it('default stock: smallest standard flask holding 1.2 × the volume used', () => {
    expect(defaultStockVolume(mL(100))).toBeCloseTo(mL(250), 12);
    expect(defaultStockVolume(mL(50))).toBeCloseTo(mL(100), 12);
    expect(defaultStockVolume(mL(25))).toBeCloseTo(mL(50), 12);
    expect(defaultStockVolume(mL(20))).toBeCloseTo(mL(25), 12);
    expect(defaultStockVolume(mL(2))).toBeCloseTo(mL(10), 12);
    expect(defaultStockVolume(mL(1000))).toBeCloseTo(mL(500), 12);
  });

  it('per-reagent stock volumes: set ones are used, the rest take the default flask', () => {
    const s = computeStoichiometry(defaultSimParams('ag-nabh4'), { AgNO3: mL(100) });
    const ag = s.stocks.find((x) => x.reagentId === 'AgNO3')!;
    expect(ag.stockVolumeAuto).toBe(false);
    expect(ag.massMg.toFixed(2)).toBe('20.38');
    const nabh4 = s.stocks.find((x) => x.reagentId === 'NaBH4')!;
    expect(nabh4.stockVolumeAuto).toBe(true);
    expect(nabh4.stockVolume).toBeCloseTo(mL(50), 12);
    expect(computeStoichiometry(defaultSimParams('ag-nabh4')).stocks.every((x) => x.stockVolumeAuto)).toBe(true);
  });

  it('rejects a zero stock volume or no precursor', () => {
    expect(() => computeStoichiometry(defaultSimParams('ag-nabh4'), { MSA: 0 })).toThrow(RangeError);
    expect(() => computeStoichiometry(defaultSimParams('ag-nabh4'), 0)).toThrow(RangeError);
    const p = defaultSimParams('ag-nabh4');
    p.reagents.AgNO3!.volume = 0;
    expect(() => computeStoichiometry(p, mL(100))).toThrow(RangeError);
  });
});
