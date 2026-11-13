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
    case 'M':
    case 's':
      return value;
    case 'min':
      return value * 60;
    case '°C':
      return value + 273.15;
  }
}

/**
 * Formats a number with Western digits (0-9) regardless of the page locale,
 * without grouping separators and without floating-point noise.
 */
export function formatNumber(value: number, maxFractionDigits = 3): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxFractionDigits,
    useGrouping: false,
  }).format(value);
}

/** Number of decimals needed to show a step exactly (0.05 → 2, 5 → 0). */
export function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const text = Number(step.toPrecision(12)).toString();
  if (text.includes('e-')) return Number(text.split('e-')[1]);
  return text.split('.')[1]?.length ?? 0;
}
