import type { HTMLAttributes } from 'react';
import type { MetalId } from '../../data/metals';
import { cx } from '../../lib/cx';

interface GlassPanelProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside';
  /** Sets the accent colour of everything inside to this metal's colour. */
  metal?: MetalId;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-7',
} as const;

/** Frosted glass surface: backdrop blur and a 1px border at 10% white. */
export function GlassPanel({
  as: Tag = 'div',
  metal,
  padding = 'md',
  className,
  children,
  ...rest
}: GlassPanelProps) {
  return (
    <Tag
      data-metal={metal}
      className={cx(
        'rounded-panel border border-line bg-glass shadow-panel backdrop-blur-glass',
        PADDING[padding],
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
