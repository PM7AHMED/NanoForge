import { describe, expect, it } from 'vitest';
import { BENCH, ERLENMEYERS, FLASK_FILL, GLASSWARE, VISIBLE_RANGE } from '../apparatus';
import { CIE_1931_2DEG, CIE_D65, CIELAB, SRGB } from '../color';
import { METALS_AT_SIZE, SERIES_LIMITS, SERIES_VARIABLES } from '../compare';
import { CONSTANTS } from '../constants';
import { DAMPING_A, DRUDE } from '../drude';
import { EXPERIMENTS, STOCK_SIZING } from '../experiments';
import { WATER } from '../medium';
import { METALS } from '../metals';
import { REAGENT_IDS, REAGENTS } from '../reagents';
import { PPE, WASTE } from '../safety';
import {
  AG_MODEL,
  AGGREGATE_BANDS,
  AU_MODEL,
  COLLOID_STABILITY,
  ELECTRON_BALANCE,
  PRECURSOR_BANDS,
  PREVIEW,
  PT_MODEL,
  SIMULATION,
  TYNDALL,
  VIEWS,
} from '../synthesis';
import { TEM } from '../tem';
import { HAISS, UVVIS } from '../uvvis';

/**
 * CLAUDE.md rule 2: no invented numbers.
 * Walks a data tree and reports every object that holds a value (a number,
 * or a `value` field of any kind) without a non-empty `source` and a boolean
 * `isApproximate` sitting right next to it.
 */
function findUnsourced(node: unknown, path: string, out: string[]): void {
  if (Array.isArray(node)) {
    node.forEach((item, i) => findUnsourced(item, `${path}[${i}]`, out));
    return;
  }
  if (node === null || typeof node !== 'object') return;

  const record = node as Record<string, unknown>;
  const holdsValue =
    'value' in record || Object.values(record).some((v) => typeof v === 'number');

  if (holdsValue) {
    const hasSource = typeof record.source === 'string' && record.source.trim().length > 0;
    const hasFlag = typeof record.isApproximate === 'boolean';
    if (!hasSource || !hasFlag) out.push(path);
  }

  for (const [key, child] of Object.entries(record)) {
    findUnsourced(child, `${path}.${key}`, out);
  }
}

describe('every value in the data files has a source', () => {
  it.each([
    ['METALS', METALS],
    ['REAGENTS', REAGENTS],
    ['EXPERIMENTS', EXPERIMENTS],
    ['CONSTANTS', CONSTANTS],
    ['WATER', WATER],
    ['DRUDE', DRUDE],
    ['DAMPING_A', DAMPING_A],
    ['ELECTRON_BALANCE', ELECTRON_BALANCE],
    ['AG_MODEL', AG_MODEL],
    ['AU_MODEL', AU_MODEL],
    ['PT_MODEL', PT_MODEL],
    ['PRECURSOR_BANDS', PRECURSOR_BANDS],
    ['AGGREGATE_BANDS', AGGREGATE_BANDS],
    ['COLLOID_STABILITY', COLLOID_STABILITY],
    ['SIMULATION', SIMULATION],
    ['VIEWS', VIEWS],
    ['TYNDALL', TYNDALL],
    ['PREVIEW', PREVIEW],
    ['UVVIS', UVVIS],
    ['HAISS', HAISS],
    ['TEM', TEM],
    ['SERIES_VARIABLES', SERIES_VARIABLES],
    ['SERIES_LIMITS', SERIES_LIMITS],
    ['METALS_AT_SIZE', METALS_AT_SIZE],
    ['STOCK_SIZING', STOCK_SIZING],
    ['ERLENMEYERS', ERLENMEYERS],
    ['FLASK_FILL', FLASK_FILL],
    ['BENCH', BENCH],
    ['GLASSWARE', GLASSWARE],
    ['VISIBLE_RANGE', VISIBLE_RANGE],
    ['PPE', PPE],
    ['WASTE', WASTE],
    ['SRGB', SRGB],
    ['CIELAB', CIELAB],
    ['CIE_1931_2DEG', { value: 'table', source: CIE_1931_2DEG.source, isApproximate: CIE_1931_2DEG.isApproximate }],
    ['CIE_D65', { value: 'table', source: CIE_D65.source, isApproximate: CIE_D65.isApproximate }],
  ])('%s', (name, data) => {
    const missing: string[] = [];
    findUnsourced(data, name, missing);
    expect(missing).toEqual([]);
  });

  it('detects a missing source (the check itself works)', () => {
    const missing: string[] = [];
    findUnsourced({ a: { value: 1, source: '', isApproximate: false }, b: { n: 2 } }, 'x', missing);
    expect(missing).toEqual(['x.a', 'x.b']);
  });

  it('every reagent has a molar mass and an Arabic hazard text with a source', () => {
    for (const id of REAGENT_IDS) {
      const reagent = REAGENTS[id];
      expect(reagent.molarMass.value).toBeGreaterThan(0);
      expect(reagent.hazard.value.length).toBeGreaterThan(0);
      expect(reagent.hazard.source.length).toBeGreaterThan(0);
    }
  });

  it('every experiment names the source of its protocol', () => {
    for (const exp of Object.values(EXPERIMENTS)) {
      expect(exp.source.length).toBeGreaterThan(0);
      expect(typeof exp.isApproximate).toBe('boolean');
    }
  });
});

describe('calibrated parameters', () => {
  it('are approximate and name what they were fitted to', () => {
    const calibrated: unknown[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (node === null || typeof node !== 'object') return;
      const r = node as Record<string, unknown>;
      if (r.calibrated === true) calibrated.push(r);
      Object.values(r).forEach(walk);
    };
    walk([AG_MODEL, AU_MODEL, PT_MODEL]);
    expect(calibrated.length).toBeGreaterThanOrEqual(5);
    for (const c of calibrated as { isApproximate: boolean; calibrationTarget: string }[]) {
      expect(c.isApproximate).toBe(true);
      expect(c.calibrationTarget.length).toBeGreaterThan(10);
    }
  });
});
