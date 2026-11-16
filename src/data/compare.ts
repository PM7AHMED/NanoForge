import type { ExperimentId } from './experiments';
import type { ReagentId } from './reagents';
import type { WarningCode } from './synthesis';
import type { DisplayUnit } from './types';

/**
 * The /compare page: the variables a one-variable series can sweep, and the
 * model warnings that put a run outside the range the model is calibrated on.
 * The series limits are the simulator's control limits (like the `min`/`max`
 * of a Param), not literature values; the defaults are teaching choices.
 */

const SRC_CHOICE =
  'اختيار تعليمي في NanoForge يحدّد حدود المتحكّمات فقط، وليس قيمة مقيسة (docs/model.md)';
const SRC_FRENS_RANGE =
  'Frens, Nature Phys. Sci. 241 (1973) 20; Turkevich et al. 1951: from the lowest Frens ratio to the Turkevich ratio 3.88';

export type SeriesVariableId =
  | 'ag-msa-ratio'
  | 'ag-nabh4-time'
  | 'au-citrate-ratio'
  | 'au-temperature'
  | 'pt-nabh4-ratio'
  | 'pt-citrate-ratio';

export type Spacing = 'linear' | 'log';

/** How a value of the variable is written into the simulation parameters. */
export type SeriesTarget =
  /** Molar ratio reagent : metal, set through the reagent's concentration (its volume is unchanged). */
  | { kind: 'ratio'; reagentId: ReagentId }
  /** Addition time of a reagent, s. */
  | { kind: 'additionTime'; reagentId: ReagentId }
  /** Reaction temperature, K. */
  | { kind: 'temperature' };

export interface SeriesVariable {
  id: SeriesVariableId;
  experimentId: ExperimentId;
  /** Short Arabic name (labels, axis title). */
  labelAr: string;
  /** Symbol for the CSV header and the crosshair. */
  symbol: string;
  target: SeriesTarget;
  /** Internal unit of the value and the unit shown ('1' for a molar ratio). */
  unit: 'mol/mol' | 's' | 'K';
  displayUnit: DisplayUnit | 'mol/mol';
  /** Control limits and step, internal units. */
  min: number;
  max: number;
  step: number;
  /** Range and spacing offered first, internal units. */
  start: number;
  end: number;
  spacing: Spacing;
  source: string;
  isApproximate: boolean;
}

const celsius = (c: number) => c + 273.15;
const minutes = (m: number) => m * 60;

export const SERIES_VARIABLES: Record<SeriesVariableId, SeriesVariable> = {
  'ag-msa-ratio': {
    id: 'ag-msa-ratio',
    experimentId: 'ag-nabh4',
    labelAr: 'نسبة MSA إلى Ag',
    symbol: 'MSA/Ag',
    target: { kind: 'ratio', reagentId: 'MSA' },
    unit: 'mol/mol',
    displayUnit: 'mol/mol',
    min: 0.2,
    max: 20,
    step: 0.01,
    start: 1,
    end: 8,
    spacing: 'log',
    source: SRC_CHOICE,
    isApproximate: false,
  },
  'ag-nabh4-time': {
    id: 'ag-nabh4-time',
    experimentId: 'ag-nabh4',
    labelAr: 'زمن إضافة NaBH₄',
    symbol: 't_add',
    target: { kind: 'additionTime', reagentId: 'NaBH4' },
    unit: 's',
    displayUnit: 'min',
    min: 0,
    max: minutes(10),
    step: 1,
    start: minutes(0.25),
    end: minutes(5),
    spacing: 'linear',
    source: SRC_CHOICE,
    isApproximate: false,
  },
  'au-citrate-ratio': {
    id: 'au-citrate-ratio',
    experimentId: 'au-turkevich',
    labelAr: 'نسبة السترات إلى Au',
    symbol: 'citrate/Au',
    target: { kind: 'ratio', reagentId: 'citrate' },
    unit: 'mol/mol',
    displayUnit: 'mol/mol',
    min: 0.1,
    max: 10,
    step: 0.01,
    start: 0.43,
    end: 3.88,
    spacing: 'log',
    source: SRC_FRENS_RANGE,
    isApproximate: false,
  },
  'au-temperature': {
    id: 'au-temperature',
    experimentId: 'au-turkevich',
    labelAr: 'درجة الحرارة',
    symbol: 'T',
    target: { kind: 'temperature' },
    unit: 'K',
    displayUnit: '°C',
    min: celsius(50),
    max: celsius(100),
    step: 1,
    start: celsius(60),
    end: celsius(100),
    spacing: 'linear',
    source: SRC_CHOICE,
    isApproximate: false,
  },
  'pt-nabh4-ratio': {
    id: 'pt-nabh4-ratio',
    experimentId: 'pt-nabh4',
    labelAr: 'نسبة NaBH₄ إلى Pt',
    symbol: 'NaBH4/Pt',
    target: { kind: 'ratio', reagentId: 'NaBH4' },
    unit: 'mol/mol',
    displayUnit: 'mol/mol',
    min: 0.2,
    max: 50,
    step: 0.01,
    start: 1,
    end: 20,
    spacing: 'log',
    source: SRC_CHOICE,
    isApproximate: false,
  },
  'pt-citrate-ratio': {
    id: 'pt-citrate-ratio',
    experimentId: 'pt-nabh4',
    labelAr: 'نسبة السترات إلى Pt',
    symbol: 'citrate/Pt',
    target: { kind: 'ratio', reagentId: 'citrate' },
    unit: 'mol/mol',
    displayUnit: 'mol/mol',
    min: 0.1,
    max: 20,
    step: 0.01,
    start: 0.3,
    end: 5,
    spacing: 'log',
    source: SRC_CHOICE,
    isApproximate: false,
  },
};

export const SERIES_IDS_BY_EXPERIMENT: Record<ExperimentId, SeriesVariableId[]> = {
  'ag-nabh4': ['ag-msa-ratio', 'ag-nabh4-time'],
  'au-turkevich': ['au-citrate-ratio', 'au-temperature'],
  'pt-nabh4': ['pt-nabh4-ratio', 'pt-citrate-ratio'],
};

export const SERIES_LIMITS = {
  /** Runs in one series. */
  runs: { min: 3, max: 6, default: 6, source: SRC_CHOICE, isApproximate: false },
  /** Reduced fraction at which the reaction counts as complete (t95). */
  completion: { value: 0.95, unit: '1', source: 'تعريف t95 في NanoForge: الزمن حتى يُختزل 95% من أيونات المعدن', isApproximate: false },
};

/**
 * Warnings that mean the run lies outside what the model is calibrated on:
 * a size law at its clamp, conditions the kinetics do not model, or a regime
 * (aggregation, precipitation) the model only describes qualitatively.
 * 'nabh4-insufficient' is not here: it is exact stoichiometry.
 */
export const OUT_OF_RANGE_WARNINGS: readonly WarningCode[] = [
  'au-ratio-outside-frens',
  'au-slow',
  'au-incomplete',
  'ag-size-at-limit',
  'ag-low-msa',
  'ag-fast-addition',
  'pt-size-at-limit',
  'pt-low-citrate',
  'temperature-not-modelled',
];

/** Monodisperse spheres of the three metals (tab 2). */
export const METALS_AT_SIZE = {
  /** Diameter slider, nm. */
  diameter: { default: 20, min: 5, max: 50, step: 1, unit: 'nm', source: SRC_CHOICE, isApproximate: false },
  /** Scanned range of the common chart, nm. */
  range: { min: 300, max: 800, unit: 'nm', source: 'نفس مدى مقياس الطيف لـ Ag و Au في /uvvis (src/data/uvvis.ts)', isApproximate: false },
};

export const COMPARE_TEXT_AR = {
  outOfRange: 'خارج نطاق النموذج',
  published: 'بيانات منشورة',
  noPeak: 'لا توجد قمة',
} as const;
