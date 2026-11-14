import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { parseNumericInput, snapToStep } from '../../lib/numeric';
import { decimalsForStep, formatNumber } from '../../lib/units';
import { ApproxBadge } from './Badge';
import { bidi } from './bidiNode';
import { Ltr } from './Ltr';

interface ParamSliderProps {
  label: ReactNode;
  /** Current value, in the unit shown. */
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** Unit text shown next to the number, e.g. "mM". */
  unit: string;
  /** Shows the "approximate" badge next to the label. */
  isApproximate?: boolean;
  disabled?: boolean;
  /** Dense row for sidebars: no min/max captions (they stay on the slider's tooltip). */
  compact?: boolean;
  className?: string;
}

/**
 * A parameter control: slider, numeric input, unit and the min/max limits.
 * The numeric track always runs left to right (small values on the left),
 * like the axes of the charts, even though the page is right to left.
 */
export function ParamSlider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  isApproximate = false,
  disabled = false,
  compact = false,
  className,
}: ParamSliderProps) {
  const id = useId();
  const decimals = Math.max(decimalsForStep(step), decimalsForStep(min));
  // While the user is typing, the field shows their raw text; otherwise the value.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (next: number) => {
    const snapped = snapToStep(next, min, max, step);
    if (snapped !== value) onChange(snapped);
  };

  const commitDraft = () => {
    if (draft !== null) {
      const parsed = parseNumericInput(draft);
      if (!Number.isNaN(parsed)) commit(parsed);
    }
    setDraft(null);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commitDraft();
    } else if (event.key === 'Escape') {
      setDraft(null);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      setDraft(null);
      commit(value + (event.key === 'ArrowUp' ? step : -step));
    }
  };

  const span = max - min;
  const fill = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  return (
    <div className={cx('flex flex-col', compact ? 'gap-1' : 'gap-1.5', disabled && 'opacity-60', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="flex items-center gap-2 text-sm text-ink-muted">
          <span>{bidi(label)}</span>
          {isApproximate ? <ApproxBadge compact={compact} /> : null}
        </label>
        <div
          dir="ltr"
          className={cx(
            'flex items-baseline gap-1.5 rounded-control border border-line bg-bg-raised px-2.5',
            compact ? 'py-0.5' : 'py-1',
            'transition-colors focus-within:border-accent/60',
          )}
        >
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-labelledby={`${id}-label-proxy`}
            disabled={disabled}
            value={draft ?? formatNumber(value, decimals)}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitDraft}
            onKeyDown={onInputKeyDown}
            className="nf-num w-[5.5ch] min-w-0 bg-transparent text-end text-base text-ink outline-none"
          />
          <span className="nf-num text-sm text-ink-muted">{unit}</span>
        </div>
      </div>

      <span id={`${id}-label-proxy`} className="sr-only">
        {bidi(label)} (<Ltr>{unit}</Ltr>)
      </span>

      <input
        id={id}
        type="range"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => commit(Number(event.target.value))}
        aria-valuetext={`${formatNumber(value, decimals)} ${unit}`}
        title={compact ? `${formatNumber(min, decimals)} – ${formatNumber(max, decimals)} ${unit}` : undefined}
        className="nf-range"
        style={{ '--nf-fill': `${fill}%` } as CSSProperties}
      />

      <div dir="ltr" className={cx('flex justify-between text-xs text-ink-faint', compact && 'hidden')}>
        <Ltr mono>
          {formatNumber(min, decimals)} {unit}
        </Ltr>
        <Ltr mono>
          {formatNumber(max, decimals)} {unit}
        </Ltr>
      </div>
    </div>
  );
}
