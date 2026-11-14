import { create } from 'zustand';

/** Playback speeds of the run (simulated seconds per real second). */
export const SPEEDS = [1, 10, 60] as const;
export type Speed = (typeof SPEEDS)[number];

/**
 * The reactor's clock, shared by the scene, the panels and the timeline.
 * t = 0 is the moment the reductant addition starts; a heating stage runs at
 * negative times. Advanced by requestAnimationFrame × speed (useRunClock).
 */
interface SimClockState {
  /** Simulated time, s. */
  simTime: number;
  speed: Speed;
  running: boolean;
  setSpeed: (speed: Speed) => void;
  play: () => void;
  pause: () => void;
  /** Jump to a time (scrubbing); playback state is kept. */
  seek: (t: number) => void;
  /** Stops and goes back to the start time of the run. */
  reset: (startT: number) => void;
}

export const useSimClock = create<SimClockState>((set) => ({
  simTime: 0,
  speed: 1,
  running: false,
  setSpeed: (speed) => set({ speed }),
  play: () => set({ running: true }),
  pause: () => set({ running: false }),
  seek: (simTime) => set({ simTime }),
  reset: (startT) => set({ simTime: startT, running: false }),
}));

/** Current simulated time, read inside animation frames without re-rendering React. */
export const clockTime = () => useSimClock.getState().simTime;
