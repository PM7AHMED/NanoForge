import { BENCH, GLASSWARE } from '../../data/apparatus';
import { COLLOID_STABILITY } from '../../data/synthesis';
import type { ReactorFrame, SimParams, SparkGrid, TimelinePoint } from '../../engine/synthesis';
import type { ReactorSetup } from './reactorSetup';

/** A precomputed frame as the worker returns it: the engine frame plus the liquid's display opacity. */
export type LiveFrame = ReactorFrame & { opacity: number };

/** Wavelengths of the spectrum sparkline, nm (visible plasmon region and the precursor bands' tail). */
export const SPARK: SparkGrid = { min: 300, max: 900, step: 5 };

/** At most this many drops are drawn over an addition, however many fall in reality. */
export const MAX_VISIBLE_DROPS = 60;
/** The rack holds at most this many vials. */
export const MAX_VIALS = 12;

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

function lerpHex(a: string, b: string, f: number): string {
  if (a === b || f <= 0) return a;
  if (f >= 1) return b;
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const c = Math.round(lerp((pa >> shift) & 255, (pb >> shift) & 255, f));
    out |= c << shift;
  }
  return `#${out.toString(16).padStart(6, '0')}`;
}

function lerpPoint(a: TimelinePoint, b: TimelinePoint, f: number, t: number): TimelinePoint {
  return {
    t,
    X: lerp(a.X, b.X, f),
    dMedian: lerp(a.dMedian, b.dMedian, f),
    sigmaG: lerp(a.sigmaG, b.sigmaG, f),
    particlesPerL: lerp(a.particlesPerL, b.particlesPerL, f),
    status: a.status,
    aggFraction: lerp(a.aggFraction, b.aggFraction, f),
    settledFraction: lerp(a.settledFraction, b.settledFraction, f),
    precursorRemaining: lerp(a.precursorRemaining, b.precursorRemaining, f),
    temperatureK: lerp(a.temperatureK, b.temperatureK, f),
    broadeningEv: lerp(a.broadeningEv, b.broadeningEv, f),
  };
}

/**
 * The frame at time t, linearly interpolated between the two samples around
 * it (no Mie in the animation loop). Before the first sample: the first one.
 */
export function frameAt(frames: readonly LiveFrame[], t: number): LiveFrame | null {
  if (frames.length === 0) return null;
  const first = frames[0] as LiveFrame;
  const last = frames[frames.length - 1] as LiveFrame;
  if (t <= first.t) return first;
  if (t >= last.t) return last;
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((frames[mid] as LiveFrame).t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo] as LiveFrame;
  const b = frames[hi] as LiveFrame;
  const f = (t - a.t) / (b.t - a.t);
  const sa = a.scattering;
  const sb = b.scattering;
  return {
    t,
    state: lerpPoint(a.state, b.state, f, t),
    flaskHex: lerpHex(a.flaskHex, b.flaskHex, f),
    // Hue is not interpolated across the 0/360 seam; the log reads samples, not this.
    lab: { L: lerp(a.lab.L, b.lab.L, f), C: lerp(a.lab.C, b.lab.C, f), h: f < 0.5 ? a.lab.h : b.lab.h },
    vialHex: lerpHex(a.vialHex, b.vialHex, f),
    meanAbsorbance: lerp(a.meanAbsorbance, b.meanAbsorbance, f),
    opacity: lerp(a.opacity, b.opacity, f),
    scattering: {
      wavelengthNm: sa.wavelengthNm,
      particlesPerCm3: lerp(sa.particlesPerCm3, sb.particlesPerCm3, f),
      cScaCm2: lerp(sa.cScaCm2, sb.cScaCm2, f),
      muParticles: lerp(sa.muParticles, sb.muParticles, f),
      muAggregates: lerp(sa.muAggregates, sb.muAggregates, f),
      mu: lerp(sa.mu, sb.mu, f),
      absorbancePerCm: lerp(sa.absorbancePerCm, sb.absorbancePerCm, f),
    },
    spark: a.spark.map((v, i) => lerp(v, b.spark[i] as number, f)),
  };
}

/** Frames before `fromT` from the old run, then the recomputed ones (after an intervention). */
export function mergeFrames(old: readonly LiveFrame[], fresh: readonly LiveFrame[], fromT: number): LiveFrame[] {
  return [...old.filter((f) => f.t < fromT - 1e-9), ...fresh];
}

/** "m:ss" (with a minus sign before t = 0). */
export function fmtClock(t: number): string {
  const s = Math.round(Math.abs(t));
  const m = Math.floor(s / 60);
  return `${t < -0.5 ? '−' : ''}${m}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Heating stage (before t = 0)

/** Length of the heating stage from room temperature to the set point, s (0 when the heater is off). */
export function heatingDuration(setup: Pick<ReactorSetup, 'temperatureK'>): number {
  const rise = setup.temperatureK - BENCH.ambient.value;
  return rise > 0 ? rise / BENCH.heatingRate.value : 0;
}

/** Temperature of the solution at time t: rising during the heating stage, then the set point. */
export function temperatureAt(setup: Pick<ReactorSetup, 'temperatureK'>, t: number): number {
  if (t >= 0) return setup.temperatureK;
  return Math.max(BENCH.ambient.value, setup.temperatureK + t * BENCH.heatingRate.value);
}

// ---------------------------------------------------------------------------
// Addition of the reductant

export interface Addition {
  /** Volume added, L. */
  volumeL: number;
  /** s; 0 = one shot. */
  additionTime: number;
}

export function additionOf(setup: Pick<ReactorSetup, 'addedReagent'>, params: SimParams): Addition {
  const a = params.reagents[setup.addedReagent];
  return { volumeL: a?.volume ?? 0, additionTime: a?.additionTime ?? 0 };
}

/** Share of the added solution in the flask at time t (linear dropwise addition). */
export function addedShare(add: Addition, t: number): number {
  if (t < 0) return 0;
  if (!(add.additionTime > 0)) return 1;
  return Math.min(1, t / add.additionTime);
}

/**
 * Times at which a drop is drawn, s: the real number of drops (volume ÷ drop
 * volume) capped at MAX_VISIBLE_DROPS, spread evenly over the addition. A
 * one-shot addition pours at t = 0.
 */
export function dropTimes(add: Addition): number[] {
  const real = Math.round(add.volumeL / GLASSWARE.buretteDrop.value);
  if (real <= 0) return [];
  if (!(add.additionTime > 0)) return [0];
  const n = Math.min(MAX_VISIBLE_DROPS, real);
  return Array.from({ length: n }, (_, i) => (add.additionTime * (i + 0.5)) / n);
}

/** Drop times in (from, to]: the drops to release over one clock step. */
export function dropsBetween(times: readonly number[], from: number, to: number): number[] {
  return times.filter((t) => t > from && t <= to);
}

// ---------------------------------------------------------------------------
// Aliquots

/** Automatic aliquot times in (from, to], plus t = 0 when the step starts there. */
export function autoAliquotTimes(from: number, to: number, interval: number, end: number): number[] {
  const out: number[] = [];
  if (!(interval > 0)) return out;
  for (let k = 0; k * interval <= Math.min(to, end) + 1e-9; k++) {
    const m = k * interval;
    if (m > from + 1e-9 || (m === 0 && from <= 0 && to >= 0)) out.push(m);
  }
  return out;
}

/** Vials in the rack: one per scheduled aliquot (t = 0 included), more if extra ones are drawn, up to MAX_VIALS. */
export function rackSlots(setup: Pick<ReactorSetup, 'vialCount'>, aliquots: number): number {
  return Math.min(MAX_VIALS, Math.max(setup.vialCount, aliquots));
}

// ---------------------------------------------------------------------------
// Interventions

/**
 * Run length after salt is added at t: long enough for the aggregates to
 * settle (two settling time constants), never shorter than planned.
 */
export function durationAfterSalt(plannedS: number, t: number): number {
  return Math.max(plannedS, t + 2 * COLLOID_STABILITY.settlingTime.value);
}

/** NaCl in the colloid after the given events, mol/L. */
export function naclTotal(events: readonly { concentration: number }[]): number {
  return events.reduce((c, e) => c + e.concentration, 0);
}

// ---------------------------------------------------------------------------
// Laser (Tyndall effect)

/**
 * Scattering coefficient at which the beam reaches 1 − 1/e of full brightness,
 * cm⁻¹ (display choice). Brightness = 1 − exp(−μ/μ_ref): proportional to
 * N·C_sca for a faint beam, saturating for a dense scatterer.
 */
export const BEAM_MU_REF = 0.03;

export function beamVisibility(mu: number): number {
  return mu > 0 ? 1 - Math.exp(-mu / BEAM_MU_REF) : 0;
}

/** Share of the beam left after `depthCm` of colloid with decadic extinction `absorbancePerCm`. */
export function beamRemaining(absorbancePerCm: number, depthCm: number): number {
  return Math.pow(10, -Math.max(0, absorbancePerCm) * Math.max(0, depthCm));
}
