import { useEffect, useState } from 'react';
import { EXPERIMENTS } from '../../data/experiments';
import { UVVIS } from '../../data/uvvis';
import type { PeakTable } from '../../engine/analysis';
import type { SimulationResult } from '../../engine/synthesis';
import { mieWorker } from '../../workers/mieClient';
import type { MeasuredSpectrum } from '../../workers/mie.worker';
import type { RunSource } from './uvvisModel';

/** Wait after the last change before measuring, ms. */
const DEBOUNCE_MS = 250;

interface Measurement {
  key: string;
  optics: SimulationResult['optics'];
  /** One per aliquot of the run, in time order; for Pt a t = 0 reference comes first. */
  spectra: MeasuredSpectrum[];
}

/**
 * Measures every aliquot of the run at the chosen dilution in the worker
 * (the simulation itself is reused there). The previous result is kept while
 * a new one is on its way.
 */
export function useMeasurement(source: RunSource, dilutionFactor: number) {
  const metal = EXPERIMENTS[source.experimentId].metal;
  const times = source.aliquots.map((a) => a.t);
  // Pt: the precursor solution before the reductant is added, as a reference for the 262 nm band.
  if (metal === 'Pt') times.unshift(0);
  const key = JSON.stringify([source.key, source.params, source.events, times, dilutionFactor]);
  const [result, setResult] = useState<Measurement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const [, params, events, t, df] = JSON.parse(key) as [string, RunSource['params'], RunSource['events'], number[], number];
    const timer = window.setTimeout(() => {
      mieWorker()
        .measureAliquots(params, events, t, { dilutionFactor: df, pathCm: UVVIS.pathLength.value })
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

/** λmax(d) Mie table for Ag/Au with the run's optics, built once in the worker. */
export function usePeakTable(metal: 'Ag' | 'Au' | 'Pt', optics: SimulationResult['optics'] | null) {
  const key = optics && metal !== 'Pt' ? `${metal}|${optics.dampingA}|${optics.nLocal}` : null;
  const [table, setTable] = useState<{ key: string; table: PeakTable } | null>(null);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const [m, a, n] = key.split('|');
    mieWorker()
      .peakTable(m as 'Ag' | 'Au', { dampingA: Number(a), nLocal: Number(n) })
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
