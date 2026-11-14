import { describe, expect, it } from 'vitest';
import { BENCH } from '../../../data/apparatus';
import { addNaCl, defaultSimParams, reactorFrames, simulate } from '../../../engine/synthesis';
import { formatSci } from '../../../lib/units';
import { sanitizeRun } from '../../../store/runStore';
import { colourNameAr, logLine, noticeableChange, observationLog } from '../observations';
import { liquidOpacity, reactorSetup } from '../reactorSetup';
import {
  addedShare,
  additionOf,
  autoAliquotTimes,
  beamRemaining,
  beamVisibility,
  dropsBetween,
  dropTimes,
  durationAfterSalt,
  fmtClock,
  frameAt,
  heatingDuration,
  MAX_VISIBLE_DROPS,
  mergeFrames,
  rackSlots,
  SPARK,
  temperatureAt,
  type LiveFrame,
} from '../runModel';

// Silver frames are the costliest (energy-space broadening at every sample), so its runs are short:
// the colour changes within the first minutes, and salt at 1 min precipitates well within 15 min.
const AG_SHORT = 300;
const AG_SALTED = 900;
const SALT = [addNaCl(0.1, 60)];

// Frame sets are costly (Mie at every sample): each one is computed once for the whole file.
const cache = new Map<string, LiveFrame[]>();
const framesOf = (id: Parameters<typeof defaultSimParams>[0], events = [] as ReturnType<typeof addNaCl>[], durationS?: number) => {
  const key = JSON.stringify([id, events, durationS]);
  const hit = cache.get(key);
  if (hit) return hit;
  const p = defaultSimParams(id);
  const sim = simulate(durationS ? { ...p, durationS } : p, events);
  const frames = reactorFrames(sim, SPARK).map((f) => ({ ...f, opacity: liquidOpacity(f.meanAbsorbance) }));
  cache.set(key, frames);
  return frames;
};

describe('frame interpolation', () => {
  const frames = framesOf('pt-nabh4');

  it('returns the samples themselves at sample times and clamps outside', () => {
    expect(frameAt(frames, 25)?.flaskHex).toBe(frames[5]?.flaskHex);
    expect(frameAt(frames, -10)).toBe(frames[0]);
    expect(frameAt(frames, 1e6)).toBe(frames[frames.length - 1]);
    expect(frameAt([], 3)).toBeNull();
  });

  it('interpolates linearly between two samples', () => {
    const a = frames[2] as LiveFrame;
    const b = frames[3] as LiveFrame;
    const mid = frameAt(frames, (a.t + b.t) / 2) as LiveFrame;
    expect(mid.state.X).toBeCloseTo((a.state.X + b.state.X) / 2, 12);
    expect(mid.scattering.mu).toBeCloseTo((a.scattering.mu + b.scattering.mu) / 2, 15);
    expect(mid.spark[40]).toBeCloseTo(((a.spark[40] as number) + (b.spark[40] as number)) / 2, 12);
    expect(mid.flaskHex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps old frames before an intervention and takes the new ones after', () => {
    const fresh = framesOf('pt-nabh4', [addNaCl(0.1, 600)], 2400).filter((f) => f.t >= 600);
    const merged = mergeFrames(frames, fresh, 600);
    expect(merged.filter((f) => f.t < 600)).toHaveLength(120);
    expect(merged[120]).toBe(fresh[0]);
    expect(merged[merged.length - 1]?.t).toBe(2400);
  });
});

describe('aliquots', () => {
  it('silver at ×10: seven automatic aliquots at 0, 5, …, 30 min', () => {
    const setup = reactorSetup(defaultSimParams('ag-nabh4'));
    const taken: number[] = [];
    // Steps of a 60 fps clock at ×10 speed.
    let t = 0;
    const step = 10 / 60;
    while (t < setup.durationS) {
      const next = Math.min(setup.durationS, t + step);
      for (const m of autoAliquotTimes(t, next, setup.aliquotIntervalS, setup.durationS)) if (!taken.includes(m)) taken.push(m);
      t = next;
    }
    expect(taken).toEqual([0, 300, 600, 900, 1200, 1500, 1800]);
    expect(setup.vialCount).toBe(7);
    expect(rackSlots(setup, 3)).toBe(7);
    expect(rackSlots(setup, 9)).toBe(9);
    expect(rackSlots(setup, 40)).toBe(12);
  });

  it('includes t = 0 when the clock leaves the heating stage', () => {
    expect(autoAliquotTimes(-0.4, 0.2, 300, 1800)).toEqual([0]);
    expect(autoAliquotTimes(0.2, 0.4, 300, 1800)).toEqual([]);
  });
});

describe('addition and heating', () => {
  it('draws at most 60 drops spread over the addition time', () => {
    const p = defaultSimParams('ag-nabh4');
    const add = additionOf(reactorSetup(p), p);
    const times = dropTimes(add);
    expect(times).toHaveLength(MAX_VISIBLE_DROPS);
    expect(times[0]).toBeGreaterThan(0);
    expect(times[times.length - 1]).toBeLessThan(add.additionTime);
    expect(dropsBetween(times, 0, add.additionTime)).toHaveLength(MAX_VISIBLE_DROPS);
    expect(addedShare(add, add.additionTime / 2)).toBeCloseTo(0.5, 9);
  });

  it('pours the citrate in one shot at t = 0', () => {
    const p = defaultSimParams('au-turkevich');
    const add = additionOf(reactorSetup(p), p);
    expect(dropTimes(add)).toEqual([0]);
    expect(addedShare(add, -1)).toBe(0);
    expect(addedShare(add, 0)).toBe(1);
  });

  it('heats gold from room temperature to the boil before t = 0, and not silver', () => {
    const au = reactorSetup(defaultSimParams('au-turkevich'));
    const d = heatingDuration(au);
    expect(d).toBeCloseTo((au.temperatureK - BENCH.ambient.value) / BENCH.heatingRate.value, 9);
    expect(temperatureAt(au, -d)).toBeCloseTo(BENCH.ambient.value, 9);
    expect(temperatureAt(au, -d / 2)).toBeGreaterThan(BENCH.ambient.value);
    expect(temperatureAt(au, 0)).toBe(au.temperatureK);
    expect(heatingDuration(reactorSetup(defaultSimParams('ag-nabh4')))).toBe(0);
  });

  it('extends the run after salt so the aggregates can settle', () => {
    expect(durationAfterSalt(1800, 600)).toBe(1800);
    expect(durationAfterSalt(1800, 1500)).toBeGreaterThan(1800);
  });
});

describe('laser beam', () => {
  it('is proportional to N·C_sca when faint and saturates when dense', () => {
    expect(beamVisibility(0)).toBe(0);
    expect(beamVisibility(2e-5) / beamVisibility(1e-5)).toBeCloseTo(2, 2);
    expect(beamVisibility(1)).toBeGreaterThan(0.99);
  });

  it('fades with depth by Beer–Lambert', () => {
    expect(beamRemaining(1, 1)).toBeCloseTo(0.1, 9);
    expect(beamRemaining(0, 5)).toBe(1);
  });

  it('is faint for small particles and clear for aggregates', () => {
    const ag = framesOf('ag-nabh4', [], AG_SHORT);
    const pt = framesOf('pt-nabh4');
    const salted = framesOf('ag-nabh4', SALT, AG_SALTED);
    const at = (fs: LiveFrame[], t: number) => beamVisibility((frameAt(fs, t) as LiveFrame).scattering.mu);
    expect(at(pt, 1800)).toBeLessThan(0.01);
    expect(at(ag, AG_SHORT)).toBeLessThan(0.5);
    expect(at(salted, 300)).toBeGreaterThan(0.9);
  });
});

describe('observation log', () => {
  it('names the colours of the three syntheses', () => {
    expect(colourNameAr({ L: 100, C: 0, h: 0 })).toBe('شفاف عديم اللون');
    expect(colourNameAr({ L: 56, C: 87, h: 74 })).toBe('أصفر غامق');
    expect(colourNameAr({ L: 31, C: 62, h: 58 })).toBe('بني محمرّ');
    expect(colourNameAr({ L: 10, C: 45, h: 24 })).toBe('أحمر خمري داكن');
    expect(colourNameAr({ L: 65, C: 38, h: 80 })).toBe('بني فاتح');
    expect(colourNameAr({ L: 37, C: 46, h: 276 })).toBe('أزرق');
    expect(colourNameAr({ L: 3, C: 9, h: 323 })).toBe('أسود تقريباً');
  });

  it('logs on a noticeable lightness or hue change only', () => {
    expect(noticeableChange({ L: 60, C: 40, h: 80 }, { L: 63, C: 42, h: 84 })).toBe(false);
    expect(noticeableChange({ L: 60, C: 40, h: 80 }, { L: 50, C: 40, h: 80 })).toBe(true);
    expect(noticeableChange({ L: 60, C: 40, h: 80 }, { L: 60, C: 40, h: 40 })).toBe(true);
    // Hue is meaningless for near-grey colours.
    expect(noticeableChange({ L: 95, C: 2, h: 10 }, { L: 95, C: 3, h: 200 })).toBe(false);
  });

  it('silver: clear, then yellow, then darker', () => {
    const log = observationLog(framesOf('ag-nabh4', [], AG_SHORT), { reductantAr: 'NaBH₄', events: [] });
    expect(log[0]).toEqual({ t: 0, text: 'بدأت إضافة NaBH₄، والمحلول شفاف عديم اللون' });
    const texts = log.map((e) => e.text);
    const yellow = texts.findIndex((x) => x.includes('أصفر'));
    const brown = texts.findIndex((x) => x.includes('بني'));
    expect(yellow).toBeGreaterThan(0);
    expect(brown).toBeGreaterThan(yellow);
    expect(logLine({ t: 45, text: 'تغيّر اللون إلى أصفر غامق' })).toBe('t = 0:45 — تغيّر اللون إلى أصفر غامق');
  });

  it('platinum: pale yellow, then brown', () => {
    const texts = observationLog(framesOf('pt-nabh4'), { reductantAr: 'NaBH₄', events: [] }).map((e) => e.text);
    expect(texts.some((x) => x.includes('أصفر'))).toBe(true);
    expect(texts[texts.length - 1]).toContain('بني');
  });

  it('notes the salt and the precipitate', () => {
    const log = observationLog(framesOf('ag-nabh4', SALT, AG_SALTED), { reductantAr: 'NaBH₄', events: SALT });
    expect(log.find((e) => e.t === 60 && e.text.includes('NaCl'))?.text).toBe('أُضيف NaCl حتى 100 mM');
    const sediment = log.find((e) => e.text.includes('راسب'));
    expect(sediment?.t).toBeGreaterThan(60);
  });

  it('formats times as m:ss', () => {
    expect(fmtClock(0)).toBe('0:00');
    expect(fmtClock(65)).toBe('1:05');
    expect(fmtClock(-150)).toBe('−2:30');
  });
});

describe('saved runs', () => {
  const good = {
    id: 'r1',
    experimentId: 'ag-nabh4',
    params: defaultSimParams('ag-nabh4'),
    events: [{ type: 'addNaCl', t: 600, concentration: 0.05 }, { type: 'bogus' }],
    createdAt: 1,
    aliquots: [
      {
        id: 'a1',
        t: 300,
        dilutionFactor: 81,
        vialHex: '#fefef6',
        auto: true,
        state: { ...simulate(defaultSimParams('ag-nabh4')).points[60] },
      },
      { id: 'bad', t: 'x' },
    ],
    log: [{ t: 0, text: 'بداية' }, { t: 'no' }],
    simTime: 320,
  };

  it('keeps valid fields and drops malformed entries', () => {
    const r = sanitizeRun(JSON.parse(JSON.stringify(good)));
    expect(r?.events).toEqual([{ type: 'addNaCl', t: 600, concentration: 0.05 }]);
    expect(r?.aliquots.map((a) => a.id)).toEqual(['a1']);
    expect(r?.log).toEqual([{ t: 0, text: 'بداية' }]);
    expect(r?.simTime).toBe(320);
  });

  it('rejects unknown experiments and broken parameters', () => {
    expect(sanitizeRun({ ...good, experimentId: 'cu' })).toBeNull();
    expect(sanitizeRun({ ...good, params: { ...good.params, durationS: -1 } })).toBeNull();
    expect(sanitizeRun(null)).toBeNull();
  });
});

describe('scientific notation', () => {
  it('uses Western digits and superscript exponents', () => {
    expect(formatSci(9.04e12)).toBe('9.0 × 10¹²');
    expect(formatSci(7.48e-3)).toBe('7.5 × 10⁻³');
    expect(formatSci(9.96e5)).toBe('1.0 × 10⁶');
    expect(formatSci(0)).toBe('0');
  });
});
