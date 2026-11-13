import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { ApproxBadge } from './Badge';
import { bidi } from './bidiNode';
import { Ltr } from './Ltr';

interface StatReadoutProps {
  label: ReactNode;
  /** Already formatted value (Western digits). */
  value: ReactNode;
  unit?: string;
  /** Shows the "approximate" badge. */
  isApproximate?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** A labelled instrument-style readout: value in monospace with its unit. */
export function StatReadout({
  label,
  value,
  unit,
  isApproximate = false,
  size = 'md',
  className,
}: StatReadoutProps) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-0.5', className)}>
      <span className="text-xs text-ink-muted">{bidi(label)}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Ltr mono className={cx('text-ink', size === 'md' ? 'text-xl' : 'text-base')}>
          {value}
          {unit ? <span className="ms-1 text-sm text-ink-muted">{unit}</span> : null}
        </Ltr>
        {isApproximate ? <ApproxBadge /> : null}
      </span>
    </div>
  );
}
