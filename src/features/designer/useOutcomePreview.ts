import { useEffect, useState } from 'react';
import type { OutcomePreview, SimParams } from '../../engine/synthesis';
import { mieWorker } from '../../workers/mieClient';

/** Wait after the last change before running the model, ms. */
const DEBOUNCE_MS = 300;

interface Result {
  key: string;
  preview: OutcomePreview | null;
  error: boolean;
}

/**
 * Runs the synthesis model headless in the worker, 300 ms after the last
 * change. While a new result is on its way the previous one is kept and
 * `pending` is true.
 */
export function useOutcomePreview(params: SimParams) {
  const key = JSON.stringify(params);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      mieWorker()
        .previewOutcome(JSON.parse(key) as SimParams)
        .then((preview) => {
          if (!cancelled) setResult({ key, preview, error: false });
        })
        .catch(() => {
          if (!cancelled) setResult({ key, preview: null, error: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key]);

  return {
    preview: result?.preview ?? null,
    pending: result?.key !== key,
    error: result?.key === key && result.error,
  };
}
