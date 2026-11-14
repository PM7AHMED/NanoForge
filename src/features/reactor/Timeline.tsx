import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';

/** Tick spacing of the run timeline, s. */
const TICK_S = 5 * 60;

interface TimelineProps {
  /** Current time, s. */
  t: number;
  /** Run length, s. */
  durationS: number;
  className?: string;
}

/** Run timeline from 0 to the experiment's duration, a mark every 5 min. Runs left to right. */
export function Timeline({ t, durationS, className }: TimelineProps) {
  const ticks: number[] = [];
  for (let s = 0; s <= durationS + 1e-9; s += TICK_S) ticks.push(s);
  const pos = (s: number) => (durationS > 0 ? (Math.min(Math.max(s, 0), durationS) / durationS) * 100 : 0);
  return (
    <div
      data-reactor-timeline=""
      className={cx('pointer-events-auto rounded-panel border border-line bg-bg/75 px-5 pb-2 pt-3 shadow-panel backdrop-blur-glass', className)}
      role="group"
      aria-label={`الخط الزمني: ${formatNumber(toDisplay(t, 'min'), 1)} من ${formatNumber(toDisplay(durationS, 'min'), 0)} دقيقة`}
    >
      <div dir="ltr" className="relative h-2 rounded-full bg-glass-strong">
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent/70" style={{ width: `${pos(t)}%` }} />
        {ticks.map((s) => (
          <span key={s} className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-ink-muted/60" style={{ left: `${pos(s)}%` }} />
        ))}
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-accent"
          style={{ left: `${pos(t)}%` }}
        />
      </div>
      <div dir="ltr" className="relative mt-1.5 h-4 text-xs text-ink-muted">
        {ticks.map((s, i) => (
          <span
            key={s}
            className={cx(
              'nf-num absolute top-0 whitespace-nowrap',
              i === 0 ? '' : i === ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
              // Phones: every other label, so the last one has room for its unit.
              i % 2 === 1 && i !== ticks.length - 1 && 'max-sm:hidden',
              i === ticks.length - 2 && 'max-sm:hidden',
            )}
            style={{ left: `${pos(s)}%` }}
          >
            {formatNumber(toDisplay(s, 'min'), 0)}
            {i === ticks.length - 1 ? ' min' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
