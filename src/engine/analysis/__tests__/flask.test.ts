import { describe, expect, it } from 'vitest';
import { ERLENMEYERS, FLASK_FILL } from '../../../data/apparatus';
import { EXPERIMENTS, type ExperimentId } from '../../../data/experiments';
import { reactionFlask } from '../flask';

const mL = (v: number) => v / 1000;

describe('reaction flask choice', () => {
  it('offers 50, 100, 250, 500 and 1000 mL Erlenmeyers', () => {
    expect(ERLENMEYERS.map((f) => Math.round(f.capacity.value * 1000))).toEqual([50, 100, 250, 500, 1000]);
  });

  it('picks the smallest flask that stays at most 60% full', () => {
    expect(FLASK_FILL.maxFill.value).toBe(0.6);
    expect(reactionFlask(mL(22)).spec.capacity.value).toBe(0.05); // Au default, 44%
    expect(reactionFlask(mL(30)).spec.capacity.value).toBe(0.05); // exactly 60%
    expect(reactionFlask(mL(31)).spec.capacity.value).toBe(0.1);
    expect(reactionFlask(mL(52.5)).spec.capacity.value).toBe(0.1); // Pt default, 52.5%
    expect(reactionFlask(mL(100)).spec.capacity.value).toBe(0.25);
    expect(reactionFlask(mL(225)).spec.capacity.value).toBe(0.5); // Ag default, 45%
    expect(reactionFlask(mL(450)).spec.capacity.value).toBe(1); // Ag largest design, 45%
    expect(reactionFlask(mL(22)).fill).toBeCloseTo(0.44, 9);
  });

  it('falls back to the largest flask and flags it when nothing fits', () => {
    const c = reactionFlask(mL(800));
    expect(c.spec.capacity.value).toBe(1);
    expect(c.overFull).toBe(true);
    expect(reactionFlask(mL(225)).overFull).toBe(false);
  });

  it('handles zero and invalid volumes', () => {
    expect(reactionFlask(0).spec.capacity.value).toBe(0.05);
    expect(reactionFlask(Number.NaN).fill).toBe(0);
  });

  it('never overfills at the designer limits of any experiment', () => {
    for (const id of Object.keys(EXPERIMENTS) as ExperimentId[]) {
      const total = EXPERIMENTS[id].steps.reduce((sum, s) => sum + s.volume.max, 0);
      const c = reactionFlask(total);
      expect(c.overFull, id).toBe(false);
      expect(c.fill, id).toBeLessThanOrEqual(FLASK_FILL.maxFill.value + 1e-9);
    }
  });
});
