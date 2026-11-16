import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { Badge, BidiText, Ltr } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { TemLevel } from '../../data/tem';
import { rulerLengthNm, scaleBar, toImage, toSpecimen, type ImagePoint, type TemView } from '../../engine/analysis';
import type { SynthesisStatus } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { STATUS_AR, STATUS_TONE } from '../uvvis/texts';
import { cssVar, SIM_CAPTION } from './imageExport';
import { magnificationLabel, type Ruler } from './temModel';
import type { TemImage } from './useTemImage';

/** Smallest drag that counts as a ruler, CSS px. */
const MIN_DRAG_PX = 4;

/** Scale bar (bottom left) and magnification (top left), drawn into the image so they export with it. */
function drawAnnotations(ctx: CanvasRenderingContext2D, size: number, level: TemLevel, hrtem: boolean) {
  const bar = scaleBar(level);
  const len = bar.fraction * size;
  const m = size * 0.04;
  const h = Math.max(4, size * 0.011);
  const font = Math.round(size * 0.027);
  const mono = cssVar('--nf-font-mono') || 'monospace';
  ctx.save();
  ctx.font = `500 ${font}px ${mono}`;
  ctx.textBaseline = 'alphabetic';

  // Scale bar on a dark plate.
  const label = `${formatNumber(bar.nm, 0)} nm`;
  const plateW = Math.max(len, ctx.measureText(label).width) + 2 * font * 0.6;
  const plateH = h + font * 1.9;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
  ctx.fillRect(m - font * 0.6, size - m - plateH + font * 0.45, plateW, plateH);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(m, size - m - h, len, h);
  ctx.textAlign = 'center';
  ctx.fillText(label, m + len / 2, size - m - h - font * 0.45);

  // Magnification and mode.
  const mag = `${magnificationLabel(level)}${hrtem ? '  HRTEM' : ''}`;
  ctx.textAlign = 'left';
  const w = ctx.measureText(mag).width;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
  ctx.fillRect(m - font * 0.6, m - font * 0.5, w + font * 1.2, font * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(mag, m, m + font * 0.75);
  ctx.restore();
}

interface ImagePanelProps {
  image: TemImage | null;
  pending: boolean;
  error: boolean;
  /** The aliquot has no particles yet (before nucleation). */
  empty: boolean;
  status: SynthesisStatus | null;
  aliquotLabel: string | null;
  ruler: Ruler | null;
  /** Hand measurements of "قِس 20 جسيماً", drawn faintly. */
  manual: Ruler[];
  onRuler: (r: Ruler) => void;
  canvasRef: Ref<HTMLCanvasElement>;
  className?: string;
}

/** Top of the main area: the micrograph with its scale bar, and the ruler drawn on it. */
export function ImagePanel({
  image,
  pending,
  error,
  empty,
  status,
  aliquotLabel,
  ruler,
  manual,
  onRuler,
  canvasRef,
  className,
}: ImagePanelProps) {
  // Everything on the image follows the view it was rendered with.
  const view: TemView | null = image?.view ?? null;
  const boxRef = useRef<HTMLDivElement>(null);
  const ownCanvas = useRef<HTMLCanvasElement | null>(null);
  const [side, setSide] = useState(0);
  const [drag, setDrag] = useState<{ a: ImagePoint; b: ImagePoint } | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setSide(Math.max(0, Math.floor(Math.min(el.clientWidth, el.clientHeight))));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw the image whenever a new one arrives (the view travels with it).
  useEffect(() => {
    const canvas = ownCanvas.current;
    if (!canvas || !image || !view) return;
    canvas.width = image.size;
    canvas.height = image.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(image.pixels), image.size, image.size), 0, 0);
    drawAnnotations(ctx, image.size, view.level, image.hrtem && view.level === 2);
  }, [image, view]);

  const setRefs = (el: HTMLCanvasElement | null) => {
    ownCanvas.current = el;
    if (typeof canvasRef === 'function') canvasRef(el);
    else if (canvasRef) (canvasRef as { current: HTMLCanvasElement | null }).current = el;
  };

  const frac = (e: ReactPointerEvent<HTMLDivElement>): ImagePoint => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!view || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = frac(e);
    setDrag({ a: p, b: p });
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag) setDrag({ ...drag, b: frac(e) });
  };
  const onUp = () => {
    if (!drag || !view) return;
    const px = Math.hypot(drag.b.x - drag.a.x, drag.b.y - drag.a.y) * side;
    if (px >= MIN_DRAG_PX) {
      onRuler({ a: toSpecimen(drag.a, view), b: toSpecimen(drag.b, view), length: rulerLengthNm(drag.a, drag.b, view) });
    }
    setDrag(null);
  };

  const live = drag && view ? { a: drag.a, b: drag.b, length: rulerLengthNm(drag.a, drag.b, view) } : null;
  const shownRuler = live ?? (ruler && view ? { a: toImage(ruler.a, view), b: toImage(ruler.b, view), length: ruler.length } : null);
  const tone = status && status !== 'normal' ? STATUS_TONE[status] : null;
  const decimals = view && view.level === 2 ? 2 : 1;

  return (
    <section
      aria-labelledby="tem-image-h"
      className={cx('flex min-h-0 min-w-0 flex-col gap-2 rounded-panel border border-line bg-glass p-3 shadow-panel sm:p-4', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tem-image-h" className="text-base font-semibold">
          الصورة
          {aliquotLabel ? (
            <span className="ms-2 text-sm font-normal text-ink-muted">
              العيّنة <Ltr mono>{aliquotLabel}</Ltr>
            </span>
          ) : null}
          {status ? (
            <span className={cx('ms-2 text-sm font-normal', tone === 'danger' ? 'text-danger' : tone === 'warn' ? 'text-warn' : 'text-ink-muted')}>
              · {STATUS_AR[status]}
            </span>
          ) : null}
        </h2>
        <div className="flex items-center gap-2">
          {pending ? <span className="text-xs text-ink-muted">جارٍ التصوير…</span> : null}
          <Badge tone="approx">
            <span aria-hidden="true">≈</span>
            {MODEL_LABELS_AR.empirical}
          </Badge>
        </div>
      </div>

      <div ref={boxRef} className="relative flex min-h-0 flex-1 items-center justify-center max-md:min-h-[240px]">
        <div dir="ltr" className="relative" style={{ width: side, height: side }}>
          <canvas
            ref={setRefs}
            role="img"
            aria-label={`${SIM_CAPTION}${aliquotLabel ? `، العيّنة ${aliquotLabel}` : ''}`}
            className={cx('block h-full w-full rounded-[6px] bg-[#c7c7c7]', !image && 'opacity-0')}
          />
          <div
            className="absolute inset-0 cursor-crosshair touch-none"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => setDrag(null)}
          >
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              {view
                ? manual.map((m, i) => {
                    const a = toImage(m.a, view);
                    const b = toImage(m.b, view);
                    return (
                      <line
                        key={i}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="rgb(var(--nf-accent))"
                        strokeOpacity={0.75}
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })
                : null}
              {shownRuler ? (
                <g>
                  <line
                    x1={shownRuler.a.x}
                    y1={shownRuler.a.y}
                    x2={shownRuler.b.x}
                    y2={shownRuler.b.y}
                    stroke="#0b1220"
                    strokeWidth={4}
                    strokeOpacity={0.6}
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={shownRuler.a.x}
                    y1={shownRuler.a.y}
                    x2={shownRuler.b.x}
                    y2={shownRuler.b.y}
                    stroke="#ffd166"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              ) : null}
            </svg>
            {shownRuler ? (
              <span
                className="nf-num pointer-events-none absolute -translate-x-1/2 -translate-y-[calc(100%+8px)] whitespace-nowrap rounded-control bg-bg-raised/90 px-2 py-0.5 text-sm text-ink shadow-panel"
                style={{
                  left: `${((shownRuler.a.x + shownRuler.b.x) / 2) * 100}%`,
                  top: `${(Math.min(shownRuler.a.y, shownRuler.b.y)) * 100}%`,
                }}
              >
                {formatNumber(shownRuler.length, decimals)} nm
              </span>
            ) : null}
          </div>
          {empty ? (
            <p className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-control bg-bg-raised/90 px-3 py-2 text-center text-sm text-ink">
              لا توجد جسيمات في هذه العيّنة بعد: سُحبت قبل أن يبدأ التنوّي.
            </p>
          ) : null}
          {error ? (
            <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-control bg-bg-raised/90 px-3 py-2 text-center text-sm text-danger">
              تعذّر إنشاء الصورة.
            </p>
          ) : null}
        </div>
      </div>

      <p className="text-center text-xs text-ink-muted">
        <BidiText>{SIM_CAPTION}</BidiText>
      </p>
    </section>
  );
}
