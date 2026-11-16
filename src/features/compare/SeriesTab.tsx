import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { downloadBlob, exportSvgAsPng, RAMP_HUES, ScientificChart, timeRamp, type ChartSeries } from '../../components/chart';
import { BidiText, Button, ExportMenu, Ltr, NumUnit } from '../../components/ui';
import { COMPARE_TEXT_AR, SERIES_IDS_BY_EXPERIMENT, SERIES_LIMITS, SERIES_VARIABLES, type SeriesVariableId } from '../../data/compare';
import { EXPERIMENTS, type ExperimentId } from '../../data/experiments';
import { isolateLatin } from '../../lib/bidi';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { ExperimentSwitch } from '../designer/ParamsSidebar';
import { STATUS_AR, STATUS_TONE } from '../uvvis/texts';
import {
  defaultSetup,
  formatVariable,
  fromShown,
  normalized,
  OUTCOME_Y,
  outcomeOf,
  seriesCsv,
  seriesSpectraCsv,
  setupProblem,
  shownDecimals,
  shownUnit,
  summaryGrid,
  toShown,
  variableDomain,
  variableTitle,
  type OutcomeY,
  type SeriesSetup,
} from './compareModel';
import { MobileZones, ModelBadge, NumberField, OutOfRangeTag, Progress, Segmented, Swatch } from './parts';
import { useSeries } from './useCompare';

type Zone = 'setup' | 'charts' | 'table';
const ZONES: { id: Zone; label: string }[] = [
  { id: 'setup', label: 'الإعداد' },
  { id: 'charts', label: 'الرسوم' },
  { id: 'table', label: 'الجدول' },
];

const WARN = 'rgb(var(--nf-warn))';
const PUBLISHED = 'rgb(var(--nf-info))';

const sameSetup = (a: SeriesSetup, b: SeriesSetup) =>
  a.variableId === b.variableId && a.start === b.start && a.end === b.end && a.runs === b.runs && a.spacing === b.spacing;

function CausesBanner({ count, causes }: { count: number; causes: string[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div role="note" className="flex flex-col gap-2 rounded-control bg-warn/10 px-3 py-2 text-sm text-warn">
      <div className="flex items-center gap-2">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M10 2.8 18 16.5H2L10 2.8Z" strokeLinejoin="round" />
          <path d="M10 8v4M10 14.2v.1" strokeLinecap="round" />
        </svg>
        <p className="min-w-0 flex-1 font-medium">
          {count === 1 ? 'تجربة واحدة' : <><Ltr mono>{count}</Ltr> تجارب</>} {COMPARE_TEXT_AR.outOfRange}، فنتائجها تقريبية جداً.
        </p>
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
        <ul id={id} className="flex max-w-[65ch] list-disc flex-col gap-1 ps-10 leading-relaxed text-ink">
          {causes.map((c) => (
            <li key={c}>
              <BidiText>{c}</BidiText>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function SeriesTab({ bar }: { bar: (actions: ReactNode) => ReactNode }) {
  const [setup, setSetup] = useState<SeriesSetup>(() => defaultSetup('au-citrate-ratio'));
  const [norm, setNorm] = useState(true);
  const [y, setY] = useState<OutcomeY>('d');
  const [zone, setZone] = useState<Zone>('charts');
  const { result, progress, error, run, reference } = useSeries();
  const v = SERIES_VARIABLES[setup.variableId];
  const problem = setupProblem(setup);
  const busy = progress !== null;

  // The default series runs when the page opens (a second start supersedes the first).
  const initial = useRef(setup);
  useEffect(() => {
    void run(initial.current);
  }, [run]);

  const selectExperiment = (id: ExperimentId) => setSetup(defaultSetup(SERIES_IDS_BY_EXPERIMENT[id][0] as SeriesVariableId));
  const selectVariable = (id: SeriesVariableId) => setSetup({ ...defaultSetup(id), runs: setup.runs });
  const start = () => {
    if (problem || busy) return;
    void run(setup);
    setZone('charts');
  };

  // What is shown is the last finished series (possibly for other settings).
  const rv = result ? SERIES_VARIABLES[result.setup.variableId] : null;
  const metal = rv ? EXPERIMENTS[rv.experimentId].metal : EXPERIMENTS[v.experimentId].metal;
  const stale = result !== null && !sameSetup(result.setup, setup);
  const colors = useMemo(() => {
    const [h, c] = RAMP_HUES[metal];
    return timeRamp(result?.runs.length ?? 0, h, c);
  }, [metal, result?.runs.length]);

  const spectraSeries: ChartSeries[] = useMemo(() => {
    if (!result || !rv) return [];
    return result.runs.map((r, i) => ({
      id: `run-${i}`,
      label: formatVariable(rv, result.values[i] as number),
      color: colors[i] ?? '#ffffff',
      x: summaryGrid(r),
      y: norm ? normalized(r) : r.absorbance,
      tag:
        r.outOfRange.length > 0
          ? { text: COMPARE_TEXT_AR.outOfRange, tone: 'warn' as const }
          : r.status !== 'normal'
            ? { text: STATUS_AR[r.status], tone: STATUS_TONE[r.status] }
            : undefined,
    }));
  }, [result, rv, colors, norm]);

  const yInfo = OUTCOME_Y.find((o) => o.id === y)!;
  const xs = result && rv ? result.values.map((x) => toShown(rv, x)) : [];
  const ys = result ? result.runs.map((r) => outcomeOf(r, y)) : [];
  const ref = reference && result && reference.variableId === result.setup.variableId && y === 'd' ? reference : null;
  const outcomeSeries: ChartSeries[] = [];
  if (result && rv) {
    if (ref) {
      outcomeSeries.push({ id: 'model', label: 'النموذج', color: 'rgb(var(--nf-accent))', x: ref.curve.x, y: ref.curve.y, dashed: true });
    }
    outcomeSeries.push({
      id: 'runs',
      label: 'المحاكاة',
      color: ref ? 'rgb(var(--nf-ink))' : 'rgb(var(--nf-accent))',
      x: xs,
      y: ys,
      markers: true,
      line: !ref,
    });
    const flagged = result.runs.map((r) => r.outOfRange.length > 0);
    if (flagged.some(Boolean)) {
      outcomeSeries.push({
        id: 'flagged',
        label: COMPARE_TEXT_AR.outOfRange,
        color: WARN,
        x: xs.filter((_, i) => flagged[i]),
        y: ys.filter((_, i) => flagged[i]),
        markers: true,
        line: false,
      });
    }
    if (ref) {
      outcomeSeries.push({
        id: 'frens',
        label: COMPARE_TEXT_AR.published,
        color: PUBLISHED,
        x: ref.points.map((p) => p.ratio),
        y: ref.points.map((p) => p.diameter),
        markers: true,
        line: false,
        marker: 'diamond',
      });
    }
  }
  const noOutcome = result !== null && ys.every((n) => !Number.isFinite(n));
  const xDomain = result && rv ? variableDomain(xs[0] as number, xs.at(-1) as number, result.setup.spacing) : ([0, 1] as [number, number]);

  const causes = result ? [...new Set(result.runs.flatMap((r) => r.outOfRange.map((n) => n.messageAr)))] : [];
  const flaggedCount = result ? result.runs.filter((r) => r.outOfRange.length > 0).length : 0;

  const specSvg = useRef<SVGSVGElement>(null);
  const outSvg = useRef<SVGSVGElement>(null);
  const base = result ? `nanoforge-series-${result.setup.variableId}` : 'nanoforge-series';
  const csv = (text: string, name: string) => downloadBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), name);
  const png = async (svg: SVGSVGElement | null, name: string) => {
    if (!svg) throw new Error('no chart');
    await exportSvgAsPng(svg, name);
  };

  const actions = (
    <>
      <ExportMenu
        items={[
          { id: 'csv', label: <>جدول السلسلة كملف <Ltr mono>CSV</Ltr></>, run: () => {
              if (result && rv) csv(seriesCsv(rv, result.values, result.runs), `${base}.csv`);
            }, disabled: !result },
          {
            id: 'csv-spec',
            label: <>الأطياف كملف <Ltr mono>CSV</Ltr></>,
            run: () => {
              if (result && rv) csv(seriesSpectraCsv(rv, result.values, result.runs, norm), `${base}-spectra.csv`);
            },
            disabled: !result,
          },
          { id: 'png-spec', label: <>رسم الأطياف كصورة <Ltr mono>PNG</Ltr></>, run: () => png(specSvg.current, `${base}-spectra.png`), disabled: !result },
          { id: 'png-out', label: <>رسم النتيجة كصورة <Ltr mono>PNG</Ltr></>, run: () => png(outSvg.current, `${base}-${y}.png`), disabled: !result || noOutcome },
        ]}
      />
      <Button size="sm" variant="primary" onClick={start} disabled={problem !== null || busy}>
        {busy ? 'جارٍ التشغيل…' : 'شغّل السلسلة'}
      </Button>
    </>
  );

  const unit = shownUnit(v);
  const dec = shownDecimals(v);
  return (
    <>
      {bar(actions)}
      <div data-metal={metal} className="flex min-h-0 flex-1 gap-4">
        {/* Sidebar: the series */}
        <aside
          aria-label="إعداد السلسلة"
          data-metal={EXPERIMENTS[v.experimentId].metal}
          className={cx(
            'nf-scroll flex min-h-0 w-full flex-col gap-4 rounded-panel border border-line bg-glass p-4 shadow-panel md:max-h-full md:w-[300px] md:shrink-0 md:self-start xl:w-[340px]',
            zone === 'setup' ? 'flex' : 'max-md:hidden',
          )}
        >
          <h2 className="text-base font-semibold">سلسلة تجارب بمتغيّر واحد</h2>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-ink-muted">التجربة</span>
            <ExperimentSwitch current={v.experimentId} onSelect={selectExperiment} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-ink-muted">المتغيّر</span>
            <Segmented
              label="المتغيّر"
              value={setup.variableId}
              onChange={selectVariable}
              options={SERIES_IDS_BY_EXPERIMENT[v.experimentId].map((id) => ({ value: id, label: <BidiText>{SERIES_VARIABLES[id].labelAr}</BidiText> }))}
            />
          </div>
          <div className="flex gap-3">
            <NumberField
              label="من"
              value={toShown(v, setup.start)}
              decimals={dec}
              unit={unit}
              invalid={problem !== null}
              onChange={(n) => setSetup({ ...setup, start: fromShown(v, n) })}
            />
            <NumberField
              label="إلى"
              value={toShown(v, setup.end)}
              decimals={dec}
              unit={unit}
              invalid={problem !== null}
              onChange={(n) => setSetup({ ...setup, end: fromShown(v, n) })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-ink-muted">عدد التجارب</span>
            <Segmented
              label="عدد التجارب"
              value={setup.runs}
              onChange={(runs) => setSetup({ ...setup, runs })}
              options={Array.from({ length: SERIES_LIMITS.runs.max - SERIES_LIMITS.runs.min + 1 }, (_, i) => {
                const n = SERIES_LIMITS.runs.min + i;
                return { value: n, label: <Ltr mono>{n}</Ltr> };
              })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-ink-muted">التباعد بين القيم</span>
            <Segmented
              label="التباعد بين القيم"
              value={setup.spacing}
              onChange={(spacing) => setSetup({ ...setup, spacing })}
              options={[
                { value: 'linear', label: 'خطي' },
                { value: 'log', label: 'لوغاريتمي' },
              ]}
            />
          </div>
          {problem ? (
            <p role="alert" className="text-sm text-danger">
              <BidiText>{problem}</BidiText>
            </p>
          ) : null}
          <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
            بقية المتغيرات عند القيم الافتراضية للتجربة. تُغيَّر النسبة بتركيز المحلول، فيبقى الحجم الكلي ثابتاً. تُقرأ النتائج في نهاية
            الجلسة (<Ltr mono>30 min</Ltr>).
          </p>
          {progress ? <Progress done={progress.done} total={progress.total} label="تشغيل التجارب" /> : null}
          {error ? <p className="text-sm text-danger">تعذّر تشغيل السلسلة. حاول مرة أخرى.</p> : null}
          <Button variant="primary" className="md:hidden" onClick={start} disabled={problem !== null || busy}>
            شغّل السلسلة
          </Button>
        </aside>

        {/* Main: the outcome first, then the table */}
        <div className={cx('min-h-0 min-w-0 flex-1 flex-col gap-3', zone === 'setup' ? 'hidden md:flex' : 'flex')}>
          <section
            aria-label="نتائج السلسلة"
            className={cx(
              'flex min-h-0 flex-col gap-3 rounded-panel border border-line bg-glass p-4 shadow-panel md:flex-1',
              zone === 'charts' ? 'max-md:nf-scroll max-md:flex-1' : 'max-md:hidden',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                {rv ? <BidiText>{`النتائج مقابل ${rv.labelAr}`}</BidiText> : 'النتائج'}
                {result ? (
                  <span className="ms-2 text-xs font-normal text-ink-muted">
                    <Ltr mono>{result.runs.length}</Ltr> تجارب في <NumUnit value={formatNumber(result.elapsedMs / 1000, 2)} unit="s" />
                  </span>
                ) : null}
              </h2>
              <div className="flex items-center gap-2">
                {busy && result ? <span className="text-xs text-ink-muted">جارٍ التشغيل…</span> : null}
                <ModelBadge />
              </div>
            </div>
            {stale && !busy ? <p className="text-xs text-ink-muted">غيّرت الإعداد: اضغط «شغّل السلسلة» لتحديث النتائج.</p> : null}
            {flaggedCount > 0 ? <CausesBanner count={flaggedCount} causes={causes} /> : null}
            {!result ? (
              <div className="grid flex-1 place-items-center">
                {progress ? (
                  <div className="w-64">
                    <Progress done={progress.done} total={progress.total} label="تشغيل التجارب" />
                  </div>
                ) : (
                  <p className="text-sm text-ink-muted">{error ? 'تعذّر تشغيل السلسلة.' : 'اضغط «شغّل السلسلة».'}</p>
                )}
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="flex min-h-[260px] min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">الأطياف النهائية</h3>
                    <label className="flex items-center gap-2 text-sm text-ink-muted">
                      <input type="checkbox" checked={norm} onChange={(e) => setNorm(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--nf-accent))]" />
                      تطبيع عند القمة
                    </label>
                  </div>
                  <ScientificChart
                    className="min-h-[220px] flex-1"
                    series={spectraSeries}
                    xDomain={[result.runs[0]!.rangeMin, result.runs[0]!.rangeMax]}
                    xLabel="الطول الموجي (nm)"
                    yLabel={norm ? 'الامتصاص المطبَّع' : 'الامتصاص A'}
                    xSymbol="λ"
                    ySymbol="A"
                    xUnit="nm"
                    xDecimals={0}
                    yDecimals={3}
                    legendTitle={rv?.labelAr}
                    showLegend
                    ariaLabel={`الأطياف النهائية لـ ${result.runs.length} تجارب`}
                    svgRef={specSvg}
                  />
                </div>
                <div className="flex min-h-[260px] min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">النتيجة مقابل المتغيّر</h3>
                    <Segmented
                      label="المحور الرأسي"
                      value={y}
                      onChange={setY}
                      options={OUTCOME_Y.map((o) => ({ value: o.id, label: <Ltr mono>{o.symbol}</Ltr>, title: o.axis }))}
                    />
                  </div>
                  {noOutcome ? (
                    <p className="grid flex-1 place-items-center text-center text-sm text-ink-muted">
                      {y === 't95' ? 'لم يكتمل الاختزال في أيٍّ من التجارب خلال الجلسة.' : `${COMPARE_TEXT_AR.noPeak} بلازمونية في أطياف هذه السلسلة.`}
                    </p>
                  ) : (
                    <ScientificChart
                      className="min-h-[220px] flex-1"
                      series={outcomeSeries}
                      xDomain={xDomain}
                      xScale={result.setup.spacing === 'log' ? 'log' : 'linear'}
                      xLabel={rv ? variableTitle(rv) : ''}
                      yLabel={yInfo.axis}
                      xSymbol={rv?.symbol ?? 'x'}
                      ySymbol={yInfo.symbol}
                      xUnit={rv ? shownUnit(rv) : ''}
                      yUnit={yInfo.unit}
                      xDecimals={2}
                      yDecimals={1}
                      showLegend={outcomeSeries.length > 1}
                      ariaLabel={`${yInfo.axis} مقابل ${rv?.labelAr ?? ''}`}
                      svgRef={outSvg}
                    />
                  )}
                </div>
              </div>
            )}
          </section>

          {result && rv ? (
            <section
              aria-label="جدول القيم"
              className={cx(
                'nf-scroll min-h-0 shrink-0 rounded-panel border border-line bg-glass px-4 py-3 shadow-panel md:max-h-[38%]',
                zone === 'table' ? 'max-md:flex-1' : 'max-md:hidden',
              )}
            >
              <div className="nf-hscroll">
<table className="w-full text-sm nf-pin max-md:min-w-[34rem]">
                <caption className="sr-only">قيم تجارب السلسلة</caption>
                <thead className="text-xs text-ink-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="py-1.5 pe-2 text-start font-normal">
                      <span className="sr-only">اللون</span>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2">
                      <BidiText>{variableTitle(rv)}</BidiText>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2">
                      <Ltr>d (nm)</Ltr>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2 max-sm:hidden">
                      <Ltr>σg</Ltr>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2">
                      <Ltr>λmax (nm)</Ltr>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2 max-sm:hidden">
                      <Ltr>FWHM (nm)</Ltr>
                    </th>
                    <th scope="col" className="py-1.5 pe-3 text-start font-normal max-sm:pe-2 max-sm:hidden" title={isolateLatin(OUTCOME_Y[3]!.axis)}>
                      <Ltr>t95 (min)</Ltr>
                    </th>
                    <th scope="col" className="py-1.5 text-start font-normal">
                      الحالة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.runs.map((r, i) => (
                    <tr key={i} className="border-b border-white/[0.06] last:border-b-0">
                      <td className="py-1.5 pe-2">
                        <Swatch hex={r.vialHex} label={`لون العيّنة المخففة ${r.vialHex}`} />
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2">
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-block h-0.5 w-3 rounded max-sm:hidden" style={{ backgroundColor: colors[i] }} />
                          <NumUnit value={formatNumber(toShown(rv, result.values[i] as number), shownDecimals(rv))} />
                        </span>
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2">
                        <NumUnit value={formatNumber(r.dMedian, 1)} />
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2 max-sm:hidden">
                        <NumUnit value={formatNumber(r.sigmaG, 2)} />
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2">
                        {r.lambdaMax === null ? <span className="text-ink-muted">{COMPARE_TEXT_AR.noPeak}</span> : <NumUnit value={formatNumber(r.lambdaMax, 0)} />}
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2 max-sm:hidden">
                        <NumUnit value={r.fwhm === null ? '—' : formatNumber(r.fwhm, 0)} />
                      </td>
                      <td className="py-1.5 pe-3 max-sm:pe-2 max-sm:hidden">
                        {r.t95 === null ? (
                          <span className="text-ink-muted" title="لم يبلغ الاختزال 95% خلال الجلسة">
                            لم يكتمل
                          </span>
                        ) : (
                          <NumUnit value={formatNumber(toDisplay(r.t95, 'min'), 1)} />
                        )}
                      </td>
                      <td className="py-1.5 max-sm:text-xs">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className={cx(r.status === 'normal' ? 'text-ink' : 'text-warn')}>
                            {STATUS_AR[r.status]}
                          </span>
                          {r.outOfRange.length > 0 ? <OutOfRangeTag reasons={r.outOfRange.map((n) => n.messageAr)} /> : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
</div>
            </section>
          ) : null}
        </div>
      </div>
      <MobileZones views={ZONES} value={zone} onChange={setZone} />
    </>
  );
}
