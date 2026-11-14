import { useMemo, useState, type ReactNode } from 'react';
import { Badge, BidiText, Ltr, NumUnit, StatReadout } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { SynthesisStatus } from '../../engine/synthesis';
import { formatNumber, formatSci, toDisplay } from '../../lib/units';
import type { ObservationEntry } from '../../store/runStore';
import { useSimClock } from '../../store/simClock';
import { FloatingPanel } from './FloatingPanel';
import { logLine } from './observations';
import type { ReactorSetup } from './reactorSetup';
import { beamVisibility, fmtClock, frameAt, SPARK, temperatureAt, type LiveFrame } from './runModel';

const STATUS_AR: Record<SynthesisStatus, string> = {
  normal: 'غروي مستقر',
  incomplete: 'اختزال غير مكتمل',
  aggregating: 'تكتّل الجسيمات',
  precipitated: 'ترسّب المعدن',
};

const CLEAR = '#eef3f6';

interface ReadingsPanelProps {
  setup: ReactorSetup;
  frames: LiveFrame[];
  computing: boolean;
  /** The run has started (Start was pressed). */
  started: boolean;
  log: ObservationEntry[];
  laser: boolean;
  className?: string;
}

/** Small spectrum of the diluted sample now; y scaled to the largest absorbance of the run. */
function Sparkline({ values, max }: { values: number[]; max: number }) {
  const W = 240;
  const H = 56;
  const n = values.length;
  const x = (i: number) => (i / Math.max(1, n - 1)) * W;
  const y = (v: number) => H - 2 - (max > 0 ? Math.min(1, v / max) : 0) * (H - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const tick = (wl: number) => ((wl - SPARK.min) / (SPARK.max - SPARK.min)) * W;
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-xs text-ink-muted">طيف العيّنة المخفّفة الآن (UV-Vis)</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" role="img" aria-label="طيف الامتصاص للحظة الحالية">
        {[400, 600, 800].map((wl) => (
          <line key={wl} x1={tick(wl)} x2={tick(wl)} y1={0} y2={H} stroke="rgb(var(--nf-ink) / 0.08)" />
        ))}
        <line x1={0} x2={W} y1={H - 2} y2={H - 2} stroke="rgb(var(--nf-ink) / 0.2)" />
        {n > 0 ? <path d={d} fill="none" stroke="rgb(var(--nf-accent))" strokeWidth={1.6} strokeLinejoin="round" /> : null}
      </svg>
      <div dir="ltr" className="nf-num relative h-4 text-xs text-ink-muted">
        {[400, 600, 800].map((wl) => (
          <span key={wl} className="absolute -translate-x-1/2" style={{ left: `${(tick(wl) / W) * 100}%` }}>
            {wl}
          </span>
        ))}
        <span className="absolute right-0">nm</span>
      </div>
    </figure>
  );
}

function beamWordAr(v: number): string {
  if (v < 0.02) return 'لا يكاد يُرى';
  if (v < 0.3) return 'خافت';
  if (v < 0.7) return 'واضح';
  return 'قوي جداً';
}

/** "القراءات الحية": what the instruments read at the current time, the laser's reading and the observation log. */
export function ReadingsPanel({ setup, frames, computing, started, log, laser, className }: ReadingsPanelProps) {
  const t = useSimClock((s) => s.simTime);
  const f = t >= 0 ? frameAt(frames, t) : null;
  const sparkMax = useMemo(() => frames.reduce((m, fr) => Math.max(m, ...fr.spark), 0), [frames]);
  const visibleLog = log.filter((e) => e.t <= t + 1e-6);
  const [copied, setCopied] = useState(false);

  const s = f?.state;
  const status: ReactNode = !started
    ? 'لم يبدأ التفاعل'
    : t < 0
      ? (
          <>
            تسخين حتى <NumUnit value={formatNumber(toDisplay(setup.temperatureK, '°C'), 0)} unit="°C" />
          </>
        )
      : !s
        ? computing
          ? 'جارٍ الحساب…'
          : 'لم يبدأ التفاعل'
        : s.status === 'normal' && s.X < 0.99
          ? 'جارٍ الاختزال'
          : STATUS_AR[s.status];
  const hex = f?.flaskHex ?? CLEAR;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(visibleLog.map(logLine).join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const sc = f?.scattering;
  const vis = sc ? beamVisibility(sc.mu) : 0;

  return (
    <FloatingPanel title="القراءات الحية" className={className}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span
            className="nf-swatch h-11 w-11 shrink-0 rounded-control border border-white/15"
            style={{ backgroundColor: hex }}
            role="img"
            aria-label={`لون المحلول ${hex}`}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-ink-muted">الحالة</span>
            <span className="text-base text-ink">{status}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <StatReadout label="الزمن" value={fmtClock(t)} unit="min" />
          <StatReadout label="الحرارة" value={formatNumber(toDisplay(s?.temperatureK ?? temperatureAt(setup, t), '°C'), 1, 1)} unit="°C" />
          <StatReadout label="نسبة الاختزال X" value={formatNumber((s?.X ?? 0) * 100, 1)} unit="%" />
          <StatReadout label="القطر الوسيط" value={s && s.dMedian > 0 ? formatNumber(s.dMedian, 1) : '—'} unit="nm" />
          <StatReadout label="σg" value={s && s.dMedian > 0 ? formatNumber(s.sigmaG, 2) : '—'} />
        </div>

        <Sparkline values={f?.spark ?? []} max={sparkMax} />

        {laser ? (
          <section aria-label="تأثير تندال" className="flex flex-col gap-1.5 rounded-control bg-glass px-3 py-2.5">
            <h3 className="text-sm font-semibold">
              تأثير تندال <Ltr>(Tyndall effect)</Ltr>
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              تشتّت الجسيمات ضوء الليزر (<Ltr>532 nm</Ltr>) فيظهر مساره في السائل، وشدّته تتناسب مع <Ltr>N·C_sca</Ltr>.
              الجسيمات الصغيرة جداً تعطي أثراً خافتاً، والكبيرة أو المتكتّلة أثراً واضحاً.
            </p>
            {sc ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-ink-muted">
                  <Ltr>N·C_sca(532)</Ltr>
                </dt>
                <dd>
                  <Ltr mono className="text-ink">
                    {formatSci(sc.mu, 1)}
                    <span className="ms-1 text-ink-muted">cm⁻¹</span>
                  </Ltr>
                </dd>
                <dt className="text-ink-muted">عدد الجسيمات N</dt>
                <dd>
                  <Ltr mono className="text-ink">
                    {formatSci(sc.particlesPerCm3, 1)}
                    <span className="ms-1 text-ink-muted">cm⁻³</span>
                  </Ltr>
                </dd>
                <dt className="text-ink-muted">
                  <Ltr>C_sca</Ltr> للجسيم
                </dt>
                <dd>
                  <Ltr mono className="text-ink">
                    {formatSci(sc.cScaCm2 * 1e14, 1)}
                    <span className="ms-1 text-ink-muted">nm²</span>
                  </Ltr>
                </dd>
                <dt className="text-ink-muted">الأثر</dt>
                <dd className="text-ink">
                  {beamWordAr(vis)}
                  {sc.mu > 0 && sc.muAggregates / sc.mu > 0.05 ? (
                    <span className="text-ink-muted">
                      {' '}
                      (<Ltr mono>{formatNumber((sc.muAggregates / sc.mu) * 100, 0)}%</Ltr> من التكتّلات، تقريب نوعي)
                    </span>
                  ) : null}
                </dd>
              </dl>
            ) : (
              <p className="text-xs text-ink-muted">لا جسيمات بعد: لا يظهر مسار الشعاع في الماء.</p>
            )}
          </section>
        ) : null}

        <section aria-label="سجل الملاحظات" className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">سجل الملاحظات</h3>
            <button
              type="button"
              onClick={copy}
              disabled={visibleLog.length === 0}
              className="min-h-8 rounded-control px-2 text-xs text-ink-muted hover:bg-glass-strong hover:text-ink disabled:opacity-45"
              title="ينسخ السجل للصقه في التقرير"
            >
              {copied ? 'نُسخ' : 'نسخ للتقرير'}
            </button>
          </div>
          {visibleLog.length === 0 ? (
            <p className="text-xs text-ink-muted">تظهر هنا تغيّرات اللون أثناء التجربة.</p>
          ) : (
            <ol className="flex flex-col gap-1 text-sm leading-relaxed">
              {visibleLog.map((e) => (
                <li key={`${e.t}-${e.text}`} className="flex gap-2">
                  <Ltr mono className="shrink-0 text-xs leading-6 text-ink-muted">
                    t = {fmtClock(e.t)}
                  </Ltr>
                  <span className="text-ink">
                    — <BidiText>{e.text}</BidiText>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <Badge tone="approx" className="self-start">
          <span aria-hidden="true">≈</span>
          {MODEL_LABELS_AR.empirical}
        </Badge>
      </div>
    </FloatingPanel>
  );
}
