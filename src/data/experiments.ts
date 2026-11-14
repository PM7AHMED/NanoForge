import type { MetalId } from './metals';
import type { ReagentId } from './reagents';
import type { Param, Quantity, QuantityRange, Sourced } from './types';

export type ExperimentId = 'ag-nabh4' | 'au-turkevich' | 'pt-nabh4';

export type ReagentRole = 'precursor' | 'reducer' | 'stabilizer' | 'reducer-stabilizer';

/** One solution used in the synthesis. Steps are listed in order of addition. */
export interface ReagentStep {
  reagentId: ReagentId;
  role: ReagentRole;
  /** Volume of the solution, L. */
  volume: Param;
  /** Concentration of the solution before mixing, mol/L. */
  concentration: Param;
  /** Time over which the solution is added, s. 0 means added in one shot. */
  additionTime?: Param;
  noteAr?: string;
}

export interface Dilution {
  /** Volume of colloid taken for the measurement, L. */
  sampleVolume: Quantity;
  /** Volume of water it is diluted into, L. */
  diluentVolume: Quantity;
  /** Present when the sample is counted in drops rather than pipetted. */
  drops?: { count: Quantity; dropVolume: Quantity };
}

export interface ExpectedResult {
  /** Particle diameter, nm. */
  diameter: QuantityRange;
  colorAr: Sourced<string>;
  /** Plasmon peak wavelength, nm. `null` when there is no peak in the visible range. */
  lambdaMax: Sourced<number | null> & { unit: 'nm' };
  /** Full width at half maximum of the peak, nm. */
  fwhm?: Quantity;
}

export interface Experiment {
  id: ExperimentId;
  metal: MetalId;
  methodAr: string;
  methodEn: string;
  noteAr?: string;
  /** Provenance of the protocol as a whole. */
  source: string;
  isApproximate: boolean;
  steps: ReagentStep[];
  /** Reaction temperature, K. */
  temperature: Param;
  stirring?: Sourced<'magnetic'>;
  dilution: Dilution;
  /** Total simulated run time, s. */
  duration: Quantity;
  /** Time between aliquots taken for UV-Vis, s. */
  aliquotInterval: Quantity;
  expected: ExpectedResult;
}

export const SRC_ORBAEK = 'Orbaek et al., J. Chem. Educ. (2015), DOI: 10.1021/ed500036b';
export const SRC_TURKEVICH_FRENS =
  'Turkevich, Stevenson & Hillier, Discuss. Faraday Soc. 11 (1951) 55; Frens, Nature Phys. Sci. 241 (1973) 20';
const SRC_CITRATE_1PCT = `${SRC_TURKEVICH_FRENS}; ${SRC_ORBAEK}, Lesson Plan 2 (38.8 mM = 1% w/v anhydrous trisodium citrate)`;
export const SRC_PT_TEACHING = 'قيم تعليمية نموذجية (تقريبية، غير منقولة عن مرجع بعينه)';
export const SRC_SESSION = 'إعداد جلسة المحاكاة في NanoForge (تصميم المقرر)';

const celsius = (c: number) => c + 273.15;
const mL = (v: number) => v * 1e-3;
const mM = (c: number) => c * 1e-3;
const minutes = (m: number) => m * 60;

function session(): Pick<Experiment, 'duration' | 'aliquotInterval'> {
  return {
    duration: { value: minutes(30), unit: 's', source: SRC_SESSION, isApproximate: false },
    aliquotInterval: { value: minutes(5), unit: 's', source: SRC_SESSION, isApproximate: false },
  };
}

export const EXPERIMENTS: Record<ExperimentId, Experiment> = {
  'ag-nabh4': {
    id: 'ag-nabh4',
    metal: 'Ag',
    methodAr: 'الاختزال ببوروهيدريد الصوديوم (نمط Creighton)',
    methodEn: 'Borohydride reduction (Creighton-type)',
    noteAr:
      'الاختزال ببوروهيدريد الصوديوم على البارد من نمط طريقة Creighton، لكنّ الورقة المرجعية تسمّيها طريقة Lee–Meisel.',
    source: SRC_ORBAEK,
    isApproximate: false,
    steps: [
      {
        reagentId: 'AgNO3',
        role: 'precursor',
        volume: {
          default: mL(100),
          min: mL(50),
          max: mL(200),
          step: mL(5),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
        concentration: {
          default: mM(1.2),
          min: mM(0.2),
          max: mM(5),
          step: mM(0.1),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
      },
      {
        reagentId: 'MSA',
        role: 'stabilizer',
        volume: {
          default: mL(100),
          min: mL(0),
          max: mL(200),
          step: mL(5),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
        concentration: {
          default: mM(3),
          min: mM(0.5),
          max: mM(10),
          step: mM(0.1),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
      },
      {
        reagentId: 'NaBH4',
        role: 'reducer',
        volume: {
          default: mL(25),
          min: mL(5),
          max: mL(50),
          step: mL(1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
        concentration: {
          default: mM(2),
          min: mM(0.5),
          max: mM(10),
          step: mM(0.1),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
        additionTime: {
          default: minutes(1.5),
          min: 0,
          max: minutes(10),
          step: minutes(0.5),
          unit: 's',
          displayUnit: 'min',
          source: SRC_ORBAEK,
          isApproximate: false,
        },
      },
    ],
    temperature: {
      default: celsius(25),
      min: celsius(5),
      max: celsius(60),
      step: 1,
      unit: 'K',
      displayUnit: '°C',
      source: SRC_ORBAEK,
      isApproximate: false,
    },
    stirring: { value: 'magnetic', source: SRC_ORBAEK, isApproximate: false },
    dilution: {
      // 5 drops × 0.05 mL per drop. A drop is not a metered volume, hence approximate.
      sampleVolume: { value: mL(0.25), unit: 'L', source: SRC_ORBAEK, isApproximate: true },
      diluentVolume: { value: mL(20), unit: 'L', source: SRC_ORBAEK, isApproximate: false },
      drops: {
        count: { value: 5, unit: 'drop', source: SRC_ORBAEK, isApproximate: false },
        dropVolume: { value: mL(0.05), unit: 'L', source: SRC_ORBAEK, isApproximate: true },
      },
    },
    ...session(),
    expected: {
      diameter: { min: 10, max: 10, unit: 'nm', source: SRC_ORBAEK, isApproximate: true },
      colorAr: { value: 'أصفر', source: SRC_ORBAEK, isApproximate: false },
      lambdaMax: { value: 400, unit: 'nm', source: SRC_ORBAEK, isApproximate: true },
      fwhm: { value: 87, unit: 'nm', source: SRC_ORBAEK, isApproximate: true },
    },
  },

  'au-turkevich': {
    id: 'au-turkevich',
    metal: 'Au',
    methodAr: 'طريقة توركيفيتش (Turkevich): الاختزال بالسترات عند الغليان',
    methodEn: 'Turkevich citrate reduction',
    source: SRC_TURKEVICH_FRENS,
    isApproximate: false,
    steps: [
      {
        reagentId: 'HAuCl4',
        role: 'precursor',
        noteAr: 'يُسخَّن المحلول حتى الغليان قبل إضافة السترات.',
        volume: {
          default: mL(20),
          min: mL(10),
          max: mL(100),
          step: mL(1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_TURKEVICH_FRENS,
          isApproximate: false,
        },
        concentration: {
          default: mM(1.0),
          min: mM(0.1),
          max: mM(2),
          step: mM(0.05),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_TURKEVICH_FRENS,
          isApproximate: false,
        },
      },
      {
        reagentId: 'citrate',
        role: 'reducer-stabilizer',
        noteAr: 'تركيز 38.8 mM يعادل تقريباً محلول سترات 1% (كتلة/حجم) محسوباً على الملح اللامائي.',
        volume: {
          default: mL(2),
          min: mL(0.5),
          max: mL(10),
          step: mL(0.1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_TURKEVICH_FRENS,
          isApproximate: false,
        },
        concentration: {
          default: mM(38.8),
          min: mM(5),
          max: mM(100),
          step: mM(0.1),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_CITRATE_1PCT,
          isApproximate: false,
        },
        additionTime: {
          default: 0,
          min: 0,
          max: minutes(5),
          step: 5,
          unit: 's',
          displayUnit: 's',
          source: SRC_TURKEVICH_FRENS,
          isApproximate: false,
        },
      },
    ],
    temperature: {
      default: celsius(100),
      min: celsius(60),
      max: celsius(100),
      step: 1,
      unit: 'K',
      displayUnit: '°C',
      source: SRC_TURKEVICH_FRENS,
      isApproximate: false,
    },
    stirring: { value: 'magnetic', source: SRC_TURKEVICH_FRENS, isApproximate: false },
    dilution: {
      sampleVolume: { value: mL(1), unit: 'L', source: SRC_SESSION, isApproximate: false },
      diluentVolume: { value: mL(4), unit: 'L', source: SRC_SESSION, isApproximate: false },
    },
    ...session(),
    expected: {
      diameter: { min: 13, max: 15, unit: 'nm', source: SRC_TURKEVICH_FRENS, isApproximate: true },
      colorAr: { value: 'أحمر خمري', source: SRC_TURKEVICH_FRENS, isApproximate: false },
      lambdaMax: { value: 520, unit: 'nm', source: SRC_TURKEVICH_FRENS, isApproximate: true },
    },
  },

  'pt-nabh4': {
    id: 'pt-nabh4',
    metal: 'Pt',
    methodAr: 'الاختزال ببوروهيدريد الصوديوم بوجود السترات',
    methodEn: 'Borohydride reduction with citrate',
    noteAr: 'قيم هذه التجربة تعليمية نموذجية وليست منقولة عن ورقة بعينها.',
    source: SRC_PT_TEACHING,
    isApproximate: true,
    steps: [
      {
        reagentId: 'H2PtCl6',
        role: 'precursor',
        volume: {
          default: mL(50),
          min: mL(10),
          max: mL(100),
          step: mL(1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
        concentration: {
          default: mM(0.5),
          min: mM(0.1),
          max: mM(2),
          step: mM(0.05),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
      },
      {
        reagentId: 'citrate',
        role: 'stabilizer',
        volume: {
          default: mL(1),
          min: mL(0),
          max: mL(5),
          step: mL(0.1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
        concentration: {
          default: mM(38.8),
          min: mM(5),
          max: mM(100),
          step: mM(0.1),
          unit: 'mol/L',
          displayUnit: 'mM',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
      },
      {
        reagentId: 'NaBH4',
        role: 'reducer',
        noteAr: 'محلول مثلَّج.',
        volume: {
          default: mL(1.5),
          min: mL(0.5),
          max: mL(5),
          step: mL(0.1),
          unit: 'L',
          displayUnit: 'mL',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
        concentration: {
          default: 0.1,
          min: 0.01,
          max: 0.5,
          step: 0.01,
          unit: 'mol/L',
          displayUnit: 'M',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
        additionTime: {
          default: minutes(1),
          min: 0,
          max: minutes(5),
          step: minutes(0.25),
          unit: 's',
          displayUnit: 'min',
          source: SRC_PT_TEACHING,
          isApproximate: true,
        },
      },
    ],
    temperature: {
      default: celsius(25),
      min: celsius(5),
      max: celsius(60),
      step: 1,
      unit: 'K',
      displayUnit: '°C',
      source: SRC_PT_TEACHING,
      isApproximate: true,
    },
    stirring: { value: 'magnetic', source: SRC_PT_TEACHING, isApproximate: true },
    dilution: {
      sampleVolume: { value: mL(1), unit: 'L', source: SRC_SESSION, isApproximate: false },
      diluentVolume: { value: mL(4), unit: 'L', source: SRC_SESSION, isApproximate: false },
    },
    ...session(),
    expected: {
      diameter: { min: 2, max: 4, unit: 'nm', source: SRC_PT_TEACHING, isApproximate: true },
      colorAr: { value: 'بني', source: SRC_PT_TEACHING, isApproximate: true },
      lambdaMax: { value: null, unit: 'nm', source: SRC_PT_TEACHING, isApproximate: true },
    },
  },
};

/**
 * Sizing of the stock solutions. Each stock is made up in a volumetric
 * flask; by default the smallest standard flask that holds at least
 * `headroom` × the volume the synthesis uses. The mass to weigh is
 * m = C × V_stock × M.
 */
export const STOCK_SIZING = {
  /** Standard one-mark volumetric flask capacities offered, L (ascending). */
  flasks: {
    value: [10, 25, 50, 100, 250, 500].map(mL),
    unit: 'L',
    source: 'ISO 1042:1998, Laboratory glassware: one-mark volumetric flasks (subset of the nominal capacities)',
    isApproximate: false,
  },
  /** Stock prepared ÷ volume used, at least. */
  headroom: { value: 1.2, unit: '1', source: SRC_SESSION, isApproximate: false },
};

export const EXPERIMENT_IDS: readonly ExperimentId[] = ['ag-nabh4', 'au-turkevich', 'pt-nabh4'];

export function isExperimentId(value: unknown): value is ExperimentId {
  return typeof value === 'string' && (EXPERIMENT_IDS as readonly string[]).includes(value);
}

/** Moles of a reagent delivered at the default settings, mol. */
export function defaultMoles(step: ReagentStep): number {
  return step.volume.default * step.concentration.default;
}

/** Default molar ratio of one reagent to another within an experiment. */
export function defaultMolarRatio(
  experiment: Experiment,
  numerator: ReagentId,
  denominator: ReagentId,
): number {
  const find = (id: ReagentId): ReagentStep => {
    const step = experiment.steps.find((s) => s.reagentId === id);
    if (!step) throw new Error(`Experiment ${experiment.id} has no reagent ${id}`);
    return step;
  };
  return defaultMoles(find(numerator)) / defaultMoles(find(denominator));
}

/** The metal salt of an experiment. */
export function precursorOf(experiment: Experiment): ReagentStep {
  const step = experiment.steps.find((s) => s.role === 'precursor');
  if (!step) throw new Error(`Experiment ${experiment.id} has no precursor`);
  return step;
}
