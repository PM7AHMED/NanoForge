import { EXPERIMENTS, isExperimentId, STOCK_SIZING, type ExperimentId } from '../data/experiments';
import type { ReagentId } from '../data/reagents';
import type { Param } from '../data/types';
import { defaultSimParams, type ReagentAmount, type SimParams } from '../engine/synthesis';
import { snapToStep } from '../lib/numeric';

/**
 * An experiment design as the student sets it in /designer. Internal units
 * throughout (L, mol/L, s, K).
 */
export interface Design {
  experimentId: ExperimentId;
  reagents: Partial<Record<ReagentId, ReagentAmount>>;
  /** Reaction temperature, K. */
  temperatureK: number;
  /**
   * Stock volume chosen per reagent, L (a standard flask). A reagent left out
   * uses the default flask for the volume the synthesis needs.
   */
  stockVolumes: Partial<Record<ReagentId, number>>;
}

export function defaultDesign(experimentId: ExperimentId): Design {
  const p = defaultSimParams(experimentId);
  return {
    experimentId,
    reagents: p.reagents,
    temperatureK: p.temperatureK,
    stockVolumes: {},
  };
}

/** The simulation parameters of a design (the run lasts the experiment's session time). */
export function designToSimParams(design: Design): SimParams {
  return {
    experimentId: design.experimentId,
    reagents: design.reagents,
    temperatureK: design.temperatureK,
    durationS: EXPERIMENTS[design.experimentId].duration.value,
  };
}

const fit = (value: unknown, param: Param, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? snapToStep(value, param.min, param.max, param.step)
    : fallback;

/** Keeps only stock volumes that are one of the standard flasks. */
function sanitizeStockVolumes(raw: unknown, ids: ReagentId[]): Design['stockVolumes'] {
  const out: Design['stockVolumes'] = {};
  if (raw === null || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const flasks = STOCK_SIZING.flasks.value;
  for (const id of ids) {
    const v = r[id];
    if (typeof v === 'number' && flasks.some((f) => Math.abs(f - v) < 1e-9)) out[id] = v;
  }
  return out;
}

/**
 * Reads a design from untrusted data (localStorage). Missing or invalid
 * fields take the default; numbers are clamped to the control limits.
 * Returns null when the experiment is unknown.
 */
export function sanitizeDesign(raw: unknown): Design | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isExperimentId(r.experimentId)) return null;
  const exp = EXPERIMENTS[r.experimentId];
  const base = defaultDesign(exp.id);
  const rawReagents = (r.reagents ?? {}) as Record<string, Record<string, unknown> | undefined>;

  const reagents: Design['reagents'] = {};
  for (const step of exp.steps) {
    const a = rawReagents[step.reagentId] ?? {};
    const d = base.reagents[step.reagentId] as ReagentAmount;
    reagents[step.reagentId] = {
      volume: fit(a.volume, step.volume, d.volume),
      concentration: fit(a.concentration, step.concentration, d.concentration),
      additionTime: step.additionTime ? fit(a.additionTime, step.additionTime, d.additionTime) : 0,
    };
  }
  return {
    experimentId: exp.id,
    reagents,
    temperatureK: fit(r.temperatureK, exp.temperature, base.temperatureK),
    stockVolumes: sanitizeStockVolumes(r.stockVolumes, exp.steps.map((s) => s.reagentId)),
  };
}
