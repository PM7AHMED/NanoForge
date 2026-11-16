import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { logTicks, niceTicks, padExtent, stepDecimals, yExtent } from './scale';

export interface ChartSeries {
  id: string;
  /** Legend text (short, e.g. "5 min"). */
  label: string;
  color: string;
  /** x values in ascending order. */
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  /** Draw a dot at every point (sparse data such as a time series). */
  markers?: boolean;
  /** Draw the connecting line (default true). */
  line?: boolean;
  /** Shape of the markers (default circle). A diamond stands out for published data. */
  marker?: 'circle' | 'diamond';
  /** Dashed line (e.g. a model curve under measured points). */
  dashed?: boolean;
  /** Short Arabic tag after the legend text (e.g. a status), in a status colour. */
  tag?: { text: string; tone: 'warn' | 'danger' };
}

export interface ChartScales {
  x: (v: number) => number;
  y: (v: number) => number;
  xDomain: [number, number];
  yDomain: [number, number];
  plot: { left: number; top: number; right: number; bottom: number; width: number; height: number };
}

interface ScientificChartProps {
  series: ChartSeries[];
  /** Full x range shown when not zoomed. */
  xDomain: [number, number];
  /** Logarithmic x axis (the domain must be positive). Default linear. */
  xScale?: 'linear' | 'log';
  /** Fixed y range; by default it fits the visible data (from 0 when the data are positive). */
  yDomain?: [number, number];
  /** Axis titles (Arabic, with the unit). */
  xLabel: string;
  yLabel: string;
  /** Symbols and units of the crosshair readout, e.g. "λ" / "nm". */
  xSymbol?: string;
  ySymbol?: string;
  xUnit?: string;
  yUnit?: string;
  xDecimals?: number;
  yDecimals?: number;
  /** Accessible description of the chart. */
  ariaLabel: string;
  legendTitle?: string;
  /** Shown when there are ≥ 2 series unless set. */
  showLegend?: boolean;
  /** Series drawn thicker; clicking a legend row reports its id. */
  focusedId?: string | null;
  onFocusSeries?: (id: string) => void;
  /** Extra SVG drawn over the curves, inside the plot clip, with the current scales. */
  overlay?: (scales: ChartScales) => ReactNode;
  zoomable?: boolean;
  /** Smaller margins for small multiples. */
  compact?: boolean;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}

/** One data marker: a dot, or a diamond for published points. */
function Marker({ shape = 'circle', x, y, color }: { shape?: ChartSeries['marker']; x: number; y: number; color: string }) {
  if (shape === 'diamond') {
    return (
      <path
        d={`M${x},${y - 6}L${x + 6},${y}L${x},${y + 6}L${x - 6},${y}Z`}
        style={{ fill: color }}
        className="stroke-bg"
        strokeWidth={1.5}
      />
    );
  }
  return <circle cx={x} cy={y} r={4} style={{ fill: color }} className="stroke-bg" strokeWidth={2} />;
}

/** Value of a series at x by linear interpolation; NaN outside its x range. */
function interpAt(xs: ArrayLike<number>, ys: ArrayLike<number>, x: number): number {
  const n = xs.length;
  if (n === 0 || x < (xs[0] as number) || x > (xs[n - 1] as number)) return Number.NaN;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((xs[mid] as number) <= x) lo = mid;
    else hi = mid;
  }
  const x0 = xs[lo] as number;
  const x1 = xs[hi] as number;
  const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
  return (ys[lo] as number) + t * ((ys[hi] as number) - (ys[lo] as number));
}

interface Hover {
  px: number;
  py: number;
  x: number;
  y: number;
  /** The nearest series and its value at x. */
  seriesId: string | null;
  sx: number;
  sy: number;
}

/**
 * Scientific line chart in SVG, laid out left to right inside the RTL page:
 * gridlines, clean ticks, a crosshair that reads (x, y) and the nearest curve,
 * drag-to-zoom and a reset button, and a legend. Used by UV-Vis, TEM and the
 * comparison page.
 */
export function ScientificChart({
  series,
  xDomain,
  xScale = 'linear',
  yDomain,
  xLabel,
  yLabel,
  xSymbol = 'x',
  ySymbol = 'y',
  xUnit = '',
  yUnit = '',
  xDecimals,
  yDecimals,
  ariaLabel,
  legendTitle,
  showLegend,
  focusedId = null,
  onFocusSeries,
  overlay,
  zoomable = true,
  compact = false,
  svgRef,
  className,
}: ScientificChartProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [zoom, setZoom] = useState<{ x: [number, number]; y: [number, number] | null } | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const m = compact ? { l: 50, r: 10, t: 8, b: 34 } : { l: 62, r: 14, t: 12, b: 42 };
  const plot = {
    left: m.l,
    top: m.t,
    right: Math.max(m.l + 10, size.w - m.r),
    bottom: Math.max(m.t + 10, size.h - m.b),
    width: 0,
    height: 0,
  };
  plot.width = plot.right - plot.left;
  plot.height = plot.bottom - plot.top;

  const xd: [number, number] = zoom?.x ?? xDomain;
  const yd: [number, number] = useMemo(() => {
    if (zoom?.y) return zoom.y;
    if (yDomain && !zoom) return yDomain;
    const ext = yExtent(series, xd[0], xd[1]);
    return ext ? padExtent(ext) : [0, 1];
  }, [zoom, yDomain, series, xd]);

  const logX = xScale === 'log' && xd[0] > 0 && xd[1] > xd[0];
  const sx = useCallback(
    (v: number) =>
      logX
        ? plot.left + (Math.log(v / xd[0]) / Math.log(xd[1] / xd[0])) * plot.width
        : plot.left + ((v - xd[0]) / (xd[1] - xd[0] || 1)) * plot.width,
    [plot.left, plot.width, xd, logX],
  );
  const sy = useCallback((v: number) => plot.bottom - ((v - yd[0]) / (yd[1] - yd[0] || 1)) * plot.height, [plot.bottom, plot.height, yd]);
  const invX = (px: number) => {
    const f = (px - plot.left) / (plot.width || 1);
    return logX ? xd[0] * (xd[1] / xd[0]) ** f : xd[0] + f * (xd[1] - xd[0]);
  };
  const invY = (py: number) => yd[0] + ((plot.bottom - py) / (plot.height || 1)) * (yd[1] - yd[0]);

  const linearXt = niceTicks(xd[0], xd[1], Math.max(2, Math.round(plot.width / (compact ? 70 : 90))));
  const logXt = logX ? logTicks(xd[0], xd[1]) : null;
  const xt = logXt ? { ticks: logXt.ticks, step: linearXt.step } : linearXt;
  const yt = niceTicks(yd[0], yd[1], Math.max(2, Math.round(plot.height / (compact ? 34 : 48))));
  const xDec = xDecimals ?? stepDecimals(xt.step);
  const yDec = yDecimals ?? stepDecimals(yt.step);
  const xTickDec = (i: number) => logXt?.decimals[i] ?? stepDecimals(xt.step);
  // Log ticks bunch up toward the top of each decade: label only those with room.
  const xLabelled = (() => {
    let last = Number.NEGATIVE_INFINITY;
    return xt.ticks.map((v) => {
      const px = sx(v);
      if (logXt && px - last < 34) return false;
      last = px;
      return true;
    });
  })();
  const yTickDec = stepDecimals(yt.step);

  const paths = useMemo(
    () =>
      series.map((s) => {
        let d = '';
        const pts: [number, number][] = [];
        for (let i = 0; i < s.x.length; i++) {
          const x = s.x[i] as number;
          const y = s.y[i] as number;
          if (!Number.isFinite(y)) {
            d += ' ';
            continue;
          }
          // Keep one point past each edge so the clipped line reaches the border.
          const next = s.x[i + 1] as number | undefined;
          const prev = s.x[i - 1] as number | undefined;
          if (x < xd[0] && (next === undefined || next < xd[0])) continue;
          if (x > xd[1] && (prev === undefined || prev > xd[1])) continue;
          const px = sx(x);
          const py = sy(y);
          d += `${d === '' || d.endsWith(' ') ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
          if (x >= xd[0] && x <= xd[1]) pts.push([px, py]);
        }
        return { s, d: d.trim(), pts };
      }),
    [series, xd, sx, sy],
  );

  const legendOn = showLegend ?? series.length > 1;
  const clipId = useRef(`nf-clip-${Math.random().toString(36).slice(2, 8)}`).current;

  const local = (e: ReactPointerEvent) => {
    const r = (e.currentTarget as Element).getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };
  const inPlot = (px: number, py: number) => px >= plot.left && px <= plot.right && py >= plot.top && py <= plot.bottom;
  const clampX = (px: number) => Math.min(plot.right, Math.max(plot.left, px));
  const clampY = (py: number) => Math.min(plot.bottom, Math.max(plot.top, py));

  const updateHover = (px: number, py: number) => {
    if (!inPlot(px, py)) {
      setHover(null);
      return;
    }
    const x = invX(px);
    let best: { id: string; sx: number; sy: number; dist: number } | null = null;
    for (const s of series) {
      if (s.markers && s.line === false) {
        for (let i = 0; i < s.x.length; i++) {
          const vx = s.x[i] as number;
          const vy = s.y[i] as number;
          if (!Number.isFinite(vy)) continue;
          const dist = Math.hypot(sx(vx) - px, sy(vy) - py);
          if (!best || dist < best.dist) best = { id: s.id, sx: vx, sy: vy, dist };
        }
        continue;
      }
      const vy = interpAt(s.x, s.y, x);
      if (!Number.isFinite(vy)) continue;
      let vx = x;
      let yy = vy;
      if (s.markers) {
        // Snap to the nearest data point of sparse series.
        let k = 0;
        for (let i = 1; i < s.x.length; i++) if (Math.abs((s.x[i] as number) - x) < Math.abs((s.x[k] as number) - x)) k = i;
        vx = s.x[k] as number;
        yy = s.y[k] as number;
      }
      const dist = Math.abs(sy(yy) - py);
      if (!best || dist < best.dist) best = { id: s.id, sx: vx, sy: yy, dist };
    }
    setHover({ px, py, x, y: invY(py), seriesId: best?.id ?? null, sx: best?.sx ?? x, sy: best?.sy ?? Number.NaN });
  };

  // Touch: one finger reads the curve under it (no zoom box); two fingers pinch-zoom the x axis.
  const touches = useRef(new Map<number, number>());
  const pinch = useRef<{ a: number; b: number; va: number; vb: number } | null>(null);
  const fwd = (v: number) => (logX ? Math.log(v) : v);
  const back = (u: number) => (logX ? Math.exp(u) : u);
  const startPinch = () => {
    const [a, b] = [...touches.current.values()] as [number, number];
    pinch.current = { a, b, va: fwd(invX(a)), vb: fwd(invX(b)) };
    setHover(null);
  };
  const movePinch = () => {
    const p = pinch.current;
    if (!p || touches.current.size < 2) return;
    const [a, b] = [...touches.current.values()] as [number, number];
    if (Math.abs(b - a) < 8) return;
    // The data values first under the two fingers stay under them.
    const perPx = (p.vb - p.va) / (b - a);
    let u0 = p.va - (a - plot.left) * perPx;
    let u1 = u0 + plot.width * perPx;
    const [f0, f1] = [fwd(xDomain[0]), fwd(xDomain[1])];
    if (u1 - u0 >= f1 - f0) {
      setZoom(null);
      return;
    }
    if (u0 < f0) [u0, u1] = [f0, f0 + (u1 - u0)];
    if (u1 > f1) [u0, u1] = [f1 - (u1 - u0), f1];
    setZoom({ x: [back(u0), back(u1)], y: null });
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const { px, py } = local(e);
    if (e.pointerType === 'touch') {
      e.currentTarget.setPointerCapture(e.pointerId);
      touches.current.set(e.pointerId, px);
      if (touches.current.size === 2 && zoomable) startPinch();
      else if (touches.current.size === 1) updateHover(px, py);
      return;
    }
    if (!zoomable || e.button !== 0) return;
    if (!inPlot(px, py)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ x0: px, y0: py, x1: px, y1: py });
  };
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const { px, py } = local(e);
    if (e.pointerType === 'touch') {
      if (!touches.current.has(e.pointerId)) return;
      touches.current.set(e.pointerId, px);
      if (pinch.current) movePinch();
      else updateHover(px, py);
      return;
    }
    if (drag) setDrag({ ...drag, x1: clampX(px), y1: clampY(py) });
    updateHover(px, py);
  };
  const endTouch = (e: ReactPointerEvent<SVGSVGElement>) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
  };
  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      // The readout stays where the finger lifted.
      endTouch(e);
      return;
    }
    if (!drag) return;
    const w = Math.abs(drag.x1 - drag.x0);
    const h = Math.abs(drag.y1 - drag.y0);
    if (w > 6) {
      const xa = invX(Math.min(drag.x0, drag.x1));
      const xb = invX(Math.max(drag.x0, drag.x1));
      // A flat drag zooms the x axis only; the y axis then fits the visible data.
      const y: [number, number] | null = h > 12 ? [invY(Math.max(drag.y0, drag.y1)), invY(Math.min(drag.y0, drag.y1))] : null;
      setZoom({ x: [xa, xb], y });
    }
    setDrag(null);
  };

  const hovered = hover?.seriesId ? series.find((s) => s.id === hover.seriesId) ?? null : null;
  const fs = compact ? 12 : 12;
  // Legend column: line + label (mono, ≈7 px per character) + optional tag (≈6.5 px per Arabic letter).
  const labelW = (s: ChartSeries) => 26 + s.label.length * 7.2;
  const tagW = (s: ChartSeries) => (s.tag ? 10 + s.tag.text.length * 6.5 : 0);
  const colW = Math.min(230, Math.max(90, ...series.map((s) => labelW(s) + tagW(s) + 14)));
  const head = legendTitle ? 22 : 8;
  // Two columns when one would cover more than half the plot's height.
  const legendCols = legendOn && series.length * 18 + head + 6 > plot.height * 0.5 && series.length > 2 ? 2 : 1;
  const legendRows = legendOn ? Math.ceil(series.length / legendCols) : 0;
  const legendW = colW * legendCols;
  const legendH = legendRows * 18 + head + 6;

  return (
    <div ref={boxRef} dir="ltr" className={cx('relative min-h-0 select-none', className)}>
      {size.w > 0 && size.h > 0 ? (
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          role="img"
          aria-label={ariaLabel}
          className="block touch-none font-sans"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(e) => {
            if (e.pointerType === 'touch') endTouch(e);
            setDrag(null);
          }}
          onPointerLeave={(e) => {
            if (!drag && e.pointerType !== 'touch') setHover(null);
          }}
          onDoubleClick={() => setZoom(null)}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={plot.left} y={plot.top} width={plot.width} height={plot.height} />
            </clipPath>
          </defs>

          {/* Grid */}
          <g className="stroke-white/[0.07]" strokeWidth={1}>
            {xt.ticks.map((v) => (
              <line key={`gx${v}`} x1={sx(v)} x2={sx(v)} y1={plot.top} y2={plot.bottom} />
            ))}
            {yt.ticks.map((v) => (
              <line key={`gy${v}`} x1={plot.left} x2={plot.right} y1={sy(v)} y2={sy(v)} />
            ))}
          </g>

          {/* Axes */}
          <g className="stroke-ink-faint" strokeWidth={1}>
            <line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
            <line x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.bottom} />
          </g>
          <g className="fill-ink-muted nf-num" fontSize={fs}>
            {xt.ticks.map((v, i) => (
              <g key={`tx${v}`}>
                <line x1={sx(v)} x2={sx(v)} y1={plot.bottom} y2={plot.bottom + 4} className="stroke-ink-faint" />
                {xLabelled[i] ? (
                  <text x={sx(v)} y={plot.bottom + 17} textAnchor="middle">
                    {formatNumber(v, xTickDec(i))}
                  </text>
                ) : null}
              </g>
            ))}
            {yt.ticks.map((v) => (
              <g key={`ty${v}`}>
                <line x1={plot.left - 4} x2={plot.left} y1={sy(v)} y2={sy(v)} className="stroke-ink-faint" />
                <text x={plot.left - 7} y={sy(v)} textAnchor="end" dominantBaseline="middle">
                  {formatNumber(v, yTickDec)}
                </text>
              </g>
            ))}
          </g>
          <g className="fill-ink-muted" fontSize={fs}>
            <text x={plot.left + plot.width / 2} y={size.h - 6} textAnchor="middle" direction="rtl">
              {xLabel}
            </text>
            <text
              transform={`translate(${compact ? 12 : 14} ${plot.top + plot.height / 2}) rotate(-90)`}
              textAnchor="middle"
              dominantBaseline="middle"
              direction="rtl"
            >
              {yLabel}
            </text>
          </g>

          {/* Curves */}
          <g clipPath={`url(#${clipId})`}>
            {paths.map(({ s, d, pts }) => {
              const dim = focusedId !== null && focusedId !== s.id;
              return (
                <g key={s.id} opacity={dim ? 0.55 : 1}>
                  {s.line !== false && d ? (
                    <path
                      d={d}
                      fill="none"
                      style={{ stroke: s.color }}
                      strokeDasharray={s.dashed ? '6 4' : undefined}
                      strokeWidth={focusedId === s.id ? 2.75 : 2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  ) : null}
                  {s.markers ? pts.map(([px, py], i) => <Marker key={i} shape={s.marker} x={px} y={py} color={s.color} />) : null}
                </g>
              );
            })}
            {overlay ? overlay({ x: sx, y: sy, xDomain: xd, yDomain: yd, plot }) : null}
          </g>

          {/* Legend (top right, inside the plot) */}
          {legendOn && plot.width > legendW + 40 ? (
            <g transform={`translate(${plot.right - legendW - 8} ${plot.top + 8})`}>
              <rect width={legendW} height={legendH} rx={8} className="fill-bg/85 stroke-white/10" />
              {legendTitle ? (
                <text x={legendW - 10} y={16} textAnchor="start" direction="rtl" fontSize={12} className="fill-ink-muted">
                  {legendTitle}
                </text>
              ) : null}
              {series.map((s, i) => {
                const y = head + (i % legendRows) * 18;
                const x = 10 + Math.floor(i / legendRows) * colW;
                const active = focusedId === s.id;
                return (
                  <g
                    key={s.id}
                    transform={`translate(${x} ${y})`}
                    className={onFocusSeries ? 'cursor-pointer' : undefined}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onFocusSeries?.(s.id)}
                  >
                    <rect x={-4} y={0} width={colW - 12} height={18} fill="transparent" />
                    {s.line === false ? (
                      <Marker shape={s.marker} x={9} y={9} color={s.color} />
                    ) : (
                      <line
                        x1={0}
                        x2={18}
                        y1={9}
                        y2={9}
                        style={{ stroke: s.color }}
                        strokeDasharray={s.dashed ? '5 3' : undefined}
                        strokeWidth={active ? 3.5 : 2.5}
                        strokeLinecap="round"
                      />
                    )}
                    <text x={26} y={9} dominantBaseline="middle" fontSize={12} className={cx('nf-num', active ? 'fill-ink' : 'fill-ink-muted')}>
                      {s.label}
                    </text>
                    {s.tag ? (
                      // Under direction="rtl", textAnchor="end" is the left edge of the text.
                      <text
                        x={labelW(s) + 8}
                        y={9}
                        dominantBaseline="middle"
                        direction="rtl"
                        textAnchor="end"
                        fontSize={12}
                        className={s.tag.tone === 'danger' ? 'fill-danger' : 'fill-warn'}
                      >
                        {s.tag.text}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* Crosshair */}
          {hover && !drag ? (
            <g pointerEvents="none">
              <line x1={hover.px} x2={hover.px} y1={plot.top} y2={plot.bottom} className="stroke-ink-muted" strokeDasharray="3 3" />
              <line x1={plot.left} x2={plot.right} y1={hover.py} y2={hover.py} className="stroke-ink-muted" strokeDasharray="3 3" />
              {hovered && Number.isFinite(hover.sy) ? (
                <circle cx={sx(hover.sx)} cy={sy(hover.sy)} r={4.5} style={{ fill: hovered.color }} className="stroke-bg" strokeWidth={2} />
              ) : null}
            </g>
          ) : null}

          {/* Zoom rectangle */}
          {drag ? (
            <rect
              x={Math.min(drag.x0, drag.x1)}
              y={Math.abs(drag.y1 - drag.y0) > 12 ? Math.min(drag.y0, drag.y1) : plot.top}
              width={Math.abs(drag.x1 - drag.x0)}
              height={Math.abs(drag.y1 - drag.y0) > 12 ? Math.abs(drag.y1 - drag.y0) : plot.height}
              className="fill-accent/10 stroke-accent/60"
              strokeDasharray="4 3"
            />
          ) : null}
        </svg>
      ) : null}

      {hover && !drag ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 rounded-control border border-line bg-bg-raised/95 px-2.5 py-1.5 text-xs shadow-panel"
          style={{
            left: hover.px > size.w / 2 ? undefined : hover.px + 14,
            right: hover.px > size.w / 2 ? size.w - hover.px + 14 : undefined,
            top: Math.max(4, Math.min(size.h - 64, hover.py - 52)),
          }}
        >
          <div className="nf-num whitespace-nowrap text-ink">
            {xSymbol} = {formatNumber(hover.x, xDec + 1)} {xUnit}
            <span className="text-ink-faint"> · </span>
            {ySymbol} = {formatNumber(hover.y, yDec + 1)} {yUnit}
          </div>
          {hovered && Number.isFinite(hover.sy) ? (
            <div className="nf-num mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-ink-muted">
              <span className="inline-block h-0.5 w-3 rounded" style={{ backgroundColor: hovered.color }} />
              {hovered.label}: {xSymbol} = {formatNumber(hover.sx, xDec + 1)}, {ySymbol} = {formatNumber(hover.sy, yDec + 2)}
            </div>
          ) : null}
        </div>
      ) : null}

      {zoom ? (
        <button
          type="button"
          onClick={() => setZoom(null)}
          className="absolute z-10 rounded-control border border-line bg-bg-raised/95 px-2.5 py-1 text-xs text-ink hover:border-accent/60 print:hidden"
          style={{ left: plot.left + 8, top: plot.top + 8 }}
          dir="rtl"
        >
          إعادة التكبير
        </button>
      ) : null}
    </div>
  );
}
