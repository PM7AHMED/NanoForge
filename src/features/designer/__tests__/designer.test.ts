import { describe, expect, it } from 'vitest';
import { EXPERIMENT_IDS } from '../../../data/experiments';
import { computeStoichiometry } from '../../../engine/analysis';
import { previewOutcome } from '../../../engine/synthesis';
import { defaultDesign, designToSimParams, sanitizeDesign, type Design } from '../../../store/design';
import { buildProtocol } from '../protocol';
import { designBanners } from '../warnings';

function run(design: Design) {
  const params = designToSimParams(design);
  const stoich = computeStoichiometry(params, design.stockVolumeL);
  const preview = previewOutcome(params);
  return { stoich, preview, banners: designBanners(stoich, preview), steps: buildProtocol(design, stoich, preview) };
}

describe('designer warnings', () => {
  it.each(EXPERIMENT_IDS)('%s defaults show no warning', (id) => {
    expect(run(defaultDesign(id)).banners).toEqual([]);
  });

  it('Ag: NaBH₄ added in under 0.3 min shows the precipitation warning', () => {
    const d = defaultDesign('ag-nabh4');
    d.reagents.NaBH4 = { ...d.reagents.NaBH4!, additionTime: 0 };
    const banners = run(d).banners;
    const b = banners.find((x) => x.key === 'ag-fast-addition');
    expect(b).toBeDefined();
    expect(b!.tone).toBe('danger');
    expect(b!.title).toContain('ترسّب المعدن');
    expect(b!.message).toContain('ارتفاع مفاجئ في pH يُرسّب المعدن');
    expect(b!.message).toContain('0.3 min');
  });

  it('flags out-of-calibration values and a stock solution that is too small', () => {
    const d = defaultDesign('pt-nabh4');
    d.temperatureK += 20;
    d.stockVolumeL = 0.01;
    const keys = run(d).banners.map((b) => b.key);
    expect(keys).toContain('temperature-not-modelled');
    expect(keys).toContain('stock-H2PtCl6');
  });

  it('too little NaBH₄ gives an "incomplete" banner with the cause', () => {
    const d = defaultDesign('ag-nabh4');
    d.reagents.NaBH4 = { ...d.reagents.NaBH4!, volume: 5e-3, concentration: 0.5e-3 };
    const b = run(d).banners.find((x) => x.key === 'nabh4-insufficient');
    expect(b?.title).toBe('اختزال غير مكتمل');
  });
});

describe('protocol', () => {
  it('Ag has six steps; numbers are filled in from the design and the engine', () => {
    const steps = run(defaultDesign('ag-nabh4')).steps;
    expect(steps).toHaveLength(6);
    expect(steps[0]!.expected.join(' ')).toContain('20.38 mg');
    expect(steps[2]!.text).toContain('1.5 min');
    expect(steps[2]!.caution).toContain('pH');
    expect(steps[3]!.swatches!.items.length).toBeGreaterThanOrEqual(3);
    expect(steps[4]!.swatches!.items).toHaveLength(6);
    expect(steps[5]!.expected.join(' ')).toMatch(/λmax = 40\d/);
  });

  it('Au has five steps and adds the citrate in one shot; Pt ends with TEM', () => {
    const au = run(defaultDesign('au-turkevich')).steps;
    expect(au).toHaveLength(5);
    expect(au[1]!.text).toContain('دفعةً واحدة');
    const pt = run(defaultDesign('pt-nabh4')).steps;
    expect(pt).toHaveLength(5);
    expect(pt[4]!.text).toContain('TEM');
    expect(pt[4]!.expected.join(' ')).toContain('لا توجد قمة بلازمون');
  });

  it('without a preview yet, the expected results say they are being computed', () => {
    const d = defaultDesign('ag-nabh4');
    const stoich = computeStoichiometry(designToSimParams(d), d.stockVolumeL);
    const steps = buildProtocol(d, stoich, null);
    expect(steps[5]!.expected[0]).toContain('جارٍ');
  });
});

describe('sanitizeDesign (saved designs)', () => {
  it('round-trips a design and clamps values to the control limits', () => {
    const d = defaultDesign('au-turkevich');
    expect(sanitizeDesign(JSON.parse(JSON.stringify(d)))).toEqual(d);
    const bad = { ...d, temperatureK: 1000, reagents: { HAuCl4: { volume: 'x', concentration: -1 } } };
    const s = sanitizeDesign(bad)!;
    expect(s.temperatureK).toBeCloseTo(373.15, 9);
    expect(s.reagents.HAuCl4!.volume).toBe(d.reagents.HAuCl4!.volume);
    expect(s.reagents.HAuCl4!.concentration).toBeCloseTo(0.1e-3, 12);
    expect(s.reagents.citrate).toEqual(d.reagents.citrate);
  });

  it('rejects unknown experiments and non-objects', () => {
    expect(sanitizeDesign(null)).toBeNull();
    expect(sanitizeDesign({ experimentId: 'cu' })).toBeNull();
  });
});
