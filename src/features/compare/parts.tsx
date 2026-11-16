import { useId, useState, type ReactNode } from 'react';
import { Badge, Ltr } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { isolateLatin } from '../../lib/bidi';
import { cx } from '../../lib/cx';
import { parseNumericInput } from '../../lib/numeric';
import { formatNumber } from '../../lib/units';

/** Small segmented control (radio group). Labels may be Latin (rendered isolated). */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-control bg-glass p-1', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title ? isolateLatin(o.title) : undefined}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex min-h-8 flex-1 items-center justify-center whitespace-nowrap rounded-[8px] px-2.5 text-sm transition-colors',
              active ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A numeric field that commits on Enter or blur; Western digits, left to right. */
export function NumberField({
  label,
  value,
  decimals,
  unit,
  onChange,
  invalid = false,
}: {
  label: string;
  value: number;
  decimals: number;
  unit: string;
  onChange: (v: number) => void;
  invalid?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const v = parseNumericInput(draft);
      if (Number.isFinite(v)) onChange(v);
    }
    setDraft(null);
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className="text-xs text-ink-muted">
        {label}
      </label>
      <div className="flex items-center gap-1.5" dir="ltr">
        <input
          id={id}
          inputMode="decimal"
          value={draft ?? formatNumber(value, decimals)}
          aria-invalid={invalid || undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setDraft(null);
          }}
          className={cx(
            'nf-num min-h-10 w-full min-w-0 rounded-control border bg-bg-raised px-2.5 text-base text-ink focus:border-accent/60 focus:outline-none',
            invalid ? 'border-danger/60' : 'border-line',
          )}
        />
        {unit ? <span className="nf-num shrink-0 text-xs text-ink-muted">{unit}</span> : null}
      </div>
    </div>
  );
}

/** A colour swatch (printed as is). */
export function Swatch({ hex, className, label }: { hex: string; className?: string; label?: string }) {
  return (
    <span
      role="img"
      aria-label={label ?? `اللون ${hex}`}
      title={hex}
      className={cx('nf-swatch inline-block shrink-0 rounded-[6px] border border-white/15', className ?? 'h-6 w-6')}
      style={{ backgroundColor: hex }}
    />
  );
}

/** The one "empirical model" badge of a panel. */
export function ModelBadge() {
  return (
    <Badge tone="approx">
      <span aria-hidden="true">≈</span>
      {MODEL_LABELS_AR.empirical}
    </Badge>
  );
}

/** "خارج نطاق النموذج" marker with the reasons in its tooltip. */
export function OutOfRangeTag({ reasons }: { reasons: string[] }) {
  return (
    <span title={isolateLatin(reasons.join('\n'))} className="inline-flex">
      <Badge tone="approx" className="cursor-help max-sm:whitespace-normal">
        <span aria-hidden="true">!</span>
        خارج نطاق النموذج
      </Badge>
    </span>
  );
}

/** A determinate progress bar. */
export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? (done / total) * 100 : 0;
  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>{label}</span>
        <Ltr mono>
          {done}/{total}
        </Ltr>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={label}
        className="h-2 overflow-hidden rounded-full bg-glass-strong"
        dir="ltr"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Phone layout: the bottom segmented control that switches zones. */
export function MobileZones<T extends string>({
  views,
  value,
  onChange,
}: {
  views: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <nav aria-label="عرض الصفحة" className="shrink-0 pb-3 md:hidden">
      <div role="radiogroup" className={cx('grid rounded-control bg-glass p-1', views.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={value === v.id}
            onClick={() => onChange(v.id)}
            className={cx(
              'min-h-11 rounded-[8px] text-sm transition-colors',
              value === v.id ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
