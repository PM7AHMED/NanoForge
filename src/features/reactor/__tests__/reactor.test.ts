import { describe, expect, it } from 'vitest';
import { ERLENMEYERS } from '../../../data/apparatus';
import { defaultSimParams } from '../../../engine/synthesis';
import { flaskFor, flaskShape, heightForVolume, innerProfile, radiusAt, volumeBelow } from '../flaskGeometry';
import {
  framePose,
  projectToFrame,
  safeAreaOffset,
  visibleHeight,
  type CameraPose,
  type Frame,
  type SetGeometry,
} from '../scene/layout';
import { safeAreaFrom } from '../safeArea';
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

describe('reactor camera framing', () => {
  // 250 mL flask on the hot plate, burette tip 1.6 cm above the rim; key points as the scene builds them.
  const g: SetGeometry = {
    fx: 0,
    fz: -3.5,
    plateTop: 11.3,
    flaskHeight: 14.5,
    tipY: 27.4,
    keyPoints: [
      [0, 28.4, -3.5],
      [-4.25, 25.8, -3.5],
      [4.25, 25.8, -3.5],
      [-10, 0, 14],
      [10, 0, 14],
      [-10, 10.8, 14],
      [10, 10.8, 14],
      [-23.5, 0, 8.5],
      [-18, 0, 8.5],
      [-23.5, 8.7, -6.5],
      [-16, 0, -16],
    ],
  };
  const wide: Frame = { width: 1870, height: 880, safe: { left: 300, top: 0, right: 1530, bottom: 810 } };
  const narrow: Frame = { width: 1318, height: 620, safe: { left: 300, top: 0, right: 990, bottom: 560 } };
  const geom = (p: CameraPose) => {
    const dx = p.position[0] - p.target[0];
    const dy = p.position[1] - p.target[1];
    const dz = p.position[2] - p.target[2];
    const d = Math.hypot(dx, dy, dz);
    return { d, tilt: (Math.asin(dy / d) * 180) / Math.PI };
  };
  const allClear = (p: CameraPose, f: Frame) =>
    g.keyPoints.every((k) => {
      const s = projectToFrame(k, p, f);
      return s !== null && s[0] >= f.safe.left && s[0] <= f.safe.right && s[1] >= f.safe.top && s[1] <= f.safe.bottom;
    });

  it('makes the flask the hero when the safe area allows it', () => {
    const tall: Frame = { width: 1870, height: 1000, safe: { left: 100, top: 0, right: 1770, bottom: 960 } };
    const p = framePose('overview', g, tall);
    const share = g.flaskHeight / visibleHeight(geom(p).d);
    expect(share).toBeGreaterThanOrEqual(0.35);
    expect(share).toBeLessThanOrEqual(0.4);
    expect(allClear(p, tall)).toBe(true);
  });

  it('backs off until every key point is in the safe area', () => {
    for (const f of [wide, narrow]) {
      const p = framePose('overview', g, f);
      expect(allClear(p, f)).toBe(true);
      expect(g.flaskHeight / visibleHeight(geom(p).d)).toBeGreaterThan(0.2);
    }
  });

  it('projects the target to the centre of the safe area', () => {
    const p = framePose('overview', g, wide);
    const s = projectToFrame(p.target, p, wide) as [number, number];
    expect(s[0]).toBeCloseTo((300 + 1530) / 2, 6);
    expect(s[1]).toBeCloseTo(405, 6);
  });

  it('looks down gently, from about shoulder height', () => {
    const p = framePose('overview', g, wide);
    const { tilt } = geom(p);
    expect(tilt).toBeGreaterThanOrEqual(8);
    expect(tilt).toBeLessThanOrEqual(12);
    expect(p.position[1]).toBeGreaterThan(g.plateTop + 0.4 * g.flaskHeight);
    expect(p.position[1]).toBeLessThan(g.plateTop + g.flaskHeight * 1.5);
  });

  it('fills the safe area with the flask and tip in the close-up', () => {
    const p = framePose('flask', g, wide);
    const { d } = geom(p);
    const safeShare = (wide.safe.bottom - wide.safe.top) / wide.height;
    const span = g.tipY + 1.5 - (g.plateTop - 1);
    expect(span / (visibleHeight(d) * safeShare)).toBeCloseTo(0.85, 6);
    expect(d).toBeLessThan(geom(framePose('overview', g, wide)).d);
  });

  it('centres the target in the safe area', () => {
    const [ox, oy] = safeAreaOffset(wide);
    expect(wide.width / 2 - ox).toBeCloseTo((300 + 1530) / 2, 9);
    expect(wide.height / 2 - oy).toBeCloseTo(405, 9);
  });

  it('lets the low set use the width under panels that end higher up', () => {
    const base = { width: 1318, height: 620 };
    const safe = { left: 300, top: 0, right: 990, bottom: 560 };
    const tall = [
      { left: 0, top: 0, right: 300, bottom: 620 },
      { left: 990, top: 0, right: 1318, bottom: 620 },
    ];
    const short = tall.map((o) => ({ ...o, bottom: 200 }));
    const blocked = geom(framePose('overview', g, { ...base, safe: { ...safe, obstacles: tall } })).d;
    const free = geom(framePose('overview', g, { ...base, safe: { ...safe, obstacles: short } })).d;
    expect(free).toBeLessThan(blocked);
  });
});

describe('reactor safe area', () => {
  const stage = { width: 1600, height: 900 };
  const timeline = { left: 12, top: 820, right: 1588, bottom: 888 };
  const readings = { left: 12, top: 12, right: 292, bottom: 500 };
  const control = { left: 1268, top: 12, right: 1588, bottom: 700 };

  it('lies between the open panels and above the timeline', () => {
    const s = safeAreaFrom(stage, [readings, control], timeline, true);
    expect(s).toMatchObject({ left: 304, top: 0, right: 1256, bottom: 808 });
    expect(s.obstacles).toHaveLength(2);
  });

  it('frees a side when its panel folds to the title bar', () => {
    const folded = { ...control, bottom: 60 };
    const s = safeAreaFrom(stage, [readings, folded], timeline, true);
    expect(s.right).toBe(1600);
    expect(s.top).toBe(0);
    expect(s.obstacles).toHaveLength(2);
  });

  it('treats panels as bottom sheets on phones', () => {
    const sheet = { left: 12, top: 400, right: 363, bottom: 808 };
    const s = safeAreaFrom({ width: 375, height: 900 }, [sheet], timeline, false);
    expect(s).toMatchObject({ left: 0, top: 0, right: 375, bottom: 388 });
  });
});
