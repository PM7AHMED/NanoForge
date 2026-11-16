import { useCallback, useEffect, useRef, useState } from 'react';
import { SERIES_VARIABLES } from '../../data/compare';
import { EXPERIMENT_IDS } from '../../data/experiments';
import { applyVariable, seriesValues, type FrensMarker, type MetalsAtSize, type RunSummary } from '../../engine/compare';
import { defaultSimParams } from '../../engine/synthesis';
import { mieWorker } from '../../workers/mieClient';
import { variableDomain, type SeriesSetup } from './compareModel';

export interface SeriesResult {
  setup: SeriesSetup;
  values: number[];
  runs: RunSummary[];
  /** Wall time of the whole series, ms. */
  elapsedMs: number;
}

/** Gold against citrate/Au: the model's size law over the chart's range and Frens' points. */
export interface FrensReference {
  variableId: SeriesSetup['variableId'];
  curve: { x: number[]; y: number[] };
  points: FrensMarker[];
}

/**
 * Runs a series one run at a time in the worker (the other settings at the
 * experiment's defaults), reporting progress. Starting another series
 * abandons the one under way.
 */
export function useSeries() {
  const [result, setResult] = useState<SeriesResult | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState(false);
  const [reference, setReference] = useState<FrensReference | null>(null);
  const token = useRef(0);

  const run = useCallback(async (setup: SeriesSetup) => {
    const my = ++token.current;
    const v = SERIES_VARIABLES[setup.variableId];
    const base = defaultSimParams(v.experimentId);
    const values = seriesValues(setup.start, setup.end, setup.runs, setup.spacing);
    setError(false);
    setProgress({ done: 0, total: values.length });
    const t0 = performance.now();
    const runs: RunSummary[] = [];
    try {
      for (const x of values) {
        const r = await mieWorker().compareRun(applyVariable(base, v, x));
        if (token.current !== my) return;
        runs.push(r);
        setProgress({ done: runs.length, total: values.length });
      }
      const elapsedMs = performance.now() - t0;
      if (setup.variableId === 'au-citrate-ratio') {
        const [lo, hi] = variableDomain(setup.start, setup.end, setup.spacing);
        const ref = await mieWorker().frensReference(Math.max(lo, 1e-3), hi);
        if (token.current !== my) return;
        setReference({ variableId: setup.variableId, ...ref });
      }
      setResult({ setup, values, runs, elapsedMs });
    } catch {
      if (token.current === my) setError(true);
    } finally {
      if (token.current === my) setProgress(null);
    }
  }, []);

  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );

  return { result, progress, error, run, reference };
}

/** Mie spectra of the three metals at one diameter, debounced. */
export function useMetalsAtSize(diameter: number) {
  const [data, setData] = useState<MetalsAtSize | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      mieWorker()
        .metalsAtSize(diameter)
        .then((r) => {
          if (cancelled) return;
          setData(r);
          setError(false);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [diameter]);
  return { data, pending: data?.diameter !== diameter, error };
}

/** The three experiments at their default settings, run once in the worker. */
export function useDefaultRuns(enabled: boolean) {
  const [rows, setRows] = useState<RunSummary[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled || rows) return;
    let cancelled = false;
    Promise.all(EXPERIMENT_IDS.map((id) => mieWorker().compareRun(defaultSimParams(id))))
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, rows]);
  return { rows, error };
}
