import { describe, expect, it } from 'vitest';
import { EXPERIMENT_IDS } from '../../../data/experiments';
import { computeStoichiometry } from '../../../engine/analysis';
import { previewOutcome } from '../../../engine/synthesis';
import { defaultDesign, designToSimParams, sanitizeDesign, type Design } from '../../../store/design';
import { buildProtocol } from '../protocol';
import { designBanners } from '../warnings';

function run(design: Design) {
  const params = designToSimParams(design);
  const stoich = computeStoichiometry(params, design.stockVolumes);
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
    expect(b!.tone).toBe('warning');
    expect(b!.title).toContain('ترسّب المعدن');
    expect(b!.message).toContain('ارتفاع مفاجئ في pH يُرسّب المعدن');
    expect(b!.message).toContain('0.3 min');
  });

  it('flags out-of-calibration values and a stock solution that is too small', () => {
    const d = defaultDesign('pt-nabh4');
    d.temperatureK += 20;
    d.stockVolumes = { H2PtCl6: 0.01 };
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
  it('Ag has six short steps; numbers are chips; masses are not repeated here', () => {
    const steps = run(defaultDesign('ag-nabh4')).steps;
    expect(steps).toHaveLength(6);
    for (const s of steps) expect(s.title.split(/\s+/).length).toBeLessThanOrEqual(12);
    const all = JSON.stringify(steps);
    expect(all).not.toContain('20.38');
    expect(steps[0]!.detail).toContain('«الكميات»');
    expect(steps[2]!.chips).toEqual(['25 mL', '1.5 min']);
    expect(steps[2]!.caution).toContain('pH');
    expect(steps[2]!.expected.join(' ')).toContain('عند نهاية الإضافة');
    expect(steps[4]!.vials).toHaveLength(6);
    expect(steps[4]!.vials![5]!.lambdaMax!).toBeGreaterThan(395);
  });

  it('Au has five steps and adds the citrate in one shot; Pt ends with TEM', () => {
    const au = run(defaultDesign('au-turkevich')).steps;
    expect(au).toHaveLength(5);
    expect(au[1]!.title).toContain('دفعةً واحدة');
    expect(au[3]!.expected[0]).toContain('15 min');
    const pt = run(defaultDesign('pt-nabh4')).steps;
    expect(pt).toHaveLength(5);
    expect(pt[4]!.title).toContain('TEM');
    expect(pt[4]!.detail).toContain('لا توجد قمة بلازمون');
  });

  it('a one-shot NaBH₄ addition is worded as such', () => {
    const d = defaultDesign('ag-nabh4');
    d.reagents.NaBH4 = { ...d.reagents.NaBH4!, additionTime: 0 };
    expect(run(d).steps[2]!.title).toContain('دفعةً واحدة');
  });

  it('without a preview yet, the expected results say they are being computed', () => {
    const d = defaultDesign('ag-nabh4');
    const stoich = computeStoichiometry(designToSimParams(d), d.stockVolumes);
    const steps = buildProtocol(d, stoich, null);
    expect(steps[2]!.expected[0]).toContain('جارٍ');
    expect(steps[4]!.vials).toBeUndefined();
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
