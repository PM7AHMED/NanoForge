import { describe, expect, it } from 'vitest';
import { decimalsForStep, formatNumber, fromDisplay, splitQuantity, toDisplay, toDisplayDelta } from '../units';

describe('unit conversion at the UI boundary', () => {
  it('converts internal units to display units', () => {
    expect(toDisplay(1.2e-3, 'mM')).toBeCloseTo(1.2, 12);
    expect(toDisplay(0.1, 'M')).toBe(0.1);
    expect(toDisplay(0.025, 'mL')).toBeCloseTo(25, 12);
    expect(toDisplay(90, 'min')).toBe(1.5);
    expect(toDisplay(373.15, '°C')).toBeCloseTo(100, 10);
  });

  it('splits a formatted quantity into number and unit', () => {
    expect(splitQuantity('25 mL')).toEqual({ value: '25', unit: 'mL' });
    expect(splitQuantity('100 °C')).toEqual({ value: '100', unit: '°C' });
    expect(splitQuantity('3.33×')).toEqual({ value: '3.33×' });
  });

  it('converts steps: a °C step equals a K step', () => {
    expect(toDisplayDelta(1, '°C')).toBe(1);
    expect(toDisplayDelta(30, 'min')).toBe(0.5);
    expect(toDisplayDelta(5e-3, 'mL')).toBeCloseTo(5, 12);
  });

  it('round-trips every display unit', () => {
    for (const unit of ['mM', 'M', 'mL', '°C', 'min', 's', 'µmol'] as const) {
      expect(toDisplay(fromDisplay(12.5, unit), unit)).toBeCloseTo(12.5, 10);
    }
  });

  it('keeps a fixed number of decimals when asked (masses to weigh)', () => {
    expect(formatNumber(20.4, 2, 2)).toBe('20.40');
    expect(formatNumber(19.6915, 2, 2)).toBe('19.69');
  });

  it('formats with Western digits and no float noise', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(1234.5)).toBe('1234.5');
    expect(formatNumber(38.8, 1)).toBe('38.8');
    expect(formatNumber(Number.NaN)).toBe('—');
  });

  it('finds the decimals of a step', () => {
    expect(decimalsForStep(5)).toBe(0);
    expect(decimalsForStep(0.5)).toBe(1);
    expect(decimalsForStep(0.05)).toBe(2);
    expect(decimalsForStep(1e-7)).toBe(7);
  });
});
