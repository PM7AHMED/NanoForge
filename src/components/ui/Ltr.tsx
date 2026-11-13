import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

interface LtrProps {
  children: ReactNode;
  /** Use the monospace face (numbers and units). */
  mono?: boolean;
  className?: string;
}

/**
 * Wraps an equation, a unit or a chemical formula so it reads left to right
 * and stays isolated from the surrounding Arabic text.
 */
export function Ltr({ children, mono = false, className }: LtrProps) {
  return (
    <span dir="ltr" className={cx('ltr-isolate', mono && 'nf-num', className)}>
      {children}
    </span>
  );
}
