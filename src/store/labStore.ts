import { create } from 'zustand';
import type { ExperimentId } from '../data/experiments';

interface LabState {
  /** The experiment the student is currently working on. */
  experimentId: ExperimentId;
  setExperimentId: (id: ExperimentId) => void;
}

export const useLabStore = create<LabState>((set) => ({
  experimentId: 'ag-nabh4',
  setExperimentId: (experimentId) => set({ experimentId }),
}));
