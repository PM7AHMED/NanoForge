import { useEffect, useId, useState, type ReactNode, type Ref } from 'react';
import { ScientificChart, type ChartSeries } from '../../components/chart';
import { Badge, BidiText, Button, Ltr, NumUnit, Tooltip } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { UVVIS } from '../../data/uvvis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { MethodOverlay } from './MethodOverlay';
import { METHOD_STEPS_AR, STATUS_AR, STATUS_TONE } from './texts';
import type { MeasuredAliquot, Range } from './uvvisModel';

export const HWHM_NOTE =
  'لا ينخفض الامتصاص إلى نصف الارتفاع في الجانب الأزرق، لأن امتصاص الانتقالات بين النطاقات يرتفع نحو الأشعة فوق البنفسجية. لذا قُدِّر العرض الكامل بضعف نصف العرض من الجانب الأحمر (2×HWHM)، على افتراض قمة متناظرة.';

const NO_PEAK = 'لا توجد قمة بلازمونية في المدى المرئي';

const BEER_TITLE = 'العينة مركّزة — خفّفها';
const BEER_WHY =
  'تجاوز الامتصاص 1.5، أي يصل إلى الكاشف أقل من 3% من الضوء. عندها يطغى الضوء الشارد والضجيج، ولا يبقى الامتصاص متناسباً مع التركيز كما يفترض قانون بير–لامبرت (Beer–Lambert، A = εcl)، فتتشوّه القمة في الجهاز الحقيقي (المحاكاة تفترض الخطية فلا تُظهر هذا التشوّه). لهذا تخفّف الورقة 5 قطرات من المحلول في 20 mL ماء قبل القياس: يبقى الامتصاص في المدى الخطي. زد ماء التخفيف أو قلّل القطرات.';

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-xl leading-tight text-ink">{children}</dd>
    </div>
  );
}

function BeerBanner() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-control bg-warn/10 px-3 py-2 text-sm text-warn">
      <div className="flex items-center gap-2">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M10 2.8 18 16.5H2L10 2.8Z" strokeLinejoin="round" />
          <path d="M10 8v4M10 14.2v.1" strokeLinecap="round" />
        </svg>
        <p className="min-w-0 flex-1 font-medium">{BEER_TITLE}</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="shrink-0 rounded-control px-2 py-0.5 text-sm text-ink underline-offset-4 hover:underline"
        >
          {open ? 'إخفاء' : 'لماذا؟'}
        </button>
      </div>
      {open ? (
        <p id={id} className="max-w-[65ch] ps-6 leading-relaxed text-ink">
          <BidiText>{BEER_WHY}</BidiText>
        </p>
      ) : null}
    </div>
  );
}

interface SpectrumPanelProps {
  range: Range;
  series: ChartSeries[];
  focused: MeasuredAliquot | null;
  /** Why the focused aliquot is not a normal colloid (one line); null when it is. */
  statusNote: string | null;
  onFocus: (id: string) => void;
  /** Highest absorbance among the curves shown. */
  aMax: number;
  pending: boolean;
  error: boolean;
  svgRef: Ref<SVGSVGElement>;
  className?: string;
}

/** Top of the main area: the spectra and the reading of the focused aliquot, always in view. */
export function SpectrumPanel({ range, series, focused, statusNote, onFocus, aMax, pending, error, svgRef, className }: SpectrumPanelProps) {
  const a = focused?.analysis ?? null;
  const status = focused?.status ?? null;
  const tone = status && status !== 'normal' ? STATUS_TONE[status] : null;
  const peak = a?.kind === 'peak' ? a : null;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (step >= 4) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => s + 1), step === 0 ? 0 : 1100);
    return () => window.clearTimeout(id);
  }, [playing, step]);
  const showMethod = () => {
    setStep(0);
    setPlaying(true);
  };
  const hideMethod = () => {
    setPlaying(false);
    setStep(0);
  };

  return (
    <section
      aria-labelledby="uv-spectrum-h"
      className={cx('flex min-h-0 flex-col gap-3 max-md:nf-scroll rounded-panel border border-line bg-glass p-4 shadow-panel', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="uv-spectrum-h" className="text-base font-semibold">
          طيف الامتصاص
          {focused ? (
            <span className="ms-2 text-sm font-normal text-ink-muted">
              القراءة للعيّنة <Ltr mono>{focused.label}</Ltr>
            </span>
          ) : null}
        </h2>
        <div className="flex items-center gap-2">
          {pending ? <span className="text-xs text-ink-muted">جارٍ القياس…</span> : null}
          <Badge tone="approx">
            <span aria-hidden="true">≈</span>
            {MODEL_LABELS_AR.empirical}
          </Badge>
        </div>
      </div>

      {error ? <p className="text-sm text-danger">تعذّر القياس. غيّر أحد الإعدادات للمحاولة مرة أخرى.</p> : null}

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
          <Tile label="الحالة">
            {status ? (
              <span className={cx('text-base', tone === 'danger' ? 'text-danger' : tone === 'warn' ? 'text-warn' : 'text-ink')}>
                {STATUS_AR[status]}
              </span>
            ) : (
              <NumUnit value="—" />
            )}
          </Tile>
          <Tile label="λmax">
            {peak ? <NumUnit value={formatNumber(peak.lambdaMax, 1)} unit="nm" /> : <span className="text-base text-ink-muted">لا قمة</span>}
          </Tile>
          <Tile label="FWHM">
            {peak ? (
              <span className="inline-flex items-baseline gap-2">
                <NumUnit value={formatNumber(peak.width.fwhm, 1)} unit="nm" />
                {peak.width.method === 'red-hwhm' ? (
                  <Tooltip content={HWHM_NOTE}>
                    <span className="nf-num rounded bg-glass-strong px-1.5 text-xs text-ink-muted">2×HWHM</span>
                  </Tooltip>
                ) : null}
              </span>
            ) : (
              <NumUnit value="—" />
            )}
          </Tile>
          <Tile label="الامتصاص عند λmax">
            {peak ? <NumUnit value={formatNumber(peak.aMax, 3)} /> : <NumUnit value="—" />}
          </Tile>
          <Tile label="أعلى امتصاص في المدى">
            <NumUnit value={Number.isFinite(aMax) ? formatNumber(aMax, 3) : '—'} />
          </Tile>
        </dl>
        {peak ? (
          step > 0 || playing ? (
            <Button size="sm" variant="ghost" onClick={hideMethod}>
              إخفاء الطريقة
            </Button>
          ) : (
            <Button size="sm" onClick={showMethod}>
              اعرض طريقة الحساب
            </Button>
          )
        ) : null}
      </div>

      {statusNote ? (
        <p className={cx('max-w-[65ch] text-sm', tone === 'danger' ? 'text-danger' : 'text-warn')}>
          <BidiText>{statusNote}</BidiText>
        </p>
      ) : null}
      {a?.kind === 'no-peak' ? <p className="text-sm text-ink-muted">{NO_PEAK}.</p> : null}
      {aMax > UVVIS.beerLambertMax.value ? <BeerBanner /> : null}

      <ScientificChart
        className="min-h-[220px] flex-1"
        series={series}
        xDomain={[range.min, range.max]}
        xLabel="الطول الموجي (nm)"
        yLabel="الامتصاص (a.u.)"
        xSymbol="λ"
        ySymbol="A"
        xUnit="nm"
        xDecimals={0}
        yDecimals={3}
        ariaLabel={`أطياف الامتصاص لـ ${series.length} عيّنات من ${range.min} إلى ${range.max} nm`}
        legendTitle="زمن السحب"
        showLegend={series.length > 0}
        focusedId={focused?.id ?? null}
        onFocusSeries={onFocus}
        svgRef={svgRef}
        overlay={peak && step > 0 ? (s) => <MethodOverlay s={s} w={peak.width} step={step} /> : undefined}
      />

      {peak && step > 0 ? (
        <ol aria-live="polite" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {METHOD_STEPS_AR.map((t, i) => (
            <li key={t} className={cx('flex items-baseline gap-1.5', i < step ? 'text-ink' : 'text-ink-faint')}>
              <Ltr mono>{i + 1}.</Ltr>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
