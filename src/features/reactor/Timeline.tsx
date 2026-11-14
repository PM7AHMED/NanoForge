import { Button } from '../../components/ui';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { useSimClock } from '../../store/simClock';
import { fmtClock } from './runModel';

/** Tick spacing of the run timeline, s. */
const TICK_S = 5 * 60;

interface TimelineProps {
  /** Run length, s. */
  durationS: number;
  /** Length of the heating stage before t = 0, s (0 = none). */
  heatingS: number;
  /** Solution temperature now, °C, shown during the heating stage. */
  heatingTempC: number | null;
  /** Scrubbing works once the run has been computed. */
  scrubbable: boolean;
  onSkipHeating: () => void;
  className?: string;
}

/**
 * Run timeline from 0 to the run's end, a mark every 5 min, left to right.
 * Drag (or use the arrow keys) to jump to any moment. During the heating
 * stage it shows the heating progress and a skip button instead.
 */
export function Timeline({ durationS, heatingS, heatingTempC, scrubbable, onSkipHeating, className }: TimelineProps) {
  const t = useSimClock((s) => s.simTime);
  const seek = useSimClock((s) => s.seek);
  const ticks: number[] = [];
  for (let s = 0; s <= durationS + 1e-9; s += TICK_S) ticks.push(s);
  const pos = (s: number) => (durationS > 0 ? (Math.min(Math.max(s, 0), durationS) / durationS) * 100 : 0);
  const heating = t < 0 && heatingS > 0;

  return (
    <div
      data-reactor-timeline=""
      className={cx('pointer-events-auto rounded-panel border border-line bg-bg/75 px-5 pb-2 pt-3 shadow-panel backdrop-blur-glass', className)}
    >
      {heating ? (
        <div className="mb-2 flex items-center gap-3 text-sm">
          <span className="text-ink-muted">مرحلة التسخين</span>
          <div dir="ltr" className="relative h-1.5 flex-1 rounded-full bg-glass-strong">
            <div className="absolute inset-y-0 left-0 rounded-full bg-warn/70" style={{ width: `${(1 + t / heatingS) * 100}%` }} />
          </div>
          {heatingTempC !== null ? (
            <span dir="ltr" className="nf-num text-ink">
              {formatNumber(heatingTempC, 0)} °C
            </span>
          ) : null}
          <Button size="sm" variant="ghost" onClick={onSkipHeating}>
            تخطٍّ
          </Button>
        </div>
      ) : null}
      <div dir="ltr" className="relative h-2 rounded-full bg-glass-strong">
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent/70" style={{ width: `${pos(t)}%` }} />
        {ticks.map((s) => (
          <span key={s} className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-ink-muted/60" style={{ left: `${pos(s)}%` }} />
        ))}
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-accent"
          style={{ left: `${pos(t)}%` }}
        />
        {/* The control itself: transparent over the track, taller than it for an easy grab. */}
        <input
          type="range"
          min={0}
          max={durationS}
          step={5}
          value={Math.min(Math.max(t, 0), durationS)}
          disabled={!scrubbable}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="الخط الزمني"
          aria-valuetext={`${fmtClock(t)} من ${formatNumber(toDisplay(durationS, 'min'), 0)} دقيقة`}
          className="absolute -inset-y-2 inset-x-0 h-6 w-full cursor-pointer opacity-0 disabled:cursor-default"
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
