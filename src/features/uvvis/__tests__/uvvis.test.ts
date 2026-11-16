import { describe, expect, it } from 'vitest';
import { localMaxima } from '../../../engine/mie/peaks';
import { addNaCl, simulate, stateAt } from '../../../engine/synthesis';
import type { RunRecord } from '../../../store/runStore';
import { evolutionCaptionAr, statusNoteAr } from '../texts';
import {
  absorbanceAt,
  aliquotLabel,
  defaultDilution,
  defaultRun,
  dilutionFactor,
  measureAliquots,
  processAliquot,
  rangeGrid,
  rangeOf,
  runSources,
  spectraCsv,
} from '../uvvisModel';

const MIN = 60;

type ExpId = Parameters<typeof defaultRun>[0];
const view = (experimentId: ExpId) => ({ dilutionFactor: dilutionFactor(defaultDilution(experimentId)), pathCm: 1 });

/** What the page does for the whole default run: measure in the worker (here directly), then read it. */
function measureRun(experimentId: ExpId, noise = false) {
  const run = defaultRun(experimentId);
  const sim = simulate(run.params, run.events);
  return measureAliquots(sim, run.aliquots, view(experimentId)).map((s) => processAliquot(s, rangeOf(sim.metal), noise));
}

function measure(experimentId: ExpId, t: number, noise = false) {
  const a = measureRun(experimentId, noise).find((x) => x.t === t);
  if (!a) throw new Error(`no aliquot at ${t}`);
  return a;
}

describe('/uvvis page model', () => {
  it('the default silver aliquot at 30 min reads λmax ≈ 400 nm and FWHM ≈ 87 nm', () => {
    const a = measure('ag-nabh4', 30 * MIN);
    if (a.analysis.kind !== 'peak') throw new Error('no peak');
    expect(Math.abs(a.analysis.lambdaMax - 400)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.analysis.width.fwhm - 87)).toBeLessThanOrEqual(1.5);
  });

  it('the t = 0 aliquot of the default silver run is flat, and A(400 nm) grows from one aliquot to the next', () => {
    // Note: from 25 to 30 min A(400) falls by 0.09 % (0.059882 → 0.059826): σg narrows at a fixed
    // median, which removes the larger particles that absorb more per atom, slightly faster than the
    // narrowing broadening sharpens the peak. The test allows that plateau (< 0.1 %) and nothing more.
    const run = measureRun('ag-nabh4');
    const range = rangeOf('Ag');
    const first = run[0]!;
    expect(first.t).toBe(0);
    for (let nm = 350; nm <= 800; nm++) expect(absorbanceAt(first.shown, range, nm)).toBeLessThan(0.002);
    const a400 = run.map((a) => absorbanceAt(a.shown, range, 400));
    for (let i = 1; i < a400.length; i++) expect(a400[i]!).toBeGreaterThan(a400[i - 1]! * (1 - 1e-3));
    for (let i = 1; i < a400.length - 1; i++) expect(a400[i]!).toBeGreaterThan(a400[i - 1]!);
  });

  it('the default silver run stays a normal colloid with no band above 500 nm', () => {
    const range = rangeOf('Ag');
    const wl = rangeGrid(range);
    for (const a of measureRun('ag-nabh4')) {
      expect(a.status).toBe('normal');
      expect(localMaxima(wl, a.shown, 500, 800)).toEqual([]);
    }
  });

  it('each aliquot is measured from its own snapshot, not from the run as it is now', () => {
    const run = defaultRun('ag-nabh4');
    const before = simulate(run.params, []);
    // Salt at 10 min: an aliquot drawn at 5 min keeps its spectrum; one drawn at 20 min shows the aggregates.
    const salted = simulate(run.params, [addNaCl(0.05, 600)]);
    const at5 = { id: 'a5', t: 300, state: stateAt(before, 300) };
    const at20 = { id: 'a20', t: 1200, state: stateAt(salted, 1200) };
    const [m5, m20] = measureAliquots(salted, [at5, at20], view('ag-nabh4'));
    const [ref5] = measureAliquots(before, [{ ...at5, state: null }], view('ag-nabh4'));
    expect(Array.from(m5!.absorbance)).toEqual(Array.from(ref5!.absorbance));
    expect(m20!.state.status).not.toBe('normal');
    // A snapshot taken before any reduction stays flat even when measured with a later time stamp.
    const [flat] = measureAliquots(before, [{ id: 'x', t: 1800, state: stateAt(before, 0) }], view('ag-nabh4'));
    expect(Math.max(...flat!.absorbance)).toBe(0);
  });

  it('status notes: none for a normal colloid; salt and its time named for aggregates', () => {
    expect(statusNoteAr('Ag', 'normal', null)).toBeNull();
    const note = statusNoteAr('Ag', 'aggregating', 600)!;
    expect(note).toContain('NaCl');
    expect(note).toContain('10 min');
    expect(note).toContain('550 nm');
    expect(statusNoteAr('Pt', 'aggregating', null)).not.toContain('nm');
  });

  it('platinum reads "no peak"', () => {
    expect(measure('pt-nabh4', 30 * MIN).analysis.kind).toBe('no-peak');
  });

  it('noise is the same every time for the same aliquot', () => {
    const a = measure('ag-nabh4', 30 * MIN, true);
    const b = measure('ag-nabh4', 30 * MIN, true);
    expect(Array.from(a.shown)).toEqual(Array.from(b.shown));
    expect(Array.from(a.shown)).not.toEqual(Array.from(measure('ag-nabh4', 30 * MIN).shown));
  });

  it('dilution: 5 drops in 20 mL is ×81 (Ag, Orbaek); 20 drops in 4 mL is ×5 (Au, Pt)', () => {
    expect(defaultDilution('ag-nabh4')).toEqual({ drops: 5, diluent: 0.02 });
    expect(dilutionFactor(defaultDilution('ag-nabh4'))).toBeCloseTo(81, 9);
    expect(dilutionFactor(defaultDilution('au-turkevich'))).toBeCloseTo(5, 9);
    expect(dilutionFactor({ drops: 5, diluent: 0 })).toBe(1);
  });

  it('ranges: 300–800 nm for Ag and Au, 200–800 nm for Pt', () => {
    expect(rangeOf('Ag')).toEqual({ min: 300, max: 800 });
    expect(rangeOf('Pt')).toEqual({ min: 200, max: 800 });
    expect(rangeGrid(rangeOf('Au')).length).toBe(501);
  });

  it('default runs: an aliquot at 0 and every 5 min to 30 min; saved runs without aliquots are left out', () => {
    const run = defaultRun('au-turkevich');
    expect(run.aliquots.map((a) => a.t / MIN)).toEqual([0, 5, 10, 15, 20, 25, 30]);
    const saved = { id: 'r1', experimentId: 'ag-nabh4', params: run.params, events: [], createdAt: 1, aliquots: [], log: [], simTime: 0 };
    const sources = runSources([saved as unknown as RunRecord]);
    expect(sources.map((s) => s.key)).toEqual(['default:ag-nabh4', 'default:au-turkevich', 'default:pt-nabh4']);
  });

  it('CSV: a wavelength column and one column per aliquot', () => {
    const a = measure('ag-nabh4', 30 * MIN);
    const b = measure('ag-nabh4', 5 * MIN);
    const csv = spectraCsv(rangeOf('Ag'), [b, a]).trim().split('\n');
    expect(csv[0]).toBe('wavelength_nm,A_t=5min,A_t=30min');
    expect(csv).toHaveLength(502);
    expect(csv[1]!.split(',')).toHaveLength(3);
    expect(csv[1]!.startsWith('300,')).toBe(true);
  });

  it('aliquot labels', () => {
    expect(aliquotLabel(300)).toBe('5 min');
    expect(aliquotLabel(150)).toBe('2:30 min');
  });
});

describe('time-evolution caption follows the aliquot status', () => {
  const a = (t: number, status: 'normal' | 'aggregating' | 'incomplete') => ({ t, label: `${t / 60} min`, status });
  it('narrowing while the silver anneals', () => {
    expect(evolutionCaptionAr('Ag', [a(300, 'normal'), a(600, 'normal')])).toContain('تضيق القمة');
  });
  it('widening once the colloid aggregates, naming the first aggregated aliquot', () => {
    const text = evolutionCaptionAr('Ag', [a(300, 'normal'), a(1200, 'aggregating'), a(1500, 'aggregating')]);
    expect(text).toContain('تتّسع القمة');
    expect(text).toContain('20 min');
  });
  it('incomplete reduction', () => {
    expect(evolutionCaptionAr('Au', [a(300, 'incomplete')])).toContain('غير مكتمل');
  });
});
