import { Ltr } from './Ltr';

interface NumUnitProps {
  /** Already formatted number (Western digits). */
  value: string;
  unit?: string;
  className?: string;
}

/**
 * A number with its unit: monospace tabular figures, the unit smaller and
 * dimmer than the value (never below 12px), isolated left to right.
 */
export function NumUnit({ value, unit, className }: NumUnitProps) {
  return (
    <Ltr mono className={className}>
      {value}
      {unit ? <span className="ms-[0.25em] text-[length:max(12px,0.72em)] text-ink-muted">{unit}</span> : null}
    </Ltr>
  );
}
