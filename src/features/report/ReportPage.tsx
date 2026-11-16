import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { paperRamp, RAMP_HUES, ScientificChart, type ChartSeries } from '../../components/chart';
import { BidiText, Button, Ltr, NumUnit, Select } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { autoMeasure, computeStoichiometry, generateSpecimen, lognormalFit, sizeStats, viewFor } from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import type { Design } from '../../store/design';
import { useLabStore } from '../../store/labStore';
import { useRunStore } from '../../store/runStore';
import { fmtMin, isoDate } from '../designer/format';
import { QuantitiesTab } from '../designer/QuantitiesTab';
import { fmtClock } from '../reactor/runModel';
import { drawAnnotations, SIM_CAPTION } from '../tem/imageExport';
import { HistogramTab } from '../tem/ResultsPanel';
import { defaultLevel, magnificationLabel, sampleInput } from '../tem/temModel';
import { useTemImage } from '../tem/useTemImage';
import { STATUS_AR } from '../uvvis/texts';
import { useMeasurement } from '../uvvis/useMeasurement';
import { defaultDilution, dilutionFactor, processAliquot, rangeGrid, rangeOf, runSources } from '../uvvis/uvvisModel';

function Section({ title, children, keep = false }: { title: string; children: ReactNode; keep?: boolean }) {
  return (
    <section className={cx('mb-6 flex flex-col gap-2', keep && 'break-inside-avoid')}>
      <h3 className="border-b border-line pb-1 text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/**
 * The run report: an RTL A4 sheet that gathers the design (parameters and
 * quantities), the reactor's colour log, the chosen UV-Vis spectra with
 * their λmax and FWHM, the TEM image and histogram, and an empty conclusion.
 * The sheet is shown on screen as white paper and printed as is.
 */
export function ReportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const runs = useRunStore((s) => s.runs);
  const currentRunId = useRunStore((s) => s.currentId);
  const labExperiment = useLabStore((s) => s.experimentId);
  const sources = useMemo(() => runSources(runs), [runs]);

  // Which run: ?run=<id>, else the reactor's current run, else the newest saved run, else the default run.
  const requested = searchParams.get('run');
  const [sourceKey, setSourceKey] = useState<string>(() => {
    const byId = (id: string | null) => (id ? sources.find((s) => s.runId === id)?.key : undefined);
    return byId(requested) ?? byId(currentRunId) ?? sources.find((s) => s.runId)?.key ?? `default:${labExperiment}`;
  });
  const source = sources.find((s) => s.key === sourceKey) ?? sources.find((s) => s.key === `default:${labExperiment}`)!;
  const record = source.runId ? (runs.find((r) => r.id === source.runId) ?? null) : null;
  const experiment = EXPERIMENTS[source.experimentId];
  const metal = experiment.metal;

  const [student, setStudent] = useState('');
  const [selected, setSelected] = useState<string[]>(() => source.aliquots.map((a) => a.id));
  const [withTem, setWithTem] = useState(true);
  const lastSource = useRef(source.key);
  useEffect(() => {
    if (lastSource.current === source.key) return;
    lastSource.current = source.key;
    setSelected(source.aliquots.map((a) => a.id));
  }, [source]);
  const selectSource = (key: string) => {
    setSourceKey(key);
    const runId = sources.find((s) => s.key === key)?.runId;
    setSearchParams(runId ? { run: runId } : {}, { replace: true });
  };

  // Parameters and quantities, with the flasks chosen in the designer for this experiment.
  const stockVolumes = useLabStore((s) => s.designs[source.experimentId].stockVolumes);
  const design: Design = {
    experimentId: source.experimentId,
    reagents: source.params.reagents,
    temperatureK: source.params.temperatureK,
    stockVolumes,
  };
  const stoich = useMemo(() => computeStoichiometry(source.params, stockVolumes), [source.params, stockVolumes]);

  // UV-Vis at the experiment's own dilution, no instrument noise.
  const range = useMemo(() => rangeOf(metal), [metal]);
  const { measurement, sameRun, pending } = useMeasurement(source, dilutionFactor(defaultDilution(source.experimentId)));
  const measured = useMemo(() => {
    if (!measurement || !sameRun) return [];
    const byId = new Map(measurement.spectra.map((s) => [s.id, s]));
    return source.aliquots.flatMap((a) => {
      const s = byId.get(a.id);
      return s && s.t === a.t ? [{ ...processAliquot(s, range, false), state: s.state }] : [];
    });
  }, [measurement, sameRun, source.aliquots, range]);
  const colors = useMemo(() => {
    const [h, c] = RAMP_HUES[metal];
    return paperRamp(source.aliquots.length, h, c);
  }, [metal, source.aliquots.length]);
  const shown = measured.filter((m) => selected.includes(m.id));
  const wl = useMemo(() => rangeGrid(range), [range]);
  const series: ChartSeries[] = shown.map((m) => ({
    id: m.id,
    label: m.label,
    color: colors[source.aliquots.findIndex((a) => a.id === m.id)] ?? '#111111',
    x: wl,
    y: m.shown,
  }));

  // TEM: the last aliquot that holds particles, at its default magnification (enough particles to analyse).
  const temAliquot = [...measured].reverse().find((m) => m.state.dMedian > 0 && m.state.X > 0) ?? null;
  const temKey = temAliquot ? JSON.stringify([temAliquot.id, metal, temAliquot.state]) : null;
  const specimen = useMemo(() => {
    if (!temAliquot) return null;
    return generateSpecimen(sampleInput(temAliquot.id, metal, temAliquot.state));
    // temKey covers the aliquot, the metal and the state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temKey]);
  const level = useMemo(() => defaultLevel(specimen), [specimen]);
  const view = useMemo(() => (specimen ? viewFor(specimen, level) : null), [specimen, level]);
  const { image } = useTemImage(withTem ? specimen : null, withTem ? view : null, false);
  const [imageUrl, setImageUrl] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!image) return;
    const canvas = document.createElement('canvas');
    canvas.width = image.size;
    canvas.height = image.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(image.pixels), image.size, image.size), 0, 0);
    drawAnnotations(ctx, image.size, level, false);
    setImageUrl({ key: image.key, url: canvas.toDataURL('image/png') });
  }, [image, level]);
  const diameters = useMemo(() => (specimen && view ? autoMeasure(specimen, view).diameters : []), [specimen, view]);
  const stats = diameters.length >= 2 ? sizeStats(diameters) : null;
  const fit = diameters.length >= 2 ? lognormalFit(diameters) : null;
  const temReady = withTem && imageUrl !== null && image !== null && imageUrl.key === image.key;

  const toggle = (id: string) =>
    setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : source.aliquots.filter((a) => a.id === id || selected.includes(a.id)).map((a) => a.id));
  const naclEvents = source.events.filter((e) => e.type === 'addNaCl');
  const date = isoDate(new Date());

  return (
    <div className="flex flex-col gap-5 print:block">
      {/* Screen-only toolbar */}
      <div className="flex flex-col gap-4 print:hidden">
        <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h1 className="text-xl font-semibold md:text-title">تقرير التجربة</h1>
          <div className="ms-auto flex items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => window.print()}>
              طباعة التقرير
            </Button>
          </div>
        </header>
        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="التجربة"
            value={source.key}
            options={sources.map((s) => ({ value: s.key, label: s.label }))}
            onChange={selectSource}
            className="w-full sm:w-80"
          />
          <label className="flex w-full flex-col gap-1.5 text-sm text-ink-muted sm:w-64">
            اسم الطالب
            <input
              value={student}
              maxLength={80}
              onChange={(e) => setStudent(e.target.value)}
              className="min-h-11 rounded-control border border-line bg-bg-raised px-3 text-base text-ink focus:border-accent/60 focus:outline-none"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={withTem} onChange={(e) => setWithTem(e.target.checked)} className="h-4 w-4" />
            إرفاق صورة TEM والمدرّج التكراري
          </label>
        </div>
        {source.aliquots.length > 0 ? (
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-1.5 text-sm text-ink-muted">الأطياف في التقرير</legend>
            {source.aliquots.map((a) => {
              const on = selected.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(a.id)}
                  className={cx(
                    'min-h-9 rounded-control border px-3 text-sm transition-colors',
                    on ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line text-ink-muted hover:text-ink',
                  )}
                >
                  <Ltr mono>{measured.find((m) => m.id === a.id)?.label ?? fmtClock(a.t)}</Ltr>
                </button>
              );
            })}
          </fieldset>
        ) : null}
        <p className="text-xs text-ink-muted">تُطبع الورقة كما تظهر أدناه على صفحات A4.</p>
      </div>

      {/* The sheet */}
      <article
        dir="rtl"
        className="nf-paper mx-auto w-full rounded-[4px] px-4 py-6 text-[15px] leading-relaxed shadow-panel md:w-[210mm] md:max-w-full md:px-[12mm] md:py-[14mm] print:w-auto print:rounded-none print:p-0 print:text-[11pt] print:shadow-none"
      >
        <header className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-3">
          <div className="min-w-0">
            <Ltr className="text-xl font-bold">NanoForge</Ltr>
            <p className="text-sm text-ink-muted">المختبر الافتراضي للجسيمات النانوية · مقرر تقنية النانو</p>
            <h2 className="mt-1 text-lg font-semibold">
              تقرير تحضير جسيمات {METALS[metal].nameAr} النانوية: <BidiText>{experiment.methodAr}</BidiText>
            </h2>
            <p className="text-sm text-ink-muted">
              <BidiText>{source.label}</BidiText>
              {record ? (
                <>
                  {' '}
                  · بدأت في <Ltr mono>{isoDate(new Date(record.createdAt))}</Ltr>
                </>
              ) : null}
            </p>
          </div>
          <dl className="grid shrink-0 grid-cols-[auto_11rem] gap-x-2 gap-y-2 text-sm">
            <dt className="text-ink-muted">اسم الطالب:</dt>
            <dd className="border-b border-dotted border-ink-muted">{student.trim() || ' '}</dd>
            <dt className="text-ink-muted">التاريخ:</dt>
            <dd>
              <Ltr mono>{date}</Ltr>
            </dd>
          </dl>
        </header>

        <Section title="المتغيرات والكميات">
          <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-ink-muted">درجة الحرارة</dt>
              <dd>
                <NumUnit value={formatNumber(toDisplay(source.params.temperatureK, '°C'), 0)} unit="°C" />
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">مدة الجلسة</dt>
              <dd>
                <NumUnit value={formatNumber(toDisplay(source.params.durationS, 'min'), 0)} unit="min" />
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">إضافة NaCl</dt>
              <dd>
                {naclEvents.length === 0
                  ? 'لا يوجد'
                  : naclEvents.map((e, i) => (
                      <span key={i} className="me-3">
                        <NumUnit value={formatNumber(toDisplay(e.concentration, 'mM'), 1)} unit="mM" /> عند{' '}
                        <Ltr mono>{fmtMin(e.t)}</Ltr>
                      </span>
                    ))}
              </dd>
            </div>
          </dl>
          <QuantitiesTab experiment={experiment} design={design} stoich={stoich} onStockVolumeChange={() => {}} readOnly />
        </Section>

        <Section title="سجل الملاحظات اللونية من المفاعل">
          {record && record.log.length > 0 ? (
            <ol className="flex flex-col text-sm">
              {record.log.map((e, i) => (
                <li key={i} className="flex break-inside-avoid gap-3 border-b border-line py-1 last:border-b-0">
                  <Ltr mono className="w-14 shrink-0 text-ink-muted">
                    {fmtClock(e.t)}
                  </Ltr>
                  <span>
                    <BidiText>{e.text}</BidiText>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">
              لا يوجد سجل ملاحظات: {record ? 'لم يُسجَّل شيء في هذه التجربة بعد.' : 'هذه هي التجربة الافتراضية ولم تُشغَّل في المفاعل.'}
            </p>
          )}
        </Section>

        <Section title="أطياف UV-Vis" keep>
          {pending && measured.length === 0 ? <p className="text-sm text-ink-muted">جارٍ القياس…</p> : null}
          {shown.length > 0 ? (
            <>
              <ScientificChart
                className="h-[260px] w-full"
                series={series}
                xDomain={[range.min, range.max]}
                xLabel="الطول الموجي (nm)"
                yLabel="الامتصاص A"
                xSymbol="λ"
                ySymbol="A"
                xUnit="nm"
                xDecimals={0}
                yDecimals={3}
                legendTitle="زمن السحب"
                showLegend
                zoomable={false}
                ariaLabel={`أطياف الامتصاص لـ ${shown.length} عيّنات`}
              />
              <div className="nf-hscroll print:overflow-visible">
              <table className="nf-pin w-full text-sm">
                <thead className="text-xs text-ink-muted">
                  <tr className="border-b border-line">
                    <th className="py-1 pe-3 text-start font-normal">العيّنة</th>
                    <th className="py-1 pe-3 text-start font-normal">
                      <Ltr>λmax (nm)</Ltr>
                    </th>
                    <th className="py-1 pe-3 text-start font-normal">
                      <Ltr>FWHM (nm)</Ltr>
                    </th>
                    <th className="py-1 pe-3 text-start font-normal">الامتصاص عند القمة</th>
                    <th className="py-1 text-start font-normal">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((m) => {
                    const a = m.analysis.kind === 'peak' ? m.analysis : null;
                    return (
                      <tr key={m.id} className="border-b border-line last:border-b-0">
                        <td className="py-1 pe-3">
                          <span className="flex items-center gap-2">
                            <span
                              className="nf-swatch inline-block h-0.5 w-4 rounded"
                              style={{ backgroundColor: colors[source.aliquots.findIndex((x) => x.id === m.id)] }}
                            />
                            <Ltr mono>{m.label}</Ltr>
                          </span>
                        </td>
                        <td className="py-1 pe-3">{a ? <NumUnit value={formatNumber(a.lambdaMax, 0)} /> : 'لا قمة'}</td>
                        <td className="py-1 pe-3">
                          <NumUnit value={a ? formatNumber(a.width.fwhm, 0) + (a.width.method === 'red-hwhm' ? ' (2×HWHM)' : '') : '—'} />
                        </td>
                        <td className="py-1 pe-3">
                          <NumUnit value={a ? formatNumber(a.aMax, 3) : '—'} />
                        </td>
                        <td className="py-1">{STATUS_AR[m.status]}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
              <p className="text-xs text-ink-muted">
                <BidiText>{`التخفيف الافتراضي للتجربة، خلية 1 cm. FWHM بطريقة الخط القاعدي في الورقة. ${MODEL_LABELS_AR.empirical}.`}</BidiText>
              </p>
            </>
          ) : measured.length > 0 ? (
            <p className="text-sm text-ink-muted">لم يُختر أي طيف للتقرير.</p>
          ) : null}
        </Section>

        {withTem && temAliquot ? (
          <Section title="المجهر الإلكتروني النافذ (TEM)" keep>
            {temReady ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] print:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <figure className="flex flex-col gap-1">
                  <img src={imageUrl.url} alt={`صورة TEM محاكاة لعيّنة ${temAliquot.label}`} className="nf-swatch aspect-square w-full rounded-[2px]" />
                  <figcaption className="text-xs text-ink-muted">
                    {SIM_CAPTION} · العيّنة <Ltr mono>{temAliquot.label}</Ltr> · <Ltr mono>{magnificationLabel(level)}</Ltr>
                  </figcaption>
                </figure>
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex h-[230px] flex-col">
                    <HistogramTab ds={diameters} />
                  </div>
                  {stats && fit ? (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                      <dt className="text-ink-muted">عدد الجسيمات المقيسة</dt>
                      <dd>
                        <NumUnit value={String(stats.n)} />
                      </dd>
                      <dt className="text-ink-muted">المتوسط ± الانحراف المعياري</dt>
                      <dd>
                        <NumUnit value={stats.n > 1 ? `${formatNumber(stats.mean, 1)} ± ${formatNumber(stats.sd, 1)}` : formatNumber(stats.mean, 1)} unit="nm" />
                      </dd>
                      <dt className="text-ink-muted">σg (توزيع لوغاريتمي طبيعي)</dt>
                      <dd>
                        <NumUnit value={formatNumber(fit.sigmaG, 2)} />
                      </dd>
                    </dl>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">جارٍ تكوين الصورة…</p>
            )}
          </Section>
        ) : null}

        <Section title="الاستنتاج" keep>
          <p className="text-sm text-ink-muted">اكتب استنتاجك: ماذا تعلّمت من الألوان والأطياف وتوزيع الأحجام؟</p>
          <div aria-label="مساحة فارغة لاستنتاج الطالب" className="flex flex-col">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="h-9 border-b border-dotted border-ink-muted" />
            ))}
          </div>
        </Section>
      </article>
    </div>
  );
}
