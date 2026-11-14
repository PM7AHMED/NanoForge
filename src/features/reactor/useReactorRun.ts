import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EXPERIMENTS } from '../../data/experiments';
import { dilutionFactorOf, type SimEvent, type SimParams, type SimulationResult } from '../../engine/synthesis';
import { useRunStore, type Aliquot, type ObservationEntry, type RunRecord } from '../../store/runStore';
import { useSimClock } from '../../store/simClock';
import { mieWorker } from '../../workers/mieClient';
import { reagentShort } from '../designer/format';
import { observationLog } from './observations';
import type { ReactorSetup } from './reactorSetup';
import {
  autoAliquotTimes,
  durationAfterSalt,
  frameAt,
  heatingDuration,
  MAX_VIALS,
  mergeFrames,
  naclTotal,
  SPARK,
  type LiveFrame,
} from './runModel';

/** Parameters are equal when every number matches (saved runs come back through JSON). */
function sameParams(a: SimParams, b: SimParams): boolean {
  if (a.experimentId !== b.experimentId || a.temperatureK !== b.temperatureK || a.durationS !== b.durationS) return false;
  const ids = new Set([...Object.keys(a.reagents), ...Object.keys(b.reagents)]) as Set<keyof SimParams['reagents']>;
  for (const id of ids) {
    const x = a.reagents[id];
    const y = b.reagents[id];
    if (!x || !y || x.volume !== y.volume || x.concentration !== y.concentration || x.additionTime !== y.additionTime) return false;
  }
  return true;
}

/** Run length for the events: the plan, extended after salt so the aggregates have time to settle. */
function durationFor(params: SimParams, events: readonly SimEvent[]): number {
  const last = events[events.length - 1];
  return last ? durationAfterSalt(params.durationS, last.t) : params.durationS;
}

/** Two aliquots closer than this are the same one (the automatic schedule after scrubbing back), s. */
const SAME_ALIQUOT_S = 0.5;

export interface ReactorRun {
  run: RunRecord | null;
  frames: LiveFrame[];
  sim: SimulationResult | null;
  computing: boolean;
  error: string | null;
  /** Start of the clock: minus the heating stage, else 0, s. */
  startT: number;
  /** End of the run, s (longer after salt). */
  durationS: number;
  events: SimEvent[];
  aliquots: Aliquot[];
  /** Every observation of the run; the panel shows those up to the clock. */
  log: ObservationEntry[];
  autoAliquots: boolean;
  setAutoAliquots: (on: boolean) => void;
  togglePlay: () => void;
  reset: () => void;
  skipHeating: () => void;
  takeAliquot: () => void;
  canTakeAliquot: boolean;
  /** Adds NaCl at the current time so the colloid holds `finalMolPerL`, and re-runs from there. */
  addSalt: (finalMolPerL: number) => void;
  /** NaCl in the colloid at the current time, mol/L. */
  naclNow: () => number;
}

/**
 * The reactor's run: the clock loop, the engine run in the worker (frames
 * every 5 s, interpolated in between), automatic and manual aliquots, the
 * observation log and the NaCl intervention. Runs persist in useRunStore.
 */
export function useReactorRun(params: SimParams, setup: ReactorSetup): ReactorRun {
  const [frames, setFrames] = useState<LiveFrame[]>([]);
  const [sim, setSim] = useState<SimulationResult | null>(null);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoAliquots, setAutoAliquots] = useState(true);
  const run = useRunStore((s) => s.runs.find((r) => r.id === s.currentId) ?? null);
  const running = useSimClock((s) => s.running);

  const startT = -heatingDuration(setup);
  const events = useMemo(() => run?.events ?? [], [run?.events]);
  const durationS = durationFor(params, events);
  const aliquots = useMemo(() => run?.aliquots ?? [], [run?.aliquots]);
  const exp = EXPERIMENTS[params.experimentId];
  const reductantAr = reagentShort(setup.addedReagent);
  const log = useMemo(() => observationLog(frames, { reductantAr, events }), [frames, reductantAr, events]);

  // Latest values for the animation loop and the async callbacks.
  const live = useRef({ frames, durationS, run, autoAliquots, aliquots, log });
  live.current = { frames, durationS, run, autoAliquots, aliquots, log };
  const request = useRef(0);
  const pending = useRef(false);
  /** Furthest time reached since the run (or its last intervention) started, s. */
  const reached = useRef(startT);

  const compute = useCallback(
    (evts: SimEvent[], fromT: number, base: LiveFrame[], resume: boolean) => {
      const req = ++request.current;
      pending.current = true;
      setComputing(true);
      setError(null);
      const simParams = { ...params, durationS: durationFor(params, evts) };
      mieWorker()
        .reactorRun(simParams, evts, SPARK, fromT)
        .then(({ sim: s, frames: fresh }) => {
          if (req !== request.current) return;
          pending.current = false;
          setSim(s);
          setFrames(fromT > 0 ? mergeFrames(base, fresh, fromT) : fresh);
          setComputing(false);
          if (resume) useSimClock.getState().play();
        })
        .catch((e: unknown) => {
          if (req !== request.current) return;
          pending.current = false;
          setComputing(false);
          useSimClock.getState().pause();
          setError(e instanceof Error ? e.message : String(e));
        });
    },
    [params],
  );

  // A new experiment or new parameters: reopen the saved run if it is the same one, else start clean.
  useEffect(() => {
    const store = useRunStore.getState();
    const current = store.runs.find((r) => r.id === store.currentId) ?? null;
    request.current++;
    pending.current = false;
    setFrames([]);
    setSim(null);
    setComputing(false);
    setError(null);
    if (current && sameParams(current.params, params)) {
      const t = Math.min(Math.max(current.simTime, startT), durationFor(params, current.events));
      useSimClock.getState().reset(t);
      reached.current = t;
      compute(current.events, 0, [], false);
    } else {
      if (current) store.closeCurrent();
      useSimClock.getState().reset(startT);
      reached.current = startT;
    }
  }, [params, startT, compute]);

  const saveTime = useCallback(() => {
    const r = live.current.run;
    if (r) useRunStore.getState().updateRun(r.id, { simTime: useSimClock.getState().simTime });
  }, []);

  const addAliquotAt = useCallback(
    (t: number, auto: boolean) => {
      const { run: r, frames: fs, aliquots: list } = live.current;
      if (!r || list.length >= MAX_VIALS) return;
      if (list.some((a) => Math.abs(a.t - t) < SAME_ALIQUOT_S)) return;
      const f = frameAt(fs, t);
      if (!f) return;
      const aliquot: Aliquot = {
        id: `${r.id}-${Math.round(t * 10)}`,
        t,
        state: f.state,
        dilutionFactor: dilutionFactorOf(exp),
        vialHex: f.vialHex,
        auto,
      };
      useRunStore.getState().addAliquot(r.id, aliquot);
      live.current.aliquots = [...list, aliquot];
    },
    [exp],
  );

  // Leaving or reloading the page while the clock runs: keep where it stood.
  useEffect(() => {
    window.addEventListener('pagehide', saveTime);
    return () => window.removeEventListener('pagehide', saveTime);
  }, [saveTime]);

  // The clock: requestAnimationFrame × speed. Time waits at 0 until the frames are ready.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { simTime, speed } = useSimClock.getState();
      const { frames: fs, durationS: end } = live.current;
      const ready = fs.length > 0;
      let next = Math.min(simTime + dt * speed, end);
      if (!ready) next = Math.min(next, 0);
      if (ready && live.current.autoAliquots) {
        for (const m of autoAliquotTimes(simTime, next, exp.aliquotInterval.value, end)) addAliquotAt(m, true);
      }
      useSimClock.setState({ simTime: next });
      if (next >= end) {
        useSimClock.getState().pause();
        saveTime();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      saveTime();
    };
  }, [running, exp, addAliquotAt, saveTime]);

  // The log is kept with the run up to the furthest moment reached (it goes into the report).
  useEffect(() => {
    const sync = (t: number) => {
      if (t <= reached.current) return;
      const before = live.current.log.filter((e) => e.t <= reached.current).length;
      reached.current = t;
      const visible = live.current.log.filter((e) => e.t <= t);
      const r = live.current.run;
      if (r && visible.length !== before) useRunStore.getState().updateRun(r.id, { log: visible });
    };
    sync(useSimClock.getState().simTime);
    return useSimClock.subscribe((s) => sync(s.simTime));
  }, [log]);

  const togglePlay = useCallback(() => {
    const clock = useSimClock.getState();
    if (clock.running) {
      clock.pause();
      return;
    }
    if (clock.simTime >= live.current.durationS) return;
    if (!live.current.run) useRunStore.getState().startRun(params);
    if (live.current.frames.length === 0 && !pending.current) {
      const store = useRunStore.getState();
      compute(store.runs.find((x) => x.id === store.currentId)?.events ?? [], 0, [], false);
    }
    clock.play();
  }, [params, compute]);

  const reset = useCallback(() => {
    request.current++;
    pending.current = false;
    useRunStore.getState().closeCurrent();
    setFrames([]);
    setSim(null);
    setComputing(false);
    setError(null);
    useSimClock.getState().reset(startT);
    reached.current = startT;
  }, [startT]);

  const skipHeating = useCallback(() => {
    if (useSimClock.getState().simTime < 0) useSimClock.getState().seek(0);
  }, []);

  const takeAliquot = useCallback(() => {
    addAliquotAt(useSimClock.getState().simTime, false);
    saveTime();
  }, [addAliquotAt, saveTime]);

  const naclNow = useCallback(() => {
    const t = useSimClock.getState().simTime;
    return naclTotal((live.current.run?.events ?? []).filter((e) => e.t <= t));
  }, []);

  const addSalt = useCallback(
    (finalMolPerL: number) => {
      const r = live.current.run;
      if (!r || live.current.frames.length === 0) return;
      const clock = useSimClock.getState();
      const t = Math.max(0, clock.simTime);
      // The future after t is rewritten: later salt and later aliquots belonged to the old one.
      const kept = r.events.filter((e) => e.t <= t);
      const delta = finalMolPerL - naclTotal(kept);
      if (!(delta > 0)) return;
      const evts: SimEvent[] = [...kept, { type: 'addNaCl', t, concentration: delta }];
      const resume = clock.running;
      clock.pause();
      useRunStore.getState().updateRun(r.id, {
        events: evts,
        aliquots: r.aliquots.filter((a) => a.t <= t + SAME_ALIQUOT_S),
        log: r.log.filter((e) => e.t <= t),
        simTime: t,
      });
      reached.current = t;
      compute(evts, t, live.current.frames, resume);
    },
    [compute],
  );

  const canTakeAliquot = frames.length > 0 && aliquots.length < MAX_VIALS;

  return {
    run,
    frames,
    sim,
    computing,
    error,
    startT,
    durationS,
    events,
    aliquots,
    log,
    autoAliquots,
    setAutoAliquots,
    togglePlay,
    reset,
    skipHeating,
    takeAliquot,
    canTakeAliquot,
    addSalt,
    naclNow,
  };
}
