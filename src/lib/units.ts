import type { DisplayUnit } from '../data/types';

/**
 * Conversion between internal units (mol/L, L, K, s) and the units shown in
 * the UI. Internal values never leave the engine in any other unit
 * (CLAUDE.md rule 4); call these only at the UI boundary.
 */
export function toDisplay(value: number, unit: DisplayUnit): number {
  switch (unit) {
    case 'mM':
    case 'mL':
      return value * 1e3;
    case 'µmol':
      return value * 1e6;
    case 'M':
    case 's':
      return value;
    case 'min':
      return value / 60;
    case '°C':
      return value - 273.15;
  }
}

export function fromDisplay(value: number, unit: DisplayUnit): number {
  switch (unit) {
    case 'mM':
    case 'mL':
      return value / 1e3;
    case 'µmol':
      return value / 1e6;
    case 'M':
    case 's':
      return value;
    case 'min':
      return value * 60;
    case '°C':
      return value + 273.15;
  }
}

/** Converts a difference or step (not an absolute value): °C steps equal K steps. */
export function toDisplayDelta(delta: number, unit: DisplayUnit): number {
  return unit === '°C' ? delta : toDisplay(delta, unit);
}

/**
 * Formats a number with Western digits (0-9) regardless of the page locale,
 * without grouping separators and without floating-point noise.
 */
export function formatNumber(value: number, maxFractionDigits = 3, minFractionDigits = 0): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: Math.min(minFractionDigits, maxFractionDigits),
    useGrouping: false,
  }).format(value);
}

/** Splits a formatted quantity such as "25 mL" or "100 °C" into its number and unit. */
export function splitQuantity(text: string): { value: string; unit?: string } {
  const i = text.indexOf(' ');
  return i < 0 ? { value: text } : { value: text.slice(0, i), unit: text.slice(i + 1) };
}

/** Number of decimals needed to show a step exactly (0.05 → 2, 5 → 0). */
export function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const text = Number(step.toPrecision(12)).toString();
  if (text.includes('e-')) return Number(text.split('e-')[1]);
  return text.split('.')[1]?.length ?? 0;
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

/** Scientific notation with Western digits, e.g. 9.04e12 → "9.0 × 10¹²". */
export function formatSci(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(value)));
  let mantissa = Number((value / 10 ** exp).toFixed(fractionDigits));
  let e = exp;
  if (Math.abs(mantissa) >= 10) {
    mantissa /= 10;
    e += 1;
  }
  const m = formatNumber(mantissa, fractionDigits, fractionDigits);
  if (e === 0) return m;
  return `${m} × 10${String(e).split('').map((c) => SUPERSCRIPT[c] ?? c).join('')}`;
}
