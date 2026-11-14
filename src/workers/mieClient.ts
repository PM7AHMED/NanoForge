import { wrap, type Remote } from 'comlink';
import type { MieWorkerApi } from './mie.worker';

let remote: Remote<MieWorkerApi> | null = null;

/** The shared engine worker (Mie and synthesis), started on first use. */
export function mieWorker(): Remote<MieWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL('./mie.worker.ts', import.meta.url), { type: 'module' });
    remote = wrap<MieWorkerApi>(worker);
  }
  return remote;
}
