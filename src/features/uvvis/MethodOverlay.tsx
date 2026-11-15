import type { ChartScales } from '../../components/chart';
import type { PeakWidthSteps } from '../../engine/analysis';
import { formatNumber } from '../../lib/units';
import { STEP_TAGS_AR } from './texts';

/** Numbered step marker; the label sits to the right ('right') or left ('left') of the number. */
function Tag({ x, y, n, side = 'right' }: { x: number; y: number; n: number; side?: 'right' | 'left' }) {
  // Arabic labels run right to left: their visual left edge is the text's end.
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={9} className="fill-bg stroke-ink" strokeWidth={1.2} />
      <text textAnchor="middle" dominantBaseline="central" fontSize={12} className="nf-num fill-ink">
        {n}
      </text>
      <text
        x={side === 'right' ? 14 : -14}
        textAnchor={side === 'right' ? 'end' : 'start'}
        dominantBaseline="central"
        fontSize={12}
        className="fill-ink"
        direction="rtl"
      >
        {STEP_TAGS_AR[n - 1]}
      </text>
    </g>
  );
}

/** The paper's four steps drawn over the curve, up to `step` (1–4), dashed. */
export function MethodOverlay({ s, w, step }: { s: ChartScales; w: PeakWidthSteps; step: number }) {
  const px = s.x(w.peak.wl);
  const py = s.y(w.peak.a);
  const left = px < (s.plot.left + s.plot.right) / 2;
  const slope = (w.baseline.to.a - w.baseline.from.a) / (w.baseline.to.wl - w.baseline.from.wl);
  const base = (x: number) => w.baseline.from.a + slope * (x - w.baseline.from.wl);
  const half = w.halfPoint.a - w.baselineAtPeak;
  const x0 = w.blue ? w.blue.wl - 30 : w.peak.wl - 20;
  const x1 = w.red.wl + 40;
  const yArrow = s.y(w.halfPoint.a);
  const blueX = w.blue ? s.x(w.blue.wl) : s.x(2 * w.peak.wl - w.red.wl);

  return (
    <g pointerEvents="none" className="text-ink">
      {step >= 1 ? (
        <g>
          <circle cx={px} cy={py} r={5} className="fill-none stroke-ink" strokeWidth={1.6} />
          <Tag x={px + (left ? 18 : -18)} y={py - 8} n={1} side={left ? 'right' : 'left'} />
        </g>
      ) : null}
      {step >= 2 ? (
        <g>
          <line
            x1={s.x(w.baseline.from.wl)}
            y1={s.y(w.baseline.from.a)}
            x2={s.x(w.baseline.to.wl)}
            y2={s.y(w.baseline.to.a)}
            className="stroke-ink"
            strokeWidth={1.4}
            strokeDasharray="6 4"
          />
          <circle cx={s.x(w.baseline.from.wl)} cy={s.y(w.baseline.from.a)} r={3.5} className="fill-ink" />
          <circle cx={s.x(w.baseline.to.wl)} cy={s.y(w.baseline.to.a)} r={3.5} className="fill-ink" />
          <Tag x={s.x((w.peak.wl + w.baseline.to.wl) / 2)} y={s.y(base((w.peak.wl + w.baseline.to.wl) / 2)) - 18} n={2} />
        </g>
      ) : null}
      {step >= 3 ? (
        <g>
          <line x1={px} y1={s.y(w.baselineAtPeak)} x2={px} y2={py} className="stroke-ink" strokeWidth={1.2} strokeDasharray="3 3" />
          <circle cx={px} cy={s.y(w.halfPoint.a)} r={3.5} className="fill-ink" />
          {/* Half-height line, parallel to the baseline */}
          <line
            x1={s.x(x0)}
            y1={s.y(base(x0) + half)}
            x2={s.x(x1)}
            y2={s.y(base(x1) + half)}
            className="stroke-ink-muted"
            strokeWidth={1.2}
            strokeDasharray="6 4"
          />
          <Tag x={s.x(x1) + 12} y={s.y(base(x1) + half)} n={3} />
        </g>
      ) : null}
      {step >= 4 ? (
        <g>
          {w.blue ? <circle cx={s.x(w.blue.wl)} cy={s.y(w.blue.a)} r={4.5} className="fill-accent stroke-bg" strokeWidth={1.5} /> : null}
          <circle cx={s.x(w.red.wl)} cy={s.y(w.red.a)} r={4.5} className="fill-accent stroke-bg" strokeWidth={1.5} />
          <line
            x1={blueX}
            x2={s.x(w.red.wl)}
            y1={yArrow + 16}
            y2={yArrow + 16}
            className="stroke-accent"
            strokeWidth={1.6}
            strokeDasharray={w.blue ? undefined : '4 3'}
          />
          <path d={`M${blueX + 6},${yArrow + 12} L${blueX},${yArrow + 16} L${blueX + 6},${yArrow + 20}`} className="fill-none stroke-accent" strokeWidth={1.6} />
          <path
            d={`M${s.x(w.red.wl) - 6},${yArrow + 12} L${s.x(w.red.wl)},${yArrow + 16} L${s.x(w.red.wl) - 6},${yArrow + 20}`}
            className="fill-none stroke-accent"
            strokeWidth={1.6}
          />
          <text x={(blueX + s.x(w.red.wl)) / 2} y={yArrow + 32} textAnchor="middle" fontSize={12} className="nf-num fill-ink">
            {`${w.method === 'red-hwhm' ? '2×HWHM' : 'FWHM'} = ${formatNumber(w.fwhm, 1)} nm`}
          </text>
          <Tag x={s.x(w.red.wl) + 16} y={yArrow + 36} n={4} />
        </g>
      ) : null}
    </g>
  );
}
