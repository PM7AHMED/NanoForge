import { useEffect, useState } from 'react';
import { EXPERIMENTS } from '../../data/experiments';
import { UVVIS } from '../../data/uvvis';
import type { PeakTable } from '../../engine/analysis';
import type { SimulationResult } from '../../engine/synthesis';
import { mieWorker } from '../../workers/mieClient';
import type { AliquotRef, MeasuredSpectrum, RunSource } from './uvvisModel';

/** Id of the Pt reference measured at t = 0 when the run has no aliquot there. */
export const PT_REFERENCE_ID = 'reference-0';

/** Wait after the last change before measuring, ms. */
const DEBOUNCE_MS = 250;

interface Measurement {
  key: string;
  optics: SimulationResult['optics'];
  /** One per aliquot of the run (matched by id); for Pt possibly a t = 0 reference too. */
  spectra: MeasuredSpectrum[];
}

/**
 * Measures every aliquot of the run at the chosen dilution in the worker
 * (the simulation itself is reused there). The previous result is kept while
 * a new one is on its way.
 */
export function useMeasurement(source: RunSource, dilutionFactor: number) {
  const metal = EXPERIMENTS[source.experimentId].metal;
  const refs: AliquotRef[] = [...source.aliquots];
  // Pt: the precursor solution before the reductant is added, as a reference for the 262 nm band.
  if (metal === 'Pt' && !refs.some((a) => a.t === 0)) refs.unshift({ id: PT_REFERENCE_ID, t: 0, state: null });
  const key = JSON.stringify([source.key, source.params, source.events, refs, dilutionFactor]);
  const [result, setResult] = useState<Measurement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const [, params, events, list, df] = JSON.parse(key) as [string, RunSource['params'], RunSource['events'], AliquotRef[], number];
    const timer = window.setTimeout(() => {
      mieWorker()
        .measureAliquots(params, events, list, { dilutionFactor: df, pathCm: UVVIS.pathLength.value })
        .then((r) => {
          if (cancelled) return;
          setResult({ key, optics: r.optics, spectra: r.spectra });
          setError(null);
        })
        .catch(() => {
          if (!cancelled) setError(key);
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key]);

  return {
    measurement: result,
    pending: result?.key !== key,
    error: error === key,
    /** True when the kept result belongs to the run shown now (not to another run). */
    sameRun: result !== null && (JSON.parse(result.key) as [string])[0] === source.key,
  };
}

/**
 * λmax(d) Mie table for Ag/Au with the sample's own optics (the run's damping
 * and local index, and the aliquot's broadening), built in the worker.
 */
export function usePeakTable(
  metal: 'Ag' | 'Au' | 'Pt',
  optics: SimulationResult['optics'] | null,
  broadeningEv: number | null,
) {
  const key = optics && broadeningEv !== null && metal !== 'Pt' ? `${metal}|${optics.dampingA}|${optics.nLocal}|${broadeningEv}` : null;
  const [table, setTable] = useState<{ key: string; table: PeakTable } | null>(null);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const [m, a, n, b] = key.split('|');
    mieWorker()
      .peakTable(m as 'Ag' | 'Au', { dampingA: Number(a), nLocal: Number(n), broadeningEv: Number(b) })
      .then((t) => {
        if (!cancelled) setTable({ key, table: t });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key]);
  return table && table.key === key ? table.table : null;
}
