import { describe, expect, it } from 'vitest';
import { ERLENMEYERS } from '../../../data/apparatus';
import { defaultSimParams } from '../../../engine/synthesis';
import { flaskFor, flaskShape, heightForVolume, innerProfile, radiusAt, volumeBelow } from '../flaskGeometry';
import { attenuationDistance, liquidOpacity, meanVisibleAbsorbance, reactorSetup } from '../reactorSetup';

describe('Erlenmeyer flask geometry', () => {
  const shape = flaskShape(flaskFor(0.25));

  it.each(ERLENMEYERS.map((f) => [f.capacity.value, f] as const))('%s L holds its capacity at the shoulder, below the rim', (_, f) => {
    const s = flaskShape(f);
    expect(volumeBelow(s, s.shoulderHeight)).toBeCloseTo(f.capacity.value, 5);
    expect(s.shoulderHeight).toBeGreaterThan(s.heelRadius * 2);
    expect(s.shoulderHeight).toBeLessThan(s.innerHeight);
    for (const g of f.graduations.value) expect(g).toBeLessThan(f.capacity.value);
  });

  it('picks the smallest flask that holds the volume', () => {
    expect(flaskFor(0.022).capacity.value).toBe(0.05);
    expect(flaskFor(0.0525).capacity.value).toBe(0.1);
    expect(flaskFor(0.225).capacity.value).toBe(0.25);
    expect(flaskFor(9).capacity.value).toBe(0.25);
  });

  it('integrates a cylinder exactly', () => {
    const cyl = { bodyRadius: 0.05, neckRadius: 0.05, heelRadius: 1e-9, shoulderHeight: 0.05 };
    expect(volumeBelow(cyl, 0.1)).toBeCloseTo(Math.PI * 0.05 ** 2 * 0.1 * 1000, 6);
  });

  it('inverts volume to height', () => {
    for (const v of [0.005, 0.02, 0.05, 0.2, 0.25]) {
      expect(volumeBelow(shape, heightForVolume(shape, v))).toBeCloseTo(v, 6);
    }
    expect(heightForVolume(shape, 0)).toBe(0);
    expect(heightForVolume(shape, 10)).toBe(shape.innerHeight);
  });

  it('narrows from the base to the neck', () => {
    expect(radiusAt(shape, 0.02)).toBeGreaterThan(radiusAt(shape, 0.06));
    expect(radiusAt(shape, shape.innerHeight)).toBeCloseTo(shape.neckRadius, 9);
    const p = innerProfile(shape);
    expect(p[0]).toEqual([0, 0]);
    for (let i = 1; i < p.length; i++) expect((p[i] as number[])[1]).toBeGreaterThanOrEqual((p[i - 1] as number[])[1] as number);
  });
});

describe('reactor setup per experiment', () => {
  it('starts silver at 200 mL with a burette and the heater off', () => {
    const s = reactorSetup(defaultSimParams('ag-nabh4'));
    expect(s.initialVolumeL).toBeCloseTo(0.2, 9);
    expect(s.finalVolumeL).toBeCloseTo(0.225, 9);
    expect(s.tool).toBe('burette');
    expect(s.heat).toBe(0);
    expect(s.boiling).toBe(false);
    expect(s.vialCount).toBe(6);
    expect(s.flask.capacity.value).toBe(0.25);
  });

  it('starts gold at 20 mL with a pipette, heated to boiling', () => {
    const s = reactorSetup(defaultSimParams('au-turkevich'));
    expect(s.initialVolumeL).toBeCloseTo(0.02, 9);
    expect(s.tool).toBe('pipette');
    expect(s.heat).toBe(1);
    expect(s.boiling).toBe(true);
    expect(s.flask.capacity.value).toBe(0.05);
  });

  it('gives platinum a burette for NaBH₄', () => {
    const s = reactorSetup(defaultSimParams('pt-nabh4'));
    expect(s.tool).toBe('burette');
    expect(s.addedReagent).toBe('NaBH4');
    expect(s.initialVolumeL).toBeCloseTo(0.051, 9);
  });

  it('heats partially below boiling', () => {
    const p = { ...defaultSimParams('au-turkevich'), temperatureK: 273.15 + 60 };
    const s = reactorSetup(p);
    expect(s.heat).toBeGreaterThan(0.4);
    expect(s.heat).toBeLessThan(0.6);
    expect(s.boiling).toBe(false);
  });
});

describe('liquid opacity', () => {
  it('averages absorbance over 380–780 nm only', () => {
    const wl = [300, 380, 500, 780, 800];
    expect(meanVisibleAbsorbance(wl, [9, 1, 2, 3, 9])).toBeCloseTo(2, 9);
  });

  it('rises with absorbance between its floor and ceiling', () => {
    expect(liquidOpacity(0)).toBeCloseTo(0.22, 9);
    expect(liquidOpacity(1)).toBeGreaterThan(liquidOpacity(0.2));
    expect(liquidOpacity(50)).toBeCloseTo(0.94, 6);
    expect(liquidOpacity(Number.NaN)).toBeCloseTo(0.22, 9);
  });
});

describe('liquid attenuation (Beer–Lambert)', () => {
  it('equals the path at A = 1 and shortens as A grows', () => {
    expect(attenuationDistance(1, 8)).toBeCloseTo(8, 9);
    expect(attenuationDistance(2, 8)).toBeCloseTo(4, 9);
    expect(attenuationDistance(0.5, 8)).toBeGreaterThan(attenuationDistance(1, 8));
  });

  it('stays finite for clear water and bad input', () => {
    expect(attenuationDistance(0, 8)).toBeCloseTo(800, 6);
    expect(attenuationDistance(Number.NaN, 8)).toBeCloseTo(800, 6);
  });
});
