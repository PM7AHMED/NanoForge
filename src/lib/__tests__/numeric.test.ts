import { describe, expect, it } from 'vitest';
import { parseNumericInput, snapToStep } from '../numeric';

describe('snapToStep', () => {
  it('clamps to the range', () => {
    expect(snapToStep(-5, 0, 10, 1)).toBe(0);
    expect(snapToStep(50, 0, 10, 1)).toBe(10);
  });

  it('snaps to the step grid without float noise', () => {
    expect(snapToStep(0.34, 0.1, 2, 0.05)).toBe(0.35);
    expect(snapToStep(1.23, 0.2, 5, 0.1)).toBe(1.2);
    expect(snapToStep(38.84, 5, 100, 0.1)).toBe(38.8);
  });

  it('falls back to min for non-numbers', () => {
    expect(snapToStep(Number.NaN, 2, 10, 1)).toBe(2);
  });
});

describe('parseNumericInput', () => {
  it('reads Western digits', () => {
    expect(parseNumericInput(' 38.8 ')).toBe(38.8);
    expect(parseNumericInput('-2')).toBe(-2);
    expect(parseNumericInput('.5')).toBe(0.5);
  });

  it('reads Arabic-Indic digits and the Arabic decimal separator', () => {
    expect(parseNumericInput('٣٨٫٨')).toBe(38.8);
    expect(parseNumericInput('۱۲,۵')).toBe(12.5);
  });

  it('rejects text that is not a number', () => {
    expect(parseNumericInput('')).toBeNaN();
    expect(parseNumericInput('abc')).toBeNaN();
    expect(parseNumericInput('1.2.3')).toBeNaN();
  });
});
