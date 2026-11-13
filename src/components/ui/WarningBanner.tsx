import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { bidi } from './bidiNode';

type Tone = 'warning' | 'danger' | 'info';

interface WarningBannerProps {
  tone?: Tone;
  title?: ReactNode;
  children: ReactNode;
  /** Announce to screen readers as soon as it appears (for warnings raised by a user action). */
  live?: boolean;
  className?: string;
}

const TONE: Record<Tone, string> = {
  warning: 'border-warn/40 bg-warn/10 text-warn',
  danger: 'border-danger/45 bg-danger/10 text-danger',
  info: 'border-info/40 bg-info/10 text-info',
};

function Icon({ tone }: { tone: Tone }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="mt-1 h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {tone === 'info' ? (
        <>
          <circle cx="10" cy="10" r="7.5" />
          <path d="M10 9v5M10 6.2v.1" />
        </>
      ) : (
        <>
          <path d="M10 2.8 18 16.5H2L10 2.8Z" />
          <path d="M10 8v4M10 14.2v.1" />
        </>
      )}
    </svg>
  );
}

export function WarningBanner({
  tone = 'warning',
  title,
  children,
  live = false,
  className,
}: WarningBannerProps) {
  return (
    <div
      role={live ? 'alert' : 'note'}
      className={cx('flex items-start gap-3 rounded-control border px-4 py-3', TONE[tone], className)}
    >
      <Icon tone={tone} />
      <div className="min-w-0 text-sm leading-relaxed">
        {title ? <p className="font-semibold">{bidi(title)}</p> : null}
        <div className="text-ink">{bidi(children)}</div>
      </div>
    </div>
  );
}
