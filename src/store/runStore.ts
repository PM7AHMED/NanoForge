import { create } from 'zustand';
import { EXPERIMENT_IDS, type ExperimentId } from '../data/experiments';
import type { SimEvent, SimParams, SynthesisStatus, TimelinePoint } from '../engine/synthesis';

/** A sample drawn from the flask at time t, kept for UV-Vis and TEM. */
export interface Aliquot {
  id: string;
  /** Time it was drawn, s. */
  t: number;
  /** Timeline state of the colloid at t. */
  state: TimelinePoint;
  /** Total volume ÷ sample volume of the experiment's UV-Vis dilution. */
  dilutionFactor: number;
  /** Colour of the diluted sample in its vial (1 cm), "#rrggbb". */
  vialHex: string;
  /** Taken by the automatic schedule (true) or by hand. */
  auto: boolean;
}

/** One line of the observation log. */
export interface ObservationEntry {
  /** s */
  t: number;
  /** Arabic text after the time stamp. */
  text: string;
}

/** One run of the reactor: what was simulated and what was taken from it. */
export interface RunRecord {
  id: string;
  experimentId: ExperimentId;
  params: SimParams;
  /** Interventions (NaCl), in time order. */
  events: SimEvent[];
  /** ms since the epoch. */
  createdAt: number;
  aliquots: Aliquot[];
  /** Observation log up to the furthest moment reached. */
  log: ObservationEntry[];
  /** Where the clock stood when the run was last saved, s. */
  simTime: number;
}

interface RunState {
  runs: RunRecord[];
  /** The run open in /reactor. */
  currentId: string | null;
  startRun: (params: SimParams) => string;
  updateRun: (id: string, patch: Partial<Omit<RunRecord, 'id' | 'experimentId' | 'createdAt'>>) => void;
  addAliquot: (id: string, aliquot: Aliquot) => void;
  /** Leaves the current run; it is kept only if something was taken from it. */
  closeCurrent: () => void;
}

const STORAGE_KEY = 'nanoforge.runs.v1';
/** Older runs are dropped beyond this many, so localStorage stays small. */
const MAX_RUNS = 20;

const STATUSES: readonly SynthesisStatus[] = ['normal', 'incomplete', 'aggregating', 'precipitated'];
const POINT_FIELDS = [
  't',
  'X',
  'dMedian',
  'sigmaG',
  'particlesPerL',
  'aggFraction',
  'settledFraction',
  'precursorRemaining',
  'temperatureK',
  'broadeningEv',
] as const;

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function sanitizePoint(raw: unknown): TimelinePoint | null {
  if (!isObj(raw) || !STATUSES.includes(raw.status as SynthesisStatus)) return null;
  for (const k of POINT_FIELDS) if (!finite(raw[k])) return null;
  const p = raw as unknown as TimelinePoint;
  return {
    t: p.t,
    X: p.X,
    dMedian: p.dMedian,
    sigmaG: p.sigmaG,
    particlesPerL: p.particlesPerL,
    status: p.status,
    aggFraction: p.aggFraction,
    settledFraction: p.settledFraction,
    precursorRemaining: p.precursorRemaining,
    temperatureK: p.temperatureK,
    broadeningEv: p.broadeningEv,
  };
}

function sanitizeParams(raw: unknown, experimentId: ExperimentId): SimParams | null {
  if (!isObj(raw) || raw.experimentId !== experimentId || !isObj(raw.reagents)) return null;
  if (!finite(raw.temperatureK) || !finite(raw.durationS) || raw.durationS <= 0) return null;
  const reagents: SimParams['reagents'] = {};
  for (const [id, a] of Object.entries(raw.reagents)) {
    if (!isObj(a) || !finite(a.volume) || !finite(a.concentration) || !finite(a.additionTime)) return null;
    reagents[id as keyof SimParams['reagents']] = { volume: a.volume, concentration: a.concentration, additionTime: a.additionTime };
  }
  return { experimentId, reagents, temperatureK: raw.temperatureK, durationS: raw.durationS };
}

/** Reads one saved run from untrusted data; null if it is malformed. */
export function sanitizeRun(raw: unknown): RunRecord | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !EXPERIMENT_IDS.includes(raw.experimentId as ExperimentId)) return null;
  const experimentId = raw.experimentId as ExperimentId;
  const params = sanitizeParams(raw.params, experimentId);
  if (!params) return null;
  const events: SimEvent[] = [];
  for (const e of Array.isArray(raw.events) ? raw.events : []) {
    if (isObj(e) && e.type === 'addNaCl' && finite(e.t) && e.t >= 0 && finite(e.concentration) && e.concentration >= 0) {
      events.push({ type: 'addNaCl', t: e.t, concentration: e.concentration });
    }
  }
  const aliquots: Aliquot[] = [];
  for (const a of Array.isArray(raw.aliquots) ? raw.aliquots : []) {
    if (!isObj(a) || typeof a.id !== 'string' || !finite(a.t) || !finite(a.dilutionFactor) || !isHex(a.vialHex)) continue;
    const state = sanitizePoint(a.state);
    if (state) aliquots.push({ id: a.id, t: a.t, state, dilutionFactor: a.dilutionFactor, vialHex: a.vialHex, auto: a.auto === true });
  }
  const log: ObservationEntry[] = [];
  for (const l of Array.isArray(raw.log) ? raw.log : []) {
    if (isObj(l) && finite(l.t) && typeof l.text === 'string') log.push({ t: l.t, text: l.text.slice(0, 200) });
  }
  return {
    id: raw.id,
    experimentId,
    params,
    events,
    createdAt: finite(raw.createdAt) ? raw.createdAt : 0,
    aliquots,
    log,
    simTime: finite(raw.simTime) ? raw.simTime : 0,
  };
}

function load(): { runs: RunRecord[]; currentId: string | null } {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!isObj(raw)) return { runs: [], currentId: null };
    const runs = (Array.isArray(raw.runs) ? raw.runs : []).map(sanitizeRun).filter((r): r is RunRecord => r !== null);
    const currentId = typeof raw.currentId === 'string' && runs.some((r) => r.id === raw.currentId) ? raw.currentId : null;
    return { runs, currentId };
  } catch {
    return { runs: [], currentId: null };
  }
}

function save(state: Pick<RunState, 'runs' | 'currentId'>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runs: state.runs, currentId: state.currentId }));
  } catch {
    // Storage full or blocked: the run lives on for this session only.
  }
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const useRunStore = create<RunState>((set, get) => ({
  ...load(),
  startRun: (params) => {
    const id = newId();
    const run: RunRecord = {
      id,
      experimentId: params.experimentId,
      params,
      events: [],
      createdAt: Date.now(),
      aliquots: [],
      log: [],
      simTime: 0,
    };
    set((s) => ({ runs: [...s.runs, run].slice(-MAX_RUNS), currentId: id }));
    return id;
  },
  updateRun: (id, patch) => set((s) => ({ runs: s.runs.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
  addAliquot: (id, aliquot) =>
    set((s) => ({
      runs: s.runs.map((r) => (r.id === id ? { ...r, aliquots: [...r.aliquots, aliquot].sort((a, b) => a.t - b.t) } : r)),
    })),
  closeCurrent: () => {
    const { currentId, runs } = get();
    set({ currentId: null, runs: runs.filter((r) => r.id !== currentId || r.aliquots.length > 0) });
  },
}));

useRunStore.subscribe((s, prev) => {
  if (s.runs !== prev.runs || s.currentId !== prev.currentId) save(s);
});

/** A saved run by id (for /uvvis and /tem). */
export const findRun = (id: string | null) => (id ? useRunStore.getState().runs.find((r) => r.id === id) ?? null : null);
