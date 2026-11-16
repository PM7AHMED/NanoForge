import { describe, expect, it } from 'vitest';
import { haissFromPeak } from '../../analysis';
import { defaultSimParams, previewOutcome, simulate } from '..';

/** Regression tests for the Prompt 10 scientific review (docs/review.md). */
describe('review fixes', () => {
  it('Au below completion at the end of the session is "incomplete" with a warning', () => {
    const p = { ...defaultSimParams('au-turkevich'), temperatureK: 273.15 + 70 };
    const sim = simulate(p);
    const end = sim.points.at(-1)!;
    expect(end.X).toBeLessThan(0.95);
    expect(end.status).toBe('incomplete');
    expect(sim.warnings.map((w) => w.code)).toContain('au-incomplete');
  });

  it('Au at the default boil stays normal', () => {
    const sim = simulate(defaultSimParams('au-turkevich'));
    expect(sim.points.at(-1)!.status).toBe('normal');
    expect(sim.warnings.map((w) => w.code)).not.toContain('au-incomplete');
  });

  it('a precipitated Ag run reports no plasmon peak from its almost empty spectrum', () => {
    const p = defaultSimParams('ag-nabh4');
    p.reagents.NaBH4 = { ...p.reagents.NaBH4!, additionTime: 0 };
    const out = previewOutcome(p);
    expect(out.final.status).toBe('precipitated');
    expect(out.final.lambdaMax).toBeNull();
  });

  it('Haiss peak formula gives no negative diameter just above λ₀', () => {
    expect(haissFromPeak(513).d).toBeNull();
    expect(haissFromPeak(531.2).d).toBeCloseTo(49.9, 0);
  });
});
