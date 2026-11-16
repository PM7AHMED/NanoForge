import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ScientificChart, type ChartSeries } from '../../components/chart';
import { ApproxBadge, BidiText, Formula, Ltr, NumUnit } from '../../components/ui';
import type { MetalId } from '../../data/metals';
import { PRECURSOR_BANDS } from '../../data/synthesis';
import { HAISS, UVVIS } from '../../data/uvvis';
import {
  diameterFromPeak,
  haissFromPeak,
  haissFromRatio,
  type PeakTable,
  type SizeEstimate,
} from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { evolutionCaptionAr, firstAggregated } from './texts';
import { absorbanceAt, type MeasuredAliquot, type Range } from './uvvisModel';

type Tab = 'size' | 'evolution';

function EstimateRow({
  title,
  formula,
  estimate,
  validity,
  note,
}: {
  title: string;
  formula?: string;
  estimate: SizeEstimate | null;
  validity: string;
  note?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-white/[0.06] pb-3 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm text-ink">
          <BidiText>{title}</BidiText>
        </h3>
        <span className="flex items-center gap-2">
          {estimate === null ? (
            <span className="text-sm text-ink-muted">جارٍ الحساب…</span>
          ) : estimate.d === null ? (
            <span className="text-sm text-ink-muted">تعذّر التقدير</span>
          ) : (
            <span dir="ltr" className="ltr-isolate text-xl text-ink">
              <span className="nf-num me-1.5 text-base text-ink-muted">d ≈</span>
              <NumUnit value={formatNumber(estimate.d, 1)} unit="nm" />
            </span>
          )}
          <ApproxBadge compact />
        </span>
      </div>
      {estimate ? <CompatibleText estimate={estimate} /> : null}
      {formula ? <Formula tex={formula} className="text-sm text-ink-muted" /> : null}
      <p className="text-xs text-ink-muted">
        <BidiText>{validity}</BidiText>
      </p>
      {estimate && estimate.outside ? (
        <p className="text-xs text-warn">
          {estimate.d === null
            ? 'القيمة المقيسة خارج ما تغطّيه هذه الطريقة.'
            : 'القيمة خارج مدى صلاحية هذه الطريقة، فلا يُعتمد عليها.'}
        </p>
      ) : null}
      {note ? <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">{note}</p> : null}
    </div>
  );
}

/** nm bounds: one decimal for a narrow interval, whole numbers otherwise. */
function span([lo, hi]: [number, number]): string {
  const dec = hi - lo < 10 ? 1 : 0;
  return `${formatNumber(lo, dec)} إلى ${formatNumber(hi, dec)} nm`;
}

/** What the Mie table says beyond the single value: the compatible diameters on each branch. */
function CompatibleText({ estimate }: { estimate: SizeEstimate }) {
  const tol = `${formatNumber(UVVIS.sizeTable.tolerance.value, 0)} nm`;
  if (!estimate.compatible) return null;
  const text = estimate.nearMinimum
    ? `القراءة عند أقصر طول موجي تبلغه قمة هذه الجسيمات، وهناك لا تكاد القمة تتحرّك مع الحجم: كل الأقطار من ${span(estimate.compatible)} تعطي قمة على بُعد ${tol} من القراءة، فموضع القمة لا يحدّد الحجم بدقة هنا.`
    : `الأقطار المتوافقة مع القراءة (قمتها على بُعد ${tol}): من ${span(estimate.compatible)}.` +
      (estimate.alternative
        ? ` وتعطي جسيمات صغيرة جداً، من ${span(estimate.alternative)}، القمة نفسها أيضاً لأن التخميد السطحي يزيح قمتها نحو الأحمر.`
        : '');
  return (
    <p className="max-w-[65ch] text-sm text-ink">
      <BidiText>{text}</BidiText>
    </p>
  );
}

const MIE_NOTE =
  'يتبع الجدول قمة ثنائي القطب (dipole)، لا قمة رباعي القطب التي تظهر عند أطوال أقصر للجسيمات الكبيرة. توزيع الأحجام لا يدخل فيه، فيزيح القراءة قليلاً.';

const AGGREGATED_NOTE =
  'لا يُقدَّر الحجم من هذا الطيف: العيّنة متكتّلة، وجدول Mie ومعادلات Haiss تفترض كرات منفردة معلّقة في الماء. التكتّلات تكسر هذا الافتراض وتضيف حزمة عريضة لا علاقة لها بحجم الجسيم الواحد. خذ عيّنة قبل إضافة الملح، أو افحص التكتّلات بالمجهر الإلكتروني.';

function SizeTab({ metal, focused, table, range }: { metal: MetalId; focused: MeasuredAliquot | null; table: PeakTable | null; range: Range }) {
  const a = focused?.analysis;
  if (!focused || !a) return <p className="text-sm text-ink-muted">اختر عيّنة.</p>;
  if (focused.status === 'aggregating' || focused.status === 'precipitated') {
    return (
      <p className="max-w-[65ch] text-sm leading-relaxed text-ink">
        <BidiText>{AGGREGATED_NOTE}</BidiText>
      </p>
    );
  }
  if (a.kind !== 'peak') return <p className="text-sm text-ink-muted">لا توجد قمة بلازمونية، فلا يُقدَّر الحجم من الطيف.</p>;
  const mie = table ? diameterFromPeak(table, a.lambdaMax, UVVIS.sizeTable.tolerance.value) : null;
  const a450 = absorbanceAt(focused.shown, range, HAISS.ratio.referenceWl.value);
  const ratio = a.aMax / a450;
  return (
    <div className="flex flex-col gap-3">
      <EstimateRow
        title="من موضع القمة: عكس جدول Mie"
        estimate={mie}
        validity={
          table
            ? `كرات أحادية الحجم من ${formatNumber(table.diameters[0] ?? 0, 0)} إلى ${formatNumber(table.diameters.at(-1) ?? 0, 0)} nm، بالبصريات نفسها التي تستعملها العيّنة (${metal === 'Ag' ? 'n المحلي وثابت التخميد A والتوسيع' : 'الماء وثابت التخميد A'}).`
            : 'كرات أحادية الحجم.'
        }
        note={<BidiText>{MIE_NOTE}</BidiText>}
      />
      {metal === 'Au' ? (
        <>
          <EstimateRow
            title={`Haiss 2007، من نسبة الامتصاص: A_spr/A₄₅₀ = ${formatNumber(ratio, 2)}`}
            formula={String.raw`d = \exp\!\left(${formatNumber(HAISS.ratio.b1.value, 2, 2)}\,\dfrac{A_\mathrm{spr}}{A_{${formatNumber(HAISS.ratio.referenceWl.value, 0)}}} - ${formatNumber(HAISS.ratio.b2.value, 2, 2)}\right)`}
            estimate={haissFromRatio(a.aMax, a450)}
            validity={`صالحة نحو ${formatNumber(HAISS.ratio.validity.min, 0)}–${formatNumber(HAISS.ratio.validity.max, 0)} nm. المصدر: Haiss et al. 2007 (يجب التحقق من الورقة الأصلية).`}
          />
          <EstimateRow
            title={`Haiss 2007، من موضع القمة: λ_spr = ${formatNumber(a.lambdaMax, 0)} nm`}
            formula={String.raw`d = \dfrac{\ln\!\left[(\lambda_\mathrm{spr} - ${formatNumber(HAISS.peak.lambda0.value, 0)})/${formatNumber(HAISS.peak.l1.value, 2)}\right]}{${formatNumber(HAISS.peak.l2.value, 4)}}`}
            estimate={haissFromPeak(a.lambdaMax)}
            validity={`للجسيمات الأكبر من ${formatNumber(HAISS.peak.validity.min, 0)} nm (حتى ${formatNumber(HAISS.peak.validity.max, 0)} nm). المصدر: Haiss et al. 2007 (يجب التحقق من الورقة الأصلية).`}
          />
        </>
      ) : null}
    </div>
  );
}

/** Centre of the PtCl₆²⁻ band, nm (src/data/synthesis.ts). */
const PT_BAND = formatNumber(PRECURSOR_BANDS.Pt?.center.value ?? Number.NaN, 0);

function PtProgress({ progress, runId, aliquotId }: { progress: ChartSeries | null; runId: string | null; aliquotId: string | null }) {
  const temHref = runId && aliquotId ? `/tem?${new URLSearchParams({ run: runId, aliquot: aliquotId }).toString()}` : '/tem';
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 md:flex-row">
      <div className="flex max-w-[65ch] flex-col gap-2 text-sm leading-relaxed md:w-[44%]">
        <p className="text-ink">
          <BidiText>
            لا تظهر للبلاتين قمة بلازمونية واضحة في المدى المرئي: الامتصاص يرتفع بانتظام نحو الأشعة فوق البنفسجية،
            فلا يوجد λmax ولا FWHM يُبنى عليهما تقدير للحجم.
          </BidiText>
        </p>
        <p className="text-ink-muted">
          <BidiText>
            {`ما يقيسه الطيف هنا هو تقدّم التفاعل: حزمة PtCl₆²⁻ عند ${PT_BAND} nm تنخفض مع استهلاك الأيونات. لمعرفة الحجم افحص العيّنة بالمجهر الإلكتروني.`}
          </BidiText>
        </p>
        <Link
          to={temHref}
          className="inline-flex min-h-9 items-center justify-center gap-2 self-start rounded-control border border-line bg-glass px-3 text-sm text-ink hover:border-accent/50 hover:bg-glass-strong"
        >
          افحص بـ <Ltr>TEM</Ltr>
        </Link>
      </div>
      {progress ? (
        <ScientificChart
          compact
          className="min-h-[160px] flex-1"
          series={[progress]}
          xDomain={[0, Math.max(1, ...Array.from(progress.x))]}
          xLabel="الزمن (min)"
          yLabel={`A عند ${PT_BAND} nm`}
          xSymbol="t"
          ySymbol={`A(${PT_BAND})`}
          xUnit="min"
          yDecimals={3}
          ariaLabel={`امتصاص حزمة PtCl₆²⁻ عند ${PT_BAND} nm مع الزمن`}
          zoomable={false}
        />
      ) : null}
    </div>
  );
}

interface DetailsPanelProps {
  metal: MetalId;
  focused: MeasuredAliquot | null;
  all: MeasuredAliquot[];
  /** Pt: A(262 nm) of the t = 0 reference and every aliquot. */
  ptProgress: { t: number; a: number }[];
  table: PeakTable | null;
  range: Range;
  runId: string | null;
  className?: string;
}

const minutes = (t: number) => toDisplay(t, 'min');

/** Under the spectra: the size estimate and the time evolution of λmax and FWHM. */
export function DetailsPanel({ metal, focused, all, ptProgress, table, range, runId, className }: DetailsPanelProps) {
  const baseId = useId();
  const [tab, setTab] = useState<Tab>('size');
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const tabs: { id: Tab; label: string }[] =
    metal === 'Pt'
      ? [{ id: 'size', label: 'تقدّم التفاعل والحجم' }]
      : [
          { id: 'size', label: 'تقدير الحجم' },
          { id: 'evolution', label: 'التطور الزمني' },
        ];
  const current: Tab = tabs.some((t) => t.id === tab) ? tab : 'size';
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const i = tabs.findIndex((t) => t.id === current);
    let next: number;
    if (event.key === 'ArrowLeft') next = (i + 1) % tabs.length;
    else if (event.key === 'ArrowRight') next = (i - 1 + tabs.length) % tabs.length;
    else return;
    event.preventDefault();
    const id = (tabs[next] as (typeof tabs)[number]).id;
    setTab(id);
    tabRefs.current[id]?.focus();
  };

  const peaks = all.flatMap((a) => (a.analysis.kind === 'peak' ? [{ t: minutes(a.t), ...a.analysis }] : []));
  const tMax = Math.max(1, ...all.map((a) => minutes(a.t)));
  const lambdaSeries: ChartSeries = {
    id: 'lmax',
    label: 'λmax',
    color: 'rgb(var(--nf-accent))',
    x: peaks.map((p) => p.t),
    y: peaks.map((p) => p.lambdaMax),
    markers: true,
  };
  const fwhmSeries: ChartSeries = {
    id: 'fwhm',
    label: 'FWHM',
    color: 'rgb(var(--nf-accent))',
    x: peaks.map((p) => p.t),
    y: peaks.map((p) => p.width.fwhm),
    markers: true,
  };
  const anyHwhm = peaks.some((p) => p.width.method === 'red-hwhm');
  const progress: ChartSeries | null =
    ptProgress.length > 0
      ? {
          id: 'a262',
          label: 'A₂₆₂',
          color: 'rgb(var(--nf-accent))',
          x: ptProgress.map((p) => minutes(p.t)),
          y: ptProgress.map((p) => p.a),
          markers: true,
        }
      : null;

  return (
    <section
      aria-label="تقدير الحجم والتطور الزمني"
      className={cx('flex min-h-0 flex-col rounded-panel border border-line bg-glass shadow-panel', className)}
    >
      <div role="tablist" aria-label="تحليل الطيف" className="flex shrink-0 gap-1 border-b border-line px-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-${t.id}`}
            aria-selected={current === t.id}
            aria-controls={`${baseId}-panel`}
            tabIndex={current === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={onTabKey}
            className={cx(
              '-mb-px min-h-11 border-b-2 px-3 text-sm transition-colors md:text-base',
              current === t.id ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${current}`}
        className={cx('min-h-0 flex-1 px-3 py-3 sm:px-4', current === 'size' && metal !== 'Pt' ? 'nf-scroll' : 'flex flex-col')}
      >
        {metal === 'Pt' ? (
          <PtProgress progress={progress} runId={runId} aliquotId={focused?.id ?? null} />
        ) : current === 'size' ? (
          <SizeTab metal={metal} focused={focused} table={table} range={range} />
        ) : peaks.length === 0 ? (
          <p className="text-sm text-ink-muted">لا توجد قمم لعرض تطوّرها.</p>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              <ScientificChart
                compact
                className="min-h-[150px]"
                series={[lambdaSeries]}
                xDomain={[0, tMax]}
                xLabel="الزمن (min)"
                yLabel="λmax (nm)"
                xSymbol="t"
                ySymbol="λmax"
                xUnit="min"
                yUnit="nm"
                yDecimals={1}
                ariaLabel="موضع القمة مع الزمن"
                zoomable={false}
              />
              <ScientificChart
                compact
                className="min-h-[150px]"
                series={[fwhmSeries]}
                xDomain={[0, tMax]}
                xLabel="الزمن (min)"
                yLabel="FWHM (nm)"
                xSymbol="t"
                ySymbol="FWHM"
                xUnit="min"
                yUnit="nm"
                yDecimals={1}
                ariaLabel="عرض القمة عند نصف الارتفاع مع الزمن"
                zoomable={false}
              />
            </div>
            <p className={cx('max-w-[65ch] text-xs leading-relaxed', firstAggregated(all) ? 'text-warn' : 'text-ink-muted')}>
              <BidiText>{evolutionCaptionAr(metal, all) + (anyHwhm ? ' بعض القيم مقدَّرة بـ 2×HWHM.' : '')}</BidiText>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
