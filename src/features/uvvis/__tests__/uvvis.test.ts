import { describe, expect, it } from 'vitest';
import { getSpectrumAt, simulate } from '../../../engine/synthesis';
import type { RunRecord } from '../../../store/runStore';
import {
  aliquotLabel,
  defaultDilution,
  defaultRun,
  dilutionFactor,
  processAliquot,
  rangeGrid,
  rangeOf,
  runSources,
  spectraCsv,
} from '../uvvisModel';

const MIN = 60;

/** What the page does for one aliquot: measure in the worker (here directly), then read it. */
function measure(experimentId: Parameters<typeof defaultRun>[0], t: number, noise = false) {
  const run = defaultRun(experimentId);
  const sim = simulate(run.params, run.events);
  const df = dilutionFactor(defaultDilution(experimentId));
  const spec = getSpectrumAt(sim, t, { dilutionFactor: df, pathCm: 1 });
  const id = run.aliquots.find((a) => a.t === t)?.id ?? 'x';
  return processAliquot({ id, t, hex: '#ffffff', absorbance: spec.absorbance }, rangeOf(sim.metal), noise);
}

describe('/uvvis page model', () => {
  it('the default silver aliquot at 30 min reads λmax ≈ 400 nm and FWHM ≈ 87 nm', () => {
    const a = measure('ag-nabh4', 30 * MIN);
    if (a.analysis.kind !== 'peak') throw new Error('no peak');
    expect(Math.abs(a.analysis.lambdaMax - 400)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.analysis.width.fwhm - 87)).toBeLessThanOrEqual(1.5);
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

  it('default runs: an aliquot every 5 min to 30 min; saved runs without aliquots are left out', () => {
    const run = defaultRun('au-turkevich');
    expect(run.aliquots.map((a) => a.t / MIN)).toEqual([5, 10, 15, 20, 25, 30]);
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
