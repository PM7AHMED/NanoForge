import { decimalsForStep } from './units';

/**
 * Clamps a value to [min, max] and snaps it to the step grid that starts at
 * `min`, removing floating-point noise.
 */
export function snapToStep(value: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(value)) return min;
  const clamped = Math.min(max, Math.max(min, value));
  if (!(step > 0)) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  const decimals = Math.max(decimalsForStep(step), decimalsForStep(min));
  return Math.min(max, Math.max(min, Number(snapped.toFixed(decimals))));
}

/**
 * Parses what a user typed into a numeric field. Accepts Arabic-Indic and
 * Persian digits and the Arabic decimal separator, so typing on an Arabic
 * keyboard layout works. Returns NaN when the text is not a number.
 */
export function parseNumericInput(text: string): number {
  const normalised = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, '.')
    .replace(/−/g, '-');
  if (normalised === '' || !/^-?(\d+\.?\d*|\.\d+)$/.test(normalised)) return Number.NaN;
  return Number(normalised);
}
