import { SERIES_VARIABLES, type SeriesVariable, type SeriesVariableId, type Spacing } from '../../data/compare';
import { EXPERIMENTS, type ExperimentId } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import type { MetalsAtSize, RunSummary } from '../../engine/compare';
import { formatNumber, fromDisplay, toDisplay } from '../../lib/units';

/** What the student asks for on the series tab (internal units). */
export interface SeriesSetup {
  variableId: SeriesVariableId;
  start: number;
  end: number;
  runs: number;
  spacing: Spacing;
}

export function defaultSetup(variableId: SeriesVariableId): SeriesSetup {
  const v = SERIES_VARIABLES[variableId];
  return { variableId, start: v.start, end: v.end, runs: 6, spacing: v.spacing };
}

// ---------------------------------------------------------------------------
// Display of the variable

/** The unit the variable is shown in ('' for a molar ratio). */
export const shownUnit = (v: SeriesVariable): string => (v.displayUnit === 'mol/mol' ? '' : v.displayUnit);

export function toShown(v: SeriesVariable, value: number): number {
  return v.displayUnit === 'mol/mol' ? value : toDisplay(value, v.displayUnit);
}

export function fromShown(v: SeriesVariable, shown: number): number {
  return v.displayUnit === 'mol/mol' ? shown : fromDisplay(shown, v.displayUnit);
}

/** Decimals of the variable in its display unit. */
export function shownDecimals(v: SeriesVariable): number {
  if (v.displayUnit === '°C') return 0;
  if (v.displayUnit === 'min') return 2;
  return 2;
}

/** "0.43", "1.5 min", "70 °C". */
export function formatVariable(v: SeriesVariable, value: number): string {
  const unit = shownUnit(v);
  const n = formatNumber(toShown(v, value), shownDecimals(v));
  return unit ? `${n} ${unit}` : n;
}

/** Axis and column title, e.g. "نسبة السترات إلى Au (mol/mol)". */
export function variableTitle(v: SeriesVariable): string {
  return `${v.labelAr} (${shownUnit(v) || 'mol/mol'})`;
}

/**
 * Checks a setup: start ≠ end, inside the control limits, positive for a
 * logarithmic series. Returns the Arabic reason, or null when it is fine.
 */
export function setupProblem(s: SeriesSetup): string | null {
  const v = SERIES_VARIABLES[s.variableId];
  const lo = formatVariable(v, v.min);
  const hi = formatVariable(v, v.max);
  if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) return 'أدخل قيمتي البداية والنهاية.';
  if (s.start < v.min - 1e-9 || s.end > v.max + 1e-9 || s.end < v.min - 1e-9 || s.start > v.max + 1e-9) {
    return `القيم المسموح بها من ${lo} إلى ${hi}.`;
  }
  if (s.start === s.end) return 'يجب أن تختلف قيمة النهاية عن قيمة البداية.';
  if (s.spacing === 'log' && !(s.start > 0 && s.end > 0)) return 'التباعد اللوغاريتمي يحتاج إلى قيم أكبر من الصفر.';
  return null;
}

// ---------------------------------------------------------------------------
// Outcome against the variable

export type OutcomeY = 'd' | 'lambdaMax' | 'fwhm' | 't95';

export const OUTCOME_Y: { id: OutcomeY; label: string; axis: string; symbol: string; unit: string }[] = [
  { id: 'd', label: 'القطر d', axis: 'القطر الوسيط d (nm)', symbol: 'd', unit: 'nm' },
  { id: 'lambdaMax', label: 'λmax', axis: 'λmax (nm)', symbol: 'λmax', unit: 'nm' },
  { id: 'fwhm', label: 'FWHM', axis: 'FWHM (nm)', symbol: 'FWHM', unit: 'nm' },
  { id: 't95', label: 't95', axis: 'زمن اكتمال 95% من الاختزال t95 (min)', symbol: 't95', unit: 'min' },
];

/** The chosen outcome of a run in display units; NaN when it has none (no peak, t95 not reached). */
export function outcomeOf(run: RunSummary, y: OutcomeY): number {
  switch (y) {
    case 'd':
      return run.dMedian > 0 ? run.dMedian : Number.NaN;
    case 'lambdaMax':
      return run.lambdaMax ?? Number.NaN;
    case 'fwhm':
      return run.fwhm ?? Number.NaN;
    case 't95':
      return run.t95 === null ? Number.NaN : toDisplay(run.t95, 'min');
  }
}

/** Wavelengths of a summary's spectrum, nm. */
export function summaryGrid(run: Pick<RunSummary, 'rangeMin' | 'rangeMax'>): Float64Array {
  return Float64Array.from({ length: run.rangeMax - run.rangeMin + 1 }, (_, i) => run.rangeMin + i);
}

/**
 * Spectrum scaled to 1 at its plasmon peak, or at its highest point when it
 * has none (Pt).
 */
export function normalized(run: Pick<RunSummary, 'absorbance' | 'lambdaMax' | 'rangeMin'>): Float64Array {
  let ref = 0;
  if (run.lambdaMax !== null) {
    const i = Math.round(run.lambdaMax) - run.rangeMin;
    ref = run.absorbance[i] ?? 0;
  }
  if (!(ref > 0)) for (const v of run.absorbance) ref = Math.max(ref, v);
  return run.absorbance.map((v) => (ref > 0 ? v / ref : 0));
}

/** Padded x domain for the chosen spacing. */
export function variableDomain(lo: number, hi: number, spacing: Spacing): [number, number] {
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  if (spacing === 'log' && a > 0) {
    const k = (b / a) ** 0.04;
    return [a / k, b * k];
  }
  const pad = (b - a) * 0.04 || 1;
  return [a - pad, b + pad];
}

// ---------------------------------------------------------------------------
// Default experiments (tab 3)

/** The reductant of an experiment, short name for the table. */
export function reductantOf(experimentId: ExperimentId): string {
  const exp = EXPERIMENTS[experimentId];
  const step = exp.steps.find((s) => s.role === 'reducer' || s.role === 'reducer-stabilizer');
  if (!step) return '—';
  return step.reagentId === 'citrate' ? 'السترات' : REAGENTS[step.reagentId].formula;
}

// ---------------------------------------------------------------------------
// CSV (ASCII headers, Western digits, like the other exports)

const num = (v: number | null, d: number) => (v === null || !Number.isFinite(v) ? '' : v.toFixed(d));

/** One row per run: the variable, then the outcomes. */
export function seriesCsv(v: SeriesVariable, values: number[], runs: RunSummary[]): string {
  const unit = shownUnit(v) || 'mol_per_mol';
  const rows = [
    [`${v.symbol}_${unit}`, 'd_nm', 'sigma_g', 'lambda_max_nm', 'fwhm_nm', 't95_min', 'status', 'color_hex', 'out_of_model_range'].join(','),
  ];
  runs.forEach((r, i) => {
    rows.push(
      [
        num(toShown(v, values[i] as number), 4),
        num(r.dMedian, 2),
        num(r.sigmaG, 3),
        num(r.lambdaMax, 1),
        num(r.fwhm, 1),
        num(r.t95 === null ? null : toDisplay(r.t95, 'min'), 2),
        r.status,
        r.vialHex,
        r.outOfRange.length > 0 ? 'yes' : 'no',
      ].join(','),
    );
  });
  return rows.join('\n') + '\n';
}

/** Wavelength column, then one absorbance column per run (header = the variable's value). */
export function seriesSpectraCsv(v: SeriesVariable, values: number[], runs: RunSummary[], norm: boolean): string {
  const first = runs[0];
  if (!first) return '';
  const wl = summaryGrid(first);
  const cols = runs.map((r) => (norm ? normalized(r) : r.absorbance));
  const rows = [['wavelength_nm', ...values.map((x) => `A_${v.symbol}=${num(toShown(v, x), 4)}`)].join(',')];
  for (let i = 0; i < wl.length; i++) rows.push([String(wl[i]), ...cols.map((c) => (c[i] as number).toFixed(5))].join(','));
  return rows.join('\n') + '\n';
}

/** Normalised Mie spectra of the three metals at one diameter. */
export function metalsCsv(r: MetalsAtSize): string {
  const rows = [['wavelength_nm', ...r.metals.map((m) => `${m.metal}_d=${r.diameter}nm_normalized`)].join(',')];
  for (let i = 0; i <= r.rangeMax - r.rangeMin; i++) {
    rows.push([String(r.rangeMin + i), ...r.metals.map((m) => (m.normalized[i] as number).toFixed(5))].join(','));
  }
  rows.push('');
  rows.push(['metal', 'lambda_max_nm', 'color_hex'].join(','));
  for (const m of r.metals) rows.push([m.metal, num(m.lambdaMax, 1), m.hex].join(','));
  return rows.join('\n') + '\n';
}

/** The three default experiments. */
export function defaultsCsv(rows: RunSummary[]): string {
  const out = [['metal', 'reductant', 'temperature_C', 't95_min', 'd_nm', 'sigma_g', 'lambda_max_nm', 'fwhm_nm', 'color_hex'].join(',')];
  for (const r of rows) {
    const exp = EXPERIMENTS[r.experimentId];
    const step = exp.steps.find((s) => s.role === 'reducer' || s.role === 'reducer-stabilizer');
    out.push(
      [
        METALS[r.metal].symbol,
        step ? REAGENTS[step.reagentId].nameEn : '',
        num(toDisplay(exp.temperature.default, '°C'), 0),
        num(r.t95 === null ? null : toDisplay(r.t95, 'min'), 2),
        num(r.dMedian, 2),
        num(r.sigmaG, 3),
        num(r.lambdaMax, 1),
        num(r.fwhm, 1),
        r.vialHex,
      ].join(','),
    );
  }
  return out.join('\n') + '\n';
}
