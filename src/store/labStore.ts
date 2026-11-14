import { create } from 'zustand';
import { EXPERIMENT_IDS, type ExperimentId } from '../data/experiments';
import type { SimParams } from '../engine/synthesis';
import { defaultDesign, type Design } from './design';

interface LabState {
  /** The experiment the student is currently working on. */
  experimentId: ExperimentId;
  setExperimentId: (id: ExperimentId) => void;
  /** The design being edited in /designer, one per experiment. */
  designs: Record<ExperimentId, Design>;
  setDesign: (design: Design) => void;
  resetDesign: (id: ExperimentId) => void;
  /** Parameters handed to /reactor by "ابدأ في المفاعل". */
  runParams: SimParams | null;
  setRunParams: (params: SimParams) => void;
}

const defaults = () =>
  Object.fromEntries(EXPERIMENT_IDS.map((id) => [id, defaultDesign(id)])) as Record<ExperimentId, Design>;

export const useLabStore = create<LabState>((set) => ({
  experimentId: 'ag-nabh4',
  setExperimentId: (experimentId) => set({ experimentId }),
  designs: defaults(),
  setDesign: (design) => set((s) => ({ designs: { ...s.designs, [design.experimentId]: design } })),
  resetDesign: (id) => set((s) => ({ designs: { ...s.designs, [id]: defaultDesign(id) } })),
  runParams: null,
  setRunParams: (runParams) => set({ runParams }),
}));
