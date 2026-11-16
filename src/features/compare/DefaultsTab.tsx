import type { ReactNode } from 'react';
import { downloadBlob } from '../../components/chart';
import { BidiText, ExportMenu, Ltr, NumUnit, WarningBanner } from '../../components/ui';
import { COMPARE_TEXT_AR } from '../../data/compare';
import { EXPERIMENTS, SRC_ORBAEK } from '../../data/experiments';
import { METALS } from '../../data/metals';
import type { RunSummary } from '../../engine/compare';
import { isolateLatin } from '../../lib/bidi';
import { formatNumber, toDisplay } from '../../lib/units';
import { STATUS_AR } from '../uvvis/texts';
import { defaultsCsv, reductantOf } from './compareModel';
import { ModelBadge, Swatch } from './parts';
import { useDefaultRuns } from './useCompare';

const CONCLUSION =
  'المختزل الأقوى (NaBH₄) يُكمل التفاعل أسرع ودون تسخين، بينما تحتاج السترات إلى حرارة عالية.';
const CAVEAT =
  'مقارنة الأحجام بين معادن مختلفة لا تعزل أثر المختزل وحده: المعدن نفسه، والمثبّت، والتراكيز، ودرجة الحرارة كلها تختلف من تجربة إلى أخرى. لعزل أثر متغيّر واحد استعمل «سلسلة تجارب» على المعدن نفسه.';

const fmtMin = (s: number | null) => (s === null ? null : formatNumber(toDisplay(s, 'min'), 1));

function simulatedLine(rows: RunSummary[]): string | null {
  const by = Object.fromEntries(rows.map((r) => [r.metal, r]));
  const ag = fmtMin(by.Ag?.t95 ?? null);
  const pt = fmtMin(by.Pt?.t95 ?? null);
  const au = fmtMin(by.Au?.t95 ?? null);
  if (!ag || !pt || !au) return null;
  const c = (id: keyof typeof EXPERIMENTS) => formatNumber(toDisplay(EXPERIMENTS[id].temperature.default, '°C'), 0);
  return `في المحاكاة: t95 = ${ag} min للفضة و ${pt} min للبلاتين عند ${c('ag-nabh4')} °C، مقابل ${au} min للذهب عند ${c('au-turkevich')} °C.`;
}

export function DefaultsTab({ bar }: { bar: (actions: ReactNode) => ReactNode }) {
  const { rows, error } = useDefaultRuns(true);
  const actions = (
    <ExportMenu
      primary
      items={[
        {
          id: 'csv',
          label: <>الجدول كملف <Ltr mono>CSV</Ltr></>,
          run: () => {
            if (rows) downloadBlob(new Blob([defaultsCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'nanoforge-default-experiments.csv');
          },
          disabled: !rows,
        },
      ]}
    />
  );
  const line = rows ? simulatedLine(rows) : null;
  const th = 'py-2 pe-4 text-start font-normal max-sm:pe-2';
  return (
    <>
      {bar(actions)}
      <section aria-label="التجارب الثلاث بالقيم الافتراضية" className="nf-scroll flex min-h-0 flex-1 flex-col gap-4 rounded-panel border border-line bg-glass p-4 shadow-panel md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">التجارب الثلاث بالقيم الافتراضية</h2>
          <ModelBadge />
        </div>
        {error ? <p className="text-sm text-danger">تعذّر تشغيل التجارب.</p> : null}
        {!rows && !error ? <p className="text-sm text-ink-muted">جارٍ تشغيل التجارب الثلاث…</p> : null}
        {rows ? (
          <div className="nf-hscroll">
<table className="w-full max-w-5xl text-sm md:text-base nf-pin max-md:min-w-[34rem]">
            <caption className="sr-only">نتائج التجارب الثلاث في نهاية الجلسة</caption>
            <thead className="text-xs text-ink-muted md:text-sm">
              <tr className="border-b border-line">
                <th scope="col" className={th}>المعدن</th>
                <th scope="col" className={th}>المختزل</th>
                <th scope="col" className={`${th} max-sm:hidden`}>درجة الحرارة</th>
                <th scope="col" className={th} title="زمن اكتمال 95% من الاختزال">
                  <Ltr>t95</Ltr>
                </th>
                <th scope="col" className={th}>
                  <Ltr>d</Ltr>
                </th>
                <th scope="col" className={`${th} max-sm:hidden`}>
                  <Ltr>σg</Ltr>
                </th>
                <th scope="col" className={th}>
                  <Ltr>λmax</Ltr>
                </th>
                <th scope="col" className={`${th} max-sm:hidden`}>
                  <Ltr>FWHM</Ltr>
                </th>
                <th scope="col" className="py-2 text-start font-normal">اللون</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const exp = EXPERIMENTS[r.experimentId];
                return (
                  <tr key={r.experimentId} data-metal={r.metal} className="border-b border-white/[0.06] last:border-b-0">
                    <th scope="row" className="py-2.5 pe-4 max-sm:pe-2 text-start font-semibold">
                      <span className="flex items-center gap-2">
                        <Ltr mono className="text-accent">{METALS[r.metal].symbol}</Ltr>
                        <span className="max-sm:hidden">{METALS[r.metal].nameAr}</span>
                      </span>
                    </th>
                    <td className="py-2.5 pe-4 max-sm:pe-2">
                      <BidiText>{reductantOf(r.experimentId)}</BidiText>
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2 max-sm:hidden">
                      <NumUnit value={formatNumber(toDisplay(exp.temperature.default, '°C'), 0)} unit="°C" />
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2">
                      {r.t95 === null ? <span className="text-ink-muted">لم يكتمل</span> : <NumUnit value={fmtMin(r.t95)!} unit="min" />}
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2">
                      <NumUnit value={formatNumber(r.dMedian, 1)} unit="nm" />
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2 max-sm:hidden">
                      <NumUnit value={formatNumber(r.sigmaG, 2)} />
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2">
                      {r.lambdaMax === null ? <span className="text-ink-muted">{COMPARE_TEXT_AR.noPeak}</span> : <NumUnit value={formatNumber(r.lambdaMax, 0)} unit="nm" />}
                    </td>
                    <td className="py-2.5 pe-4 max-sm:pe-2 max-sm:hidden">
                      <NumUnit value={r.fwhm === null ? '—' : formatNumber(r.fwhm, 0)} unit={r.fwhm === null ? undefined : 'nm'} />
                    </td>
                    <td className="py-2.5">
                      <span className="flex items-center gap-2">
                        <Swatch hex={r.vialHex} className="h-7 w-7" label={`لون العيّنة المخففة ${r.vialHex}`} />
                        {r.status !== 'normal' ? <span className="text-xs text-warn">{STATUS_AR[r.status]}</span> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
</div>
        ) : null}
        <p className="text-xs text-ink-muted">القيم في نهاية الجلسة؛ اللون للعيّنة المخففة في خلية طولها 1 cm.</p>

        <div className="flex max-w-[65ch] flex-col gap-1.5">
          <h3 className="text-sm font-semibold" title={isolateLatin(SRC_ORBAEK)}>
            استنتاج الورقة المرجعية
          </h3>
          <p className="text-base leading-relaxed">
            <BidiText>{CONCLUSION}</BidiText>
          </p>
          {line ? (
            <p className="text-sm text-ink-muted">
              <BidiText>{line}</BidiText>
            </p>
          ) : null}
        </div>
        <WarningBanner tone="info" className="max-w-[75ch]">
          {CAVEAT}
        </WarningBanner>
      </section>
    </>
  );
}
