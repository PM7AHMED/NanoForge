import { useId, useMemo, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { ScientificChart, type ChartSeries } from '../../components/chart';
import { ApproxBadge, Badge, BidiText, Button, Formula, Ltr, NumUnit, WarningBanner } from '../../components/ui';
import { METAL_IDS, METALS, type MetalId } from '../../data/metals';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { TEM } from '../../data/tem';
import {
  atomsAcross,
  atomsPerParticle,
  closestD111,
  D111_NM,
  fringeSpacing,
  histogram,
  lognormalCurve,
  lognormalFit,
  sizeStats,
  specificSurfaceArea,
  surfaceAtomFraction,
  type SizeEstimate,
} from '../../engine/analysis';
import { isolateLatin } from '../../lib/bidi';
import { cx } from '../../lib/cx';
import { formatNumber, formatSci } from '../../lib/units';
import { AG_AU_NOTE, type Ruler } from './temModel';

export type ResultsTab = 'hist' | 'nano' | 'uv' | 'd111';
export type DataKind = 'auto' | 'manual';

/** The sample gives fewer analysable particles than TEM.minAnalysable at every magnification. */
export interface Shortage {
  /** Analysable particles in the best field. */
  n: number;
  /** That field, e.g. "2 µm". */
  field: string;
  /** Why: large particles, or most of them in clusters. */
  cause: 'size' | 'clusters';
  /** Median diameter of the sample, nm. */
  dMedian: number;
}

function shortageText(s: Shortage): string {
  const count = `الجسيمات المنفردة القابلة للتحليل في الحقل ${s.field}: ${formatNumber(s.n, 0)} فقط، والمطلوب نحو ${formatNumber(TEM.minAnalysable.value, 0)}. `;
  const why =
    s.cause === 'clusters'
      ? 'معظم الجسيمات في تكتّلات، والتحليل التلقائي يقيس الجسيمات المنفردة فقط. '
      : `الجسيمات كبيرة (الوسيط ≈ ${formatNumber(s.dMedian, 0)} nm)، فلا يتّسع الحقل إلا لعدد قليل منها. `;
  return `${count}${why}الإحصاء أدناه تقريبي؛ في المختبر تُصوَّر مواضع عدّة من الشبكة وتُجمع قياساتها.`;
}

/** The UV-Vis size estimate of the same aliquot (Mie table inversion of λmax). */
export type UvCompare =
  | { kind: 'pending' }
  | { kind: 'none'; reason: string }
  | { kind: 'ok'; estimate: SizeEstimate; lambdaMax: number };

function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-xl leading-tight text-ink">{children}</dd>
    </div>
  );
}

function Row({ label, value, formula, approx }: { label: ReactNode; value: ReactNode; formula: string; approx?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b border-white/[0.06] pb-2.5 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sm text-ink">{label}</span>
        <span className="flex items-center gap-2 text-xl text-ink">
          {value}
          {approx ? <ApproxBadge compact /> : null}
        </span>
      </div>
      <Formula tex={formula} className="text-sm text-ink-muted" />
    </div>
  );
}

/** Histogram of measured diameters with the fitted lognormal curve (also used by the run report). */
export function HistogramTab({ ds, svgRef }: { ds: number[]; svgRef?: Ref<SVGSVGElement> }) {
  const data = useMemo(() => {
    if (ds.length < 2) return null;
    const h = histogram(ds);
    const fit = lognormalFit(ds);
    const from = h.edges[0] as number;
    const to = h.edges.at(-1) as number;
    const curve = lognormalCurve(fit, ds.length, h.width, Math.max(from, 1e-3), to);
    const yMax = Math.max(...h.counts, ...curve.y) * 1.15;
    return { h, fit, from, to, curve, yMax };
  }, [ds]);
  if (!data) return <p className="text-sm text-ink-muted">قِس جسيمين على الأقل لرسم التوزيع.</p>;
  const { h, fit, from, to, curve, yMax } = data;
  const series: ChartSeries[] = [{ id: 'fit', label: 'توزيع لوغاريتمي طبيعي', color: 'rgb(var(--nf-accent))', x: curve.x, y: curve.y }];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <ScientificChart
        compact
        className="min-h-[150px] flex-1"
        series={series}
        xDomain={[from, to]}
        yDomain={[0, yMax]}
        xLabel="القطر (nm)"
        yLabel="عدد الجسيمات"
        xSymbol="d"
        ySymbol="N"
        xUnit="nm"
        yDecimals={0}
        ariaLabel={`المدرّج التكراري لأقطار ${ds.length} جسيماً مع توزيع لوغاريتمي طبيعي مطابق`}
        zoomable={false}
        svgRef={svgRef}
        overlay={(s) => (
          <g>
            {h.counts.map((c, i) => {
              const x0 = s.x(h.edges[i] as number);
              const x1 = s.x(h.edges[i + 1] as number);
              return (
                <rect
                  key={i}
                  x={x0 + 0.5}
                  width={Math.max(0, x1 - x0 - 1)}
                  y={s.y(c)}
                  height={Math.max(0, s.y(0) - s.y(c))}
                  className="fill-accent/30 stroke-accent/70"
                  strokeWidth={1}
                />
              );
            })}
          </g>
        )}
      />
      <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
        <BidiText>
          {`عرض الفئة بقاعدة Freedman–Diaconis: h = 2·IQR·n^(−1/3) = ${formatNumber(h.width, 1)} nm. ` +
            `المنحنى توزيع لوغاريتمي طبيعي مطابق للقياسات، وسيطه الهندسي ${formatNumber(fit.median, 1)} nm، σg = ${formatNumber(fit.sigmaG, 2)}.`}
        </BidiText>
      </p>
    </div>
  );
}

function NanoTab({ metal, d }: { metal: MetalId; d: number }) {
  const m = METALS[metal];
  return (
    <div className="flex flex-col gap-2.5">
      <p className="max-w-[65ch] text-sm text-ink-muted">
        محسوبة عند الوسيط المقيس، لكرة من <BidiText>{m.nameAr}</BidiText> ذات بنية fcc.
      </p>
      <Row
        label="عدد الذرات في الجسيم"
        value={<NumUnit value={formatSci(atomsPerParticle(m, d), 2)} />}
        formula={String.raw`N = \dfrac{\rho\,(\pi/6)\,d^3\,N_A}{M}`}
      />
      <Row
        label="عدد الذرات عبر القطر"
        value={<NumUnit value={formatNumber(atomsAcross(metal, d), 0)} />}
        formula={String.raw`d / d_\mathrm{nn},\quad d_\mathrm{nn} = a/\sqrt{2}`}
      />
      <Row
        label="نسبة الذرات على السطح"
        value={<NumUnit value={formatNumber(surfaceAtomFraction(metal, d) * 100, 1)} unit="%" />}
        formula={String.raw`1 - \left(\dfrac{d - 2d_\mathrm{nn}}{d}\right)^{3}`}
        approx
      />
      <Row
        label={
          <>
            المساحة السطحية النوعية (<Ltr>SSA</Ltr>)
          </>
        }
        value={<NumUnit value={formatNumber(specificSurfaceArea(metal, d), 1)} unit="m²/g" />}
        formula={String.raw`\mathrm{SSA} = \dfrac{6000}{\rho\,[\mathrm{g/cm^3}]\; d\,[\mathrm{nm}]}`}
      />
      <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
        كلما صغر الجسيم زادت نسبة ذرّاته الواقعة على السطح وزادت مساحته لكل غرام: هذا ما يجعل خواص الجسيمات النانوية تختلف عن خواص المادة الكتلية.
      </p>
    </div>
  );
}

function UvTab({ metal, temMedian, uv }: { metal: MetalId; temMedian: number | null; uv: UvCompare }) {
  if (metal === 'Pt') {
    return (
      <p className="max-w-[65ch] text-sm leading-relaxed text-ink">
        <BidiText>لا يعطي طيف UV-Vis للبلاتين قمة بلازمونية، فلا يوجد تقدير للحجم منه. المجهر الإلكتروني هو مصدر الحجم الوحيد هنا.</BidiText>
      </p>
    );
  }
  const d = uv.kind === 'ok' ? uv.estimate.d : null;
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
        <Tile label="TEM: الوسيط المقيس">
          {temMedian !== null ? <NumUnit value={formatNumber(temMedian, 1)} unit="nm" /> : <span className="text-base text-ink-muted">لم يُقَس بعد</span>}
        </Tile>
        <Tile
          label={
            <>
              <Ltr>UV-Vis</Ltr>: من موضع القمة (جدول <Ltr>Mie</Ltr>)
            </>
          }
        >
          {uv.kind === 'pending' ? (
            <span className="text-base text-ink-muted">جارٍ الحساب…</span>
          ) : d !== null ? (
            <span className="inline-flex items-center gap-2">
              <NumUnit value={formatNumber(d, 1)} unit="nm" />
              <ApproxBadge compact />
            </span>
          ) : (
            <span className="text-base text-ink-muted">لا تقدير</span>
          )}
        </Tile>
      </dl>
      {uv.kind === 'none' ? (
        <p className="max-w-[65ch] text-sm text-ink-muted">
          <BidiText>{uv.reason}</BidiText>
        </p>
      ) : null}
      {uv.kind === 'ok' && uv.estimate.compatible ? (
        <p className="max-w-[65ch] text-sm text-ink-muted">
          <BidiText>
            {`λmax = ${formatNumber(uv.lambdaMax, 0)} nm، والأقطار المتوافقة معها من ${formatNumber(uv.estimate.compatible[0], 0)} إلى ${formatNumber(uv.estimate.compatible[1], 0)} nm.`}
          </BidiText>
        </p>
      ) : null}
      {d !== null && temMedian !== null ? (
        <p className="max-w-[65ch] text-sm text-ink">
          <BidiText>{`الفرق ${formatNumber(Math.abs(d - temMedian), 1)} nm (${formatNumber((Math.abs(d - temMedian) / temMedian) * 100, 0)}%).`}</BidiText>
        </p>
      ) : null}
      <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
        <BidiText>
          يقيس المجهر أقطار جسيمات معدودة واحداً واحداً، أما الطيف فيقرأ قمة واحدة لملايين الجسيمات معاً، وتقديره يفترض كرات متماثلة الحجم في
          الماء. لذلك يتقارب الرقمان لكنهما لا يتطابقان.
        </BidiText>
      </p>
    </div>
  );
}

function D111Tab({ metal, hrtemOn, ruler, onEnableHrtem }: { metal: MetalId; hrtemOn: boolean; ruler: Ruler | null; onEnableHrtem: () => void }) {
  const n = TEM.fringesToMeasure.value;
  if (!hrtemOn) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="max-w-[65ch] text-sm leading-relaxed text-ink">
          <BidiText>{`عند أعلى تكبير وفي وضع HRTEM تظهر أهداب الشبيكة داخل الجسيمات. ضع المسطرة عموديةً على الأهداب عبر ${formatNumber(n, 0)} أهداب، ثم اقسم الطول على ${formatNumber(n, 0)}.`}</BidiText>
        </p>
        <Button size="sm" onClick={onEnableHrtem}>
          انتقل إلى <Ltr>HRTEM</Ltr>
        </Button>
      </div>
    );
  }
  const spacing = ruler ? fringeSpacing(ruler.length, n) : null;
  const closest = spacing !== null ? closestD111(spacing) : null;
  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-[65ch] text-sm leading-relaxed text-ink-muted">
        <BidiText>{`اسحب المسطرة عموديةً على الأهداب عبر ${formatNumber(n, 0)} أهداب (من هدب إلى الهدب العاشر بعده).`}</BidiText>
      </p>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-ink-muted">التباعد المقيس</span>
        {ruler && spacing !== null ? (
          <span dir="ltr" className="ltr-isolate nf-num text-xl text-ink">
            <span className="text-base text-ink-muted">
              {formatNumber(ruler.length, 2)} nm ÷ {formatNumber(n, 0)} ={' '}
            </span>
            <NumUnit value={formatNumber(spacing, 3)} unit="nm" />
          </span>
        ) : (
          <span className="text-base text-ink-muted">لم تُرسم المسطرة بعد</span>
        )}
      </div>
      <table className="w-full max-w-md text-sm">
        <thead>
          <tr className="text-xs text-ink-muted">
            <th className="py-1 text-start font-normal">المعدن</th>
            <th className="py-1 text-start font-normal">
              <Ltr>d₁₁₁</Ltr>
            </th>
            <th className="py-1 text-start font-normal">الفرق عن القياس</th>
          </tr>
        </thead>
        <tbody>
          {METAL_IDS.map((m) => (
            <tr key={m} className={cx('border-t border-white/[0.06]', m === closest ? 'text-ink' : 'text-ink-muted')}>
              <td className="py-1.5">
                {METALS[m].nameAr}
                {m === metal ? <span className="ms-1 text-xs text-ink-muted">(العيّنة)</span> : null}
              </td>
              <td className="py-1.5">
                <NumUnit value={formatNumber(D111_NM[m], 3)} unit="nm" />
              </td>
              <td className="py-1.5">
                {spacing !== null ? <NumUnit value={formatNumber(Math.abs(spacing - D111_NM[m]), 3)} unit="nm" /> : <NumUnit value="—" />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="max-w-[65ch] text-xs text-ink-muted">
        <Formula tex={String.raw`d_{111} = a/\sqrt{3}`} /> · ثوابت الشبيكة من <Ltr>CRC Handbook</Ltr>.
      </p>
      <p className="max-w-[65ch] rounded-control bg-info/10 px-3 py-2 text-sm leading-relaxed text-ink">
        <BidiText>{AG_AU_NOTE}</BidiText>
      </p>
    </div>
  );
}

interface ResultsPanelProps {
  metal: MetalId;
  diameters: number[];
  /** One line on where the numbers come from. */
  sourceNote: string | null;
  /** Set when the sample cannot give enough particles for a size distribution. */
  shortage: Shortage | null;
  kind: DataKind;
  /** Which data sets exist (the switch shows when both do). */
  available: Record<DataKind, boolean>;
  onKind: (k: DataKind) => void;
  uv: UvCompare;
  hrtemOn: boolean;
  ruler: Ruler | null;
  onEnableHrtem: () => void;
  tab: ResultsTab;
  onTab: (t: ResultsTab) => void;
  histSvgRef: Ref<SVGSVGElement>;
  className?: string;
}

/** `short` is shown where the four full labels do not fit (phones, and the narrow start column at 768–1279 px). */
const TABS: { id: ResultsTab; label: string; short: string }[] = [
  { id: 'hist', label: 'التوزيع', short: 'التوزيع' },
  { id: 'nano', label: 'قراءات نانوية', short: 'قراءات' },
  { id: 'uv', label: 'مقارنة مع UV-Vis', short: 'UV-Vis' },
  { id: 'd111', label: 'تباعد المستويات', short: 'd₁₁₁' },
];

/** The measured sizes and what follows from them. */
export function ResultsPanel({
  metal,
  diameters,
  sourceNote,
  shortage,
  kind,
  available,
  onKind,
  uv,
  hrtemOn,
  ruler,
  onEnableHrtem,
  tab,
  onTab,
  histSvgRef,
  className,
}: ResultsPanelProps) {
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<ResultsTab, HTMLButtonElement | null>>>({});
  const st = useMemo(() => (diameters.length > 0 ? sizeStats(diameters) : null), [diameters]);
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next: number;
    if (event.key === 'ArrowLeft') next = (i + 1) % TABS.length;
    else if (event.key === 'ArrowRight') next = (i - 1 + TABS.length) % TABS.length;
    else return;
    event.preventDefault();
    const id = (TABS[next] as (typeof TABS)[number]).id;
    onTab(id);
    tabRefs.current[id]?.focus();
  };
  const empty = <p className="text-sm text-ink-muted">اضغط «تحليل تلقائي» أو قِس الجسيمات بالمسطرة.</p>;

  return (
    <section aria-labelledby="tem-results-h" className={cx('flex min-h-0 min-w-0 flex-col rounded-panel border border-line bg-glass shadow-panel', className)}>
      <div className="flex flex-col gap-3 px-3 pt-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="tem-results-h" className="text-base font-semibold">
            توزيع الأحجام
          </h2>
          <div className="flex items-center gap-2">
            {available.auto && available.manual ? (
              <div role="radiogroup" aria-label="مصدر القياسات" className="flex rounded-control bg-glass-strong p-0.5 text-xs">
                {(['auto', 'manual'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => onKind(k)}
                    className={cx('min-h-7 rounded-[6px] px-2', kind === k ? 'bg-accent/20 text-ink' : 'text-ink-muted')}
                  >
                    {k === 'auto' ? 'تلقائي' : 'يدوي'}
                  </button>
                ))}
              </div>
            ) : null}
            <Badge tone="approx">
              <span aria-hidden="true">≈</span>
              {MODEL_LABELS_AR.empirical}
            </Badge>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 md:grid-cols-2 min-[1600px]:grid-cols-4">
          <Tile label="عدد الجسيمات n">
            <NumUnit value={st ? formatNumber(st.n, 0) : '—'} />
          </Tile>
          <Tile label="المتوسط ± الانحراف المعياري">
            {st && st.n > 1 ? (
              <NumUnit value={`${formatNumber(st.mean, 1)} ± ${formatNumber(st.sd, 1)}`} unit="nm" />
            ) : (
              <NumUnit value="—" />
            )}
          </Tile>
          <Tile label="الوسيط">{st ? <NumUnit value={formatNumber(st.median, 1)} unit="nm" /> : <NumUnit value="—" />}</Tile>
          <Tile label={<>تعدّد التشتّت (<Ltr mono>CV = σ/d̄</Ltr>)</>}>
            {st && st.n > 1 ? <NumUnit value={formatNumber(st.pdi, 0)} unit="%" /> : <NumUnit value="—" />}
          </Tile>
        </dl>
        {shortage ? (
          <WarningBanner title="عدد الجسيمات غير كافٍ" className="px-3 py-2">
            {shortageText(shortage)}
          </WarningBanner>
        ) : null}
        {sourceNote ? (
          <p className="text-xs text-ink-muted">
            <BidiText>{sourceNote}</BidiText>
          </p>
        ) : null}
      </div>

      <div role="tablist" aria-label="نتائج المجهر" className="mt-2 flex shrink-0 gap-1 overflow-hidden border-b border-line px-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-${t.id}`}
            aria-selected={tab === t.id}
            aria-label={isolateLatin(t.label)}
            aria-controls={`${baseId}-panel`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => onTab(t.id)}
            onKeyDown={onTabKey}
            className={cx(
              '-mb-px min-h-11 whitespace-nowrap border-b-2 px-2 text-sm transition-colors sm:px-3',
              tab === t.id ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            <span className="sm:hidden md:inline xl:hidden">
              <BidiText>{t.short}</BidiText>
            </span>
            <span className="max-sm:hidden md:hidden xl:inline">
              <BidiText>{t.label}</BidiText>
            </span>
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${tab}`}
        className={cx('min-h-0 flex-1 px-3 py-3 sm:px-4', tab === 'hist' ? 'flex flex-col' : 'nf-scroll')}
      >
        {tab === 'hist' ? (
          st ? <HistogramTab ds={diameters} svgRef={histSvgRef} /> : empty
        ) : tab === 'nano' ? (
          st ? <NanoTab metal={metal} d={st.median} /> : empty
        ) : tab === 'uv' ? (
          <UvTab metal={metal} temMedian={st?.median ?? null} uv={uv} />
        ) : (
          <D111Tab metal={metal} hrtemOn={hrtemOn} ruler={ruler} onEnableHrtem={onEnableHrtem} />
        )}
      </div>
    </section>
  );
}
