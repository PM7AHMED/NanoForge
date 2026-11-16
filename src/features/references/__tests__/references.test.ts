import md from '../../../../docs/model.md?raw';
import { describe, expect, it } from 'vitest';
import { AG_MODEL } from '../../../data/synthesis';
import { buildConstantGroups, formatValue } from '../constantsTable';
import { dataDownloads, EQUATIONS, LITERATURE } from '../content';
import { parseInline, parseMarkdown } from '../markdown';

describe('constants table', () => {
  const groups = buildConstantGroups();
  const rows = groups.flatMap((g) => g.rows);

  it('is generated from the data files, every row with a source and a finite value', () => {
    expect(rows.length).toBeGreaterThan(150);
    for (const r of rows) {
      expect(r.source.trim().length, r.path).toBeGreaterThan(0);
      expect(r.value, r.path).not.toMatch(/NaN|undefined|—$/);
    }
  });

  it('marks calibrated values and shows them as in the data file', () => {
    const nLocal = rows.find((r) => r.path === 'AG_MODEL.nLocal');
    expect(nLocal?.calibrated).toBe(true);
    expect(nLocal?.isApproximate).toBe(true);
    expect(nLocal?.value).toBe(String(AG_MODEL.nLocal.value));
    expect(rows.filter((r) => r.calibrated).length).toBeGreaterThanOrEqual(5);
  });

  it('converts internal units for display (L → mL, mol/L → mM, K → °C)', () => {
    const v = rows.find((r) => r.path === "EXPERIMENTS.ag-nabh4.steps[0].volume");
    expect(v).toMatchObject({ value: '100', unit: 'mL', limits: '50–200' });
    const t = rows.find((r) => r.path === 'AU_MODEL.temperatureRef');
    expect(t).toMatchObject({ value: '100', unit: '°C' });
    const c = rows.find((r) => r.path === 'AU_MODEL.frens.citrateConcentration');
    expect(c).toMatchObject({ value: '38.8', unit: 'mM' });
  });

  it('has unique paths', () => {
    expect(new Set(rows.map((r) => r.path)).size).toBe(rows.length);
  });

  it('formats values with significant figures', () => {
    expect(formatValue(6.02214076e23)).toBe('6.02 × 10²³');
    expect(formatValue(0.0216)).toBe('0.0216');
    expect(formatValue(1239.84198)).toBe('1239.8');
  });
});

describe('references content', () => {
  it('has the required equations', () => {
    const ids = EQUATIONS.map((e) => e.id);
    for (const id of ['mie', 'size', 'beer', 'lognormal', 'x', 'd', 'sigma', 'color', 'ssa']) expect(ids).toContain(id);
    for (const e of EQUATIONS) expect(e.source.length).toBeGreaterThan(5);
  });

  it('every reference has a DOI or a link, and the data downloads come from the JSON files', () => {
    for (const r of LITERATURE) expect(Boolean(r.doi || r.url)).toBe(true);
    const d = dataDownloads();
    expect(d.length).toBe(5);
    for (const x of d) expect(x.url).toMatch(/^https:\/\//);
  });
});

describe('model.md reader', () => {
  it('reads inline math, code and bold', () => {
    expect(parseInline('a $x$ `y` **b $z$**').map((p) => p.kind)).toEqual(['text', 'math', 'text', 'code', 'text', 'bold']);
  });

  it('parses docs/model.md into headings, tables, lists and display math', () => {
    const blocks = parseMarkdown(md);
    const kinds = new Set(blocks.map((b) => b.kind));
    for (const k of ['heading', 'para', 'list', 'table', 'math', 'quote', 'rule']) expect(kinds).toContain(k);
    // No control characters left from broken escapes (\a, \t) in the source.
    expect(md.includes(String.fromCharCode(7)) || md.includes('\t')).toBe(false);
    // Display math spanning two lines is one block.
    expect(blocks.some((b) => b.kind === 'math' && b.tex.includes('\\tau(T)') && b.tex.includes('E_a'))).toBe(true);
  });
});
