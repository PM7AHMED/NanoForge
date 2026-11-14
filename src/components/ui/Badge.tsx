import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

type Tone = 'neutral' | 'accent' | 'approx' | 'info' | 'ok' | 'danger';

interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}

const TONE: Record<Tone, string> = {
  neutral: 'border-line bg-glass text-ink-muted',
  accent: 'border-accent/35 bg-accent/10 text-accent',
  approx: 'border-warn/40 bg-warn/10 text-warn',
  info: 'border-info/40 bg-info/10 text-info',
  ok: 'border-ok/40 bg-ok/10 text-ok',
  danger: 'border-danger/40 bg-danger/10 text-danger',
};

export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5',
        'text-xs font-medium leading-5',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Marks a value that is approximate or calibrated (CLAUDE.md rule 2).
 * `compact` shows only "≈" (the word stays available to screen readers and as a tooltip).
 */
export function ApproxBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  if (compact) {
    return (
      <Badge tone="approx" className={cx('px-1.5', className)}>
        <span aria-hidden="true" title="قيمة تقريبية">
          ≈
        </span>
        <span className="sr-only">قيمة تقريبية</span>
      </Badge>
    );
  }
  return (
    <Badge tone="approx" className={className}>
      <span aria-hidden="true">≈</span>
      تقريبي
    </Badge>
  );
}
