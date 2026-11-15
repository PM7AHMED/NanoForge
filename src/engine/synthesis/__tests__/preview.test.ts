import { describe, expect, it } from 'vitest';
import { EXPERIMENT_IDS } from '../../../data/experiments';
import { defaultSimParams, previewOutcome, simulate } from '../index';

const MIN = 60;

describe('previewOutcome', () => {
  it.each(EXPERIMENT_IDS)('%s defaults: normal, no warnings, six aliquots every 5 min', (id) => {
    const p = previewOutcome(defaultSimParams(id));
    expect(p.final.status).toBe('normal');
    expect(p.warnings).toEqual([]);
    expect(p.aliquots.map((a) => a.t)).toEqual([5, 10, 15, 20, 25, 30].map((m) => m * MIN));
    expect(p.progression[0]!.t).toBe(0);
    expect(p.progression[0]!.X).toBe(0);
    for (let i = 1; i < p.progression.length; i++) {
      expect(p.progression[i]!.X).toBeGreaterThan(p.progression[i - 1]!.X);
    }
    expect(p.final.flaskHex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('Ag: final state matches the simulation; λmax ≈ 400 nm', () => {
    const params = defaultSimParams('ag-nabh4');
    const p = previewOutcome(params);
    const last = simulate(params).points.at(-1)!;
    expect(p.final.dMedian).toBeCloseTo(last.dMedian, 10);
    expect(p.final.sigmaG).toBeCloseTo(last.sigmaG, 10);
    expect(p.final.lambdaMax!).toBeGreaterThan(395);
    expect(p.final.lambdaMax!).toBeLessThan(405);
    expect(p.additionEnd!.t).toBe(1.5 * MIN);
  });

  it('Au: one-shot addition has no addition-end sample; Pt has no plasmon peak', () => {
    expect(previewOutcome(defaultSimParams('au-turkevich')).additionEnd).toBeNull();
    expect(previewOutcome(defaultSimParams('pt-nabh4')).final.lambdaMax).toBeNull();
  });

  it('Ag: NaBH₄ added in under 0.3 min → precipitated, with the pH warning', () => {
    const params = defaultSimParams('ag-nabh4');
    params.reagents.NaBH4!.additionTime = 0;
    const p = previewOutcome(params);
    expect(p.final.status).toBe('precipitated');
    expect(p.warnings.map((w) => w.code)).toContain('ag-fast-addition');
  });
});

describe('model-limit warnings', () => {
  it('Ag and Pt warn when the temperature is moved off the reference; Au does not', () => {
    for (const id of ['ag-nabh4', 'pt-nabh4'] as const) {
      const params = defaultSimParams(id);
      params.temperatureK += 10;
      expect(simulate(params).warnings.map((w) => w.code)).toContain('temperature-not-modelled');
    }
    const au = defaultSimParams('au-turkevich');
    au.temperatureK -= 10;
    expect(simulate(au).warnings.map((w) => w.code)).not.toContain('temperature-not-modelled');
  });

  it('Ag warns when the size law is clamped (much MSA → 6 nm floor)', () => {
    const params = defaultSimParams('ag-nabh4');
    params.reagents.MSA!.concentration = 10e-3;
    params.reagents.MSA!.volume = 0.2;
    params.reagents.AgNO3!.concentration = 0.2e-3;
    const s = simulate(params);
    expect(s.dFinal).toBe(6);
    expect(s.warnings.map((w) => w.code)).toContain('ag-size-at-limit');
  });

  it('Pt warns when the size law reaches its 5 nm ceiling', () => {
    const params = defaultSimParams('pt-nabh4');
    params.reagents.NaBH4!.concentration = 0.01;
    params.reagents.NaBH4!.volume = 0.5e-3;
    const s = simulate(params);
    expect(s.dFinal).toBe(5);
    expect(s.warnings.map((w) => w.code)).toContain('pt-size-at-limit');
  });
});

describe('colour strip and peak width', () => {
  it('the strip runs from t = 0 to the end, evenly in √t', () => {
    const p = previewOutcome(defaultSimParams('ag-nabh4'));
    expect(p.strip).toHaveLength(25);
    expect(p.strip[0]!.t).toBe(0);
    expect(p.strip.at(-1)!.t).toBe(30 * MIN);
    expect(Math.sqrt(p.strip[1]!.t)).toBeCloseTo(Math.sqrt(30 * MIN) / 24, 9);
  });

  it('paper method: Au default measured on both sides above the baseline; Ag default FWHM ≈ 87 nm', () => {
    const au = previewOutcome(defaultSimParams('au-turkevich')).final;
    expect(au.fwhmMethod).toBe('full');
    expect(au.fwhm!).toBeGreaterThan(35);
    expect(au.fwhm!).toBeLessThan(70);
    const ag = previewOutcome(defaultSimParams('ag-nabh4')).final;
    expect(ag.fwhmMethod).toBe('full');
    expect(ag.fwhm!).toBeGreaterThan(84);
    expect(ag.fwhm!).toBeLessThan(90);
  });
});
