import { BENCH, ERLENMEYERS, FLASK_FILL, GLASSWARE, VISIBLE_RANGE } from '../../data/apparatus';
import { CIE_1931_2DEG, CIE_D65, CIELAB, SRGB } from '../../data/color';
import { METALS_AT_SIZE, SERIES_LIMITS, SERIES_VARIABLES } from '../../data/compare';
import { CONSTANTS } from '../../data/constants';
import { DAMPING_A, DRUDE } from '../../data/drude';
import { EXPERIMENTS, STOCK_SIZING } from '../../data/experiments';
import { WATER } from '../../data/medium';
import { METALS } from '../../data/metals';
import { OPTICAL_DATA } from '../../data/optical';
import { REAGENTS } from '../../data/reagents';
import {
  AG_MODEL,
  AGGREGATE_BANDS,
  AU_MODEL,
  COLLOID_STABILITY,
  ELECTRON_BALANCE,
  PRECURSOR_BANDS,
  PREVIEW,
  PT_MODEL,
  SIMULATION,
  TYNDALL,
  VIEWS,
} from '../../data/synthesis';
import { TEM } from '../../data/tem';
import type { DisplayUnit } from '../../data/types';
import { HAISS, UVVIS } from '../../data/uvvis';
import { formatNumber, formatSci, toDisplay } from '../../lib/units';

/**
 * The constants table of /references, generated from the data files (never
 * typed by hand). Every object in a data tree that carries a numeric value
 * and a `source` becomes one row, in the order the data file lists it.
 */

export interface ConstantRow {
  /** Dotted path in the data files, e.g. "AG_MODEL.nLocal". */
  path: string;
  /** Arabic name of the last meaningful key, when known. */
  labelAr?: string;
  /** Formatted value in the unit shown. */
  value: string;
  unit: string;
  /** Control limits of an adjustable parameter (min–max), formatted. */
  limits?: string;
  source: string;
  isApproximate: boolean;
  calibrated: boolean;
  /** What a calibrated value was fitted to. */
  calibrationTarget?: string;
}

export interface ConstantGroup {
  id: string;
  titleAr: string;
  /** Data file the rows come from. */
  file: string;
  rows: ConstantRow[];
}

/** Arabic names of the keys that appear in the data files. Keys not listed show their code path only. */
const LABELS_AR: Record<string, string> = {
  molarMass: 'الكتلة المولية',
  anhydrousMolarMass: 'الكتلة المولية (لامائي)',
  density: 'الكثافة',
  latticeParameter: 'ثابت الشبكة a',
  avogadro: 'ثابت أفوغادرو',
  hcEvNm: 'hc',
  hbarEvS: 'ħ',
  gasConstant: 'ثابت الغازات R',
  refractiveIndex: 'معامل الانكسار',
  plasmaEnergy: 'طاقة البلازما ħωp',
  bulkDamping: 'التخميد الحجمي ħγ',
  fermiVelocity: 'سرعة فيرمي vF',
  dampingA: 'ثابت التخميد السطحي A',
  perBorohydride: 'إلكترونات لكل BH₄⁻',
  tau: 'ثابت زمن الاختزال τ',
  tauRef: 'ثابت زمن الاختزال τ_ref',
  tauRipen: 'ثابت زمن التجانس τ_ripen',
  sigma0: 'σg بعد التنوّي',
  sigmaFinal: 'σg النهائي',
  sigmaFinalHighRatio: 'σg عند أعلى نسبة',
  sigmaFinalLowRatio: 'σg عند أدنى نسبة',
  dRef: 'القطر المرجعي',
  ratioRef: 'النسبة المولية المرجعية',
  sizeExponent: 'أسّ قانون الحجم',
  dMin: 'الحدّ الأدنى للقطر',
  dMax: 'الحدّ الأعلى للقطر',
  aggregationBelowRatio: 'تكتّل تحت النسبة',
  minAdditionTime: 'أقصر زمن إضافة دون ترسّب',
  nLocal: 'معامل الانكسار المحلي nLocal',
  broadening0: 'التوسيع غير المتجانس w₀',
  broadeningFinal: 'التوسيع غير المتجانس w_final',
  temperatureRef: 'درجة الحرارة المرجعية',
  activationEnergy: 'طاقة التنشيط Ea',
  slowBelow: 'تحذير البطء تحت',
  goldVolume: 'حجم محلول الذهب',
  goldMassConcentration: 'تركيز الذهب الكتلي',
  citrateConcentration: 'تركيز السترات 1%',
  citrateVolume: 'حجم السترات 1%',
  diameter: 'القطر',
  ratio: 'النسبة المولية',
  start: 'البداية',
  end: 'النهاية',
  rise: 'زمن الصعود',
  fade: 'ثابت الخبوّ',
  peakFraction: 'أقصى حصّة متكتّلة',
  center: 'موضع الحزمة',
  fwhm: 'العرض عند نصف الارتفاع',
  molarAbsorptivity: 'معامل الامتصاص المولي ε',
  relativeStrength: 'الشدّة النسبية',
  naclThreshold: 'عتبة NaCl',
  naclScale: 'مقياس NaCl',
  aggregationTime: 'ثابت زمن التكتّل',
  settlingTime: 'ثابت زمن الترسّب',
  precipitatedAbove: 'حدّ حالة الترسّب',
  laserWavelength: 'طول موجة الليزر',
  aggregateScatteringShare: 'حصّة التشتّت للتكتّلات',
  timelineStep: 'خطوة الخط الزمني',
  integrationStep: 'خطوة التكامل',
  progressFractions: 'نسب الاختزال المعروضة',
  peakSearchMin: 'بداية البحث عن القمة',
  stripSamples: 'عيّنات شريط اللون',
  flaskPath: 'مسار الضوء في الدورق',
  vialPath: 'مسار الضوء في الخلية',
  volume: 'الحجم',
  concentration: 'التركيز',
  additionTime: 'زمن الإضافة',
  temperature: 'درجة الحرارة',
  sampleVolume: 'حجم العيّنة',
  diluentVolume: 'حجم ماء التخفيف',
  count: 'عدد القطرات',
  dropVolume: 'حجم القطرة',
  duration: 'مدة الجلسة',
  aliquotInterval: 'الفاصل بين العيّنات',
  lambdaMax: 'λmax المتوقّع',
  flasks: 'سعات الدوارق الحجمية',
  headroom: 'معامل حجم المحلول الأم',
  capacity: 'السعة',
  bodyDiameter: 'قطر القاعدة',
  height: 'الارتفاع',
  neckDiameter: 'قطر العنق',
  wall: 'سماكة الجدار',
  heelRadius: 'نصف قطر الانحناء',
  graduations: 'التدريجات',
  maxFill: 'أقصى امتلاء لدورق التفاعل',
  ambient: 'حرارة الغرفة',
  waterBoiling: 'غليان الماء',
  stirRate: 'سرعة التحريك',
  heatingRate: 'معدّل التسخين',
  buretteDrop: 'قطرة السحّاحة',
  min: 'الحدّ الأدنى',
  max: 'الحدّ الأعلى',
  range: 'مدى المسح',
  pathLength: 'طول المسار',
  dropsLimits: 'حدود عدد القطرات',
  diluentLimits: 'حدود حجم التخفيف',
  beerLambertMax: 'حدّ خطية بير–لامبرت',
  sigma: 'انحراف الضجيج',
  drift: 'انحراف الخط القاعدي',
  smoothHalfWindow: 'نصف نافذة التنعيم',
  minProminenceSigmas: 'أدنى بروز للقمة',
  step: 'الخطوة',
  tolerance: 'التسامح',
  b1: 'B₁',
  b2: 'B₂',
  referenceWl: 'الطول الموجي المرجعي',
  validity: 'نطاق الصلاحية',
  lambda0: 'λ₀',
  l1: 'L₁',
  l2: 'L₂',
  fieldOfView: 'حقل الرؤية',
  scaleBar: 'شريط المقياس',
  detectorWidth: 'عرض الكاشف المرجعي',
  imageSize: 'حجم الصورة',
  measurementError: 'خطأ القياس',
  minAnalysable: 'أدنى عدد جسيمات للتحليل',
  manualTarget: 'جسيمات القياس اليدوي',
  fringesToMeasure: 'أهداب القياس',
  coverage: 'تغطية الشبكة',
  maxParticles: 'أقصى عدد للجسيمات',
  minGap: 'أدنى فجوة',
  clusterSize: 'حجم التكتّل',
  muPerDensity: 'معامل التباين k',
  background: 'رمادية الغشاء',
  filmNoise: 'ضجيج الغشاء',
  filmGrains: 'حبيبات الغشاء',
  filmWeights: 'أوزان الحبيبات',
  shotNoise: 'ضجيج البكسل',
  blur: 'التمويه',
  hrtemMuScale: 'تخفيف التباين في HRTEM',
  fringeContrast: 'تباين الأهداب',
  runs: 'عدد التجارب في السلسلة',
  completion: 'حدّ الاكتمال t95',
  xyzToLinear: 'مصفوفة XYZ → sRGB',
  linearThreshold: 'عتبة المقطع الخطي',
  linearSlope: 'ميل المقطع الخطي',
  exponent: 'أسّ غاما',
  offset: 'الإزاحة',
  delta: 'δ',
  perMetalIon: 'إلكترونات لكل أيون',
};

/** Internal units converted for display (CLAUDE.md rule 4: convert only in the UI). */
const DISPLAY_OF_UNIT: Record<string, { unit: string; convert: (v: number) => number }> = {
  L: { unit: 'mL', convert: (v) => v * 1e3 },
  'mol/L': { unit: 'mM', convert: (v) => v * 1e3 },
  K: { unit: '°C', convert: (v) => v - 273.15 },
  m: { unit: 'mm', convert: (v) => v * 1e3 },
  'J/mol': { unit: 'kJ/mol', convert: (v) => v / 1e3 },
};

/** Up to `sig` significant figures, scientific notation outside 1e-3 … 1e6. */
export function formatValue(v: number, sig = 5): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-3) return formatSci(v, Math.max(1, sig - 3));
  const decimals = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  return formatNumber(Number(v.toPrecision(sig)), Math.min(decimals, 6));
}

function shown(value: number, unit: string, displayUnit?: string): { value: string; unit: string } {
  if (displayUnit && displayUnit !== unit && displayUnit !== 'mol/mol') {
    return { value: formatValue(toDisplay(value, displayUnit as DisplayUnit)), unit: displayUnit };
  }
  const d = DISPLAY_OF_UNIT[unit];
  if (d && !(unit === 'K' && value < 200)) return { value: formatValue(d.convert(value)), unit: d.unit };
  return { value: formatValue(value), unit: unit === '1' ? '—' : unit };
}

function labelFor(path: string): string | undefined {
  const keys = path.split('.').map((k) => k.replace(/\[\d+\]$/, ''));
  for (let i = keys.length - 1; i >= 0; i--) {
    const label = LABELS_AR[keys[i] as string];
    if (label) return label;
  }
  return undefined;
}

const isNum = (v: unknown): v is number => typeof v === 'number';

function rowOf(path: string, r: Record<string, unknown>): ConstantRow | null {
  if (typeof r.source !== 'string' || typeof r.isApproximate !== 'boolean') return null;
  const base = {
    path,
    labelAr: labelFor(path),
    source: r.source,
    isApproximate: r.isApproximate,
    calibrated: r.calibrated === true,
    calibrationTarget: typeof r.calibrationTarget === 'string' ? r.calibrationTarget : undefined,
  };
  const unit = typeof r.unit === 'string' ? r.unit : '1';
  const displayUnit = typeof r.displayUnit === 'string' ? r.displayUnit : undefined;

  // Param (adjustable control): default plus control limits.
  if (isNum(r.default) && isNum(r.min) && isNum(r.max)) {
    const d = shown(r.default, unit, displayUnit);
    const lo = shown(r.min, unit, displayUnit);
    const hi = shown(r.max, unit, displayUnit);
    return { ...base, value: d.value, unit: d.unit, limits: `${lo.value}–${hi.value}` };
  }
  // Series variable: offered range plus control limits.
  if (isNum(r.start) && isNum(r.end) && isNum(r.min) && isNum(r.max)) {
    const a = shown(r.start, unit, displayUnit);
    const b = shown(r.end, unit, displayUnit);
    const lo = shown(r.min, unit, displayUnit);
    const hi = shown(r.max, unit, displayUnit);
    return { ...base, value: `${a.value}–${b.value}`, unit: a.unit === '—' ? 'mol/mol' : a.unit, limits: `${lo.value}–${hi.value}` };
  }
  // QuantityRange.
  if (!('value' in r) && isNum(r.min) && isNum(r.max)) {
    const lo = shown(r.min, unit);
    const hi = shown(r.max, unit);
    return { ...base, value: r.min === r.max ? lo.value : `${lo.value}–${hi.value}`, unit: lo.unit };
  }
  // Quantity or Sourced<number | number[] | number[][]>.
  if ('value' in r) {
    const v = r.value;
    if (isNum(v)) return { ...base, ...shown(v, unit) };
    if (Array.isArray(v) && v.every(isNum)) {
      const parts = v.map((x) => shown(x, unit));
      return { ...base, value: parts.map((p) => p.value).join('، '), unit: parts[0]?.unit ?? unit };
    }
    if (Array.isArray(v) && v.every((row) => Array.isArray(row) && row.every(isNum))) {
      const m = v as number[][];
      return { ...base, value: `مصفوفة ${m.length}×${m[0]?.length ?? 0}`, unit: '—' };
    }
  }
  return null;
}

function walk(node: unknown, path: string, out: ConstantRow[]): void {
  if (Array.isArray(node)) {
    node.forEach((item, i) => walk(item, `${path}[${i}]`, out));
    return;
  }
  if (node === null || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  const row = rowOf(path, record);
  if (row) {
    out.push(row);
    return;
  }
  for (const [key, child] of Object.entries(record)) walk(child, `${path}.${key}`, out);
}

function rowsOf(trees: Record<string, unknown>): ConstantRow[] {
  const out: ConstantRow[] = [];
  for (const [name, tree] of Object.entries(trees)) walk(tree, name, out);
  return out;
}

/** Tabulated optical constants: one row per metal, not one per point. */
function opticalRows(): ConstantRow[] {
  return Object.entries(OPTICAL_DATA).map(([metal, ds]) => ({
    path: `OPTICAL_DATA.${metal}`,
    labelAr: `الثوابت الضوئية n، k (${metal})`,
    value: `${ds.data.length} نقطة، ${formatNumber(ds.data[0]?.wl_nm ?? 0, 0)}–${formatNumber(ds.data[ds.data.length - 1]?.wl_nm ?? 0, 0)}`,
    unit: 'nm',
    source: `${ds.reference}, DOI: ${ds.doi} (${ds.sourceUrl})`,
    isApproximate: false,
    calibrated: false,
  }));
}

/** CIE colorimetric tables: one row each. */
function cieRows(): ConstantRow[] {
  const cie = [
    ['CIE_1931_2DEG', 'دوال المطابقة اللونية CIE 1931', CIE_1931_2DEG],
    ['CIE_D65', 'المُنير القياسي D65', CIE_D65],
  ] as const;
  return [
    ...cie.map(([path, labelAr, t]) => ({
      path,
      labelAr,
      value: `${t.value.data.length} نقطة، ${t.value.wlMin}–${t.value.wlMax}`,
      unit: 'nm',
      source: t.source,
      isApproximate: t.isApproximate,
      calibrated: false,
    })),
  ];
}

/** All groups of the table, in reading order. */
export function buildConstantGroups(): ConstantGroup[] {
  return [
    { id: 'constants', titleAr: 'الثوابت الفيزيائية والوسط', file: 'constants.ts، medium.ts', rows: rowsOf({ CONSTANTS, WATER }) },
    { id: 'metals', titleAr: 'المعادن', file: 'metals.ts', rows: rowsOf({ METALS }) },
    { id: 'optics', titleAr: 'البصريات وتصحيح الحجم', file: 'drude.ts، optical/', rows: [...rowsOf({ DRUDE, DAMPING_A }), ...opticalRows()] },
    { id: 'reagents', titleAr: 'الكواشف', file: 'reagents.ts', rows: rowsOf({ REAGENTS }) },
    { id: 'experiments', titleAr: 'التجارب (القيم الافتراضية وحدود المتحكّمات)', file: 'experiments.ts', rows: rowsOf({ EXPERIMENTS, STOCK_SIZING }) },
    {
      id: 'synthesis',
      titleAr: 'نموذج التخليق',
      file: 'synthesis.ts',
      rows: rowsOf({ ELECTRON_BALANCE, AG_MODEL, AU_MODEL, PT_MODEL, COLLOID_STABILITY, SIMULATION, PREVIEW }),
    },
    { id: 'spectrum', titleAr: 'أجزاء الطيف الأخرى واللون', file: 'synthesis.ts، color/', rows: [...rowsOf({ PRECURSOR_BANDS, AGGREGATE_BANDS, TYNDALL, VIEWS, SRGB, CIELAB }), ...cieRows()] },
    { id: 'uvvis', titleAr: 'مقياس الطيف UV-Vis وتقدير الحجم', file: 'uvvis.ts', rows: rowsOf({ UVVIS, HAISS }) },
    { id: 'tem', titleAr: 'المجهر الإلكتروني النافذ (TEM)', file: 'tem.ts', rows: rowsOf({ TEM }) },
    { id: 'compare', titleAr: 'المقارنة', file: 'compare.ts', rows: rowsOf({ SERIES_VARIABLES, SERIES_LIMITS, METALS_AT_SIZE }) },
    { id: 'apparatus', titleAr: 'الأدوات والمفاعل', file: 'apparatus.ts', rows: rowsOf({ ERLENMEYERS, FLASK_FILL, BENCH, GLASSWARE, VISIBLE_RANGE }) },
  ];
}
