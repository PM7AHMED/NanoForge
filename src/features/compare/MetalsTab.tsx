import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { downloadBlob, exportSvgAsPng, ScientificChart, type ChartSeries } from '../../components/chart';
import { ApproxBadge, BidiText, ExportMenu, Formula, Ltr, NumUnit, ParamSlider } from '../../components/ui';
import { COMPARE_TEXT_AR, METALS_AT_SIZE } from '../../data/compare';
import { EXPERIMENTS } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { AG_MODEL } from '../../data/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { metalsCsv } from './compareModel';
import { MobileZones, Swatch } from './parts';
import { useMetalsAtSize } from './useCompare';

type Zone = 'size' | 'spectra';
const ZONES: { id: Zone; label: string }[] = [
  { id: 'size', label: 'الحجم والشرح' },
  { id: 'spectra', label: 'الأطياف' },
];

const COLOR = { Ag: 'rgb(var(--nf-ag))', Au: 'rgb(var(--nf-au))', Pt: 'rgb(var(--nf-pt))' } as const;

/** Why the plasmon sits at different wavelengths: three short paragraphs. */
const WHY_AR = [
  'يتحدّد موضع القمة بالدالة العازلية ε(λ) للمعدن. في كرة أصغر كثيراً من طول الموجة يحدث الرنين البلازموني عند الطول الموجي الذي يحقق شرط Fröhlich أعلاه (n معامل انكسار الماء)، بشرط أن يكون الجزء التخيلي من ε صغيراً هناك.',
  'في الفضة تبدأ الانتقالات بين النطاقات (interband transitions) في الأشعة فوق البنفسجية، بعيداً عن موضع الرنين، فتبقى القمة حادة وقوية قرب الطرف الأزرق من المرئي ويبدو المحلول أصفر. أما في الذهب فتبدأ انتقالات إلكترونات النطاق d في المنطقة الخضراء–الزرقاء، فتمتص جزءاً من الطاقة وتدفع القمة نحو الأخضر وتوسّعها، فيبدو المحلول أحمر.',
  'في البلاتين تمتد الانتقالات بين النطاقات على كامل المدى المرئي والجزء التخيلي من ε كبير، فيُخمَد الرنين ولا تظهر قمة: يرتفع الامتصاص بانتظام نحو الأشعة فوق البنفسجية ويبدو المحلول بنياً رمادياً.',
];

export function MetalsTab({ bar }: { bar: (actions: ReactNode) => ReactNode }) {
  const p = METALS_AT_SIZE.diameter;
  const [d, setD] = useState(p.default);
  const [zone, setZone] = useState<Zone>('spectra');
  const { data, pending, error } = useMetalsAtSize(d);
  const svgRef = useRef<SVGSVGElement>(null);

  const series: ChartSeries[] = useMemo(() => {
    if (!data) return [];
    const wl = Float64Array.from({ length: data.rangeMax - data.rangeMin + 1 }, (_, i) => data.rangeMin + i);
    return data.metals.map((m) => ({
      id: m.metal,
      label: m.metal,
      color: COLOR[m.metal],
      x: wl,
      y: m.normalized,
      dashed: m.metal === 'Pt',
    }));
  }, [data]);

  const actions = (
    <ExportMenu
      primary
      items={[
        {
          id: 'csv',
          label: <>الأطياف كملف <Ltr mono>CSV</Ltr></>,
          run: () => {
            if (data) downloadBlob(new Blob([metalsCsv(data)], { type: 'text/csv;charset=utf-8' }), `nanoforge-metals-${data.diameter}nm.csv`);
          },
          disabled: !data,
        },
        {
          id: 'png',
          label: <>الرسم كصورة <Ltr mono>PNG</Ltr></>,
          run: async () => {
            if (!svgRef.current) throw new Error('no chart');
            await exportSvgAsPng(svgRef.current, `nanoforge-metals-${d}nm.png`);
          },
          disabled: !data,
        },
      ]}
    />
  );

  return (
    <>
      {bar(actions)}
      <div className="flex min-h-0 flex-1 gap-4">
        <aside
          aria-label="الحجم والشرح"
          className={cx(
            'nf-scroll min-h-0 w-full flex-col gap-4 rounded-panel border border-line bg-glass p-4 shadow-panel md:max-h-full md:w-[300px] md:shrink-0 md:self-start xl:w-[340px]',
            zone === 'size' ? 'flex' : 'max-md:hidden md:flex',
          )}
        >
          <h2 className="text-base font-semibold">المعادن الثلاثة بالحجم نفسه</h2>
          <ParamSlider compact label="قطر الجسيمات" value={d} onChange={setD} min={p.min} max={p.max} step={p.step} unit="nm" />
          <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
            <BidiText>
              {`حساب Mie لكرات متماثلة الحجم في الماء، بالتركيز المولي نفسه للمعادن الثلاثة (${data ? formatNumber(toDisplay(data.concentration, 'mM'), 3) : '—'} mM، كعيّنة الذهب الافتراضية بعد التخفيف) ومسار 1 cm. الأطياف مطبَّعة على أعلى قيمة في المدى.`}
            </BidiText>
          </p>
          <div className="flex flex-col gap-2.5 border-t border-white/[0.06] pt-3">
            <h3 className="text-sm font-semibold">لماذا تختلف مواضع القمم؟</h3>
            <Formula tex={String.raw`\mathrm{Re}\,\varepsilon(\lambda) \approx -2\,n^2`} className="text-sm text-ink-muted" />
            {WHY_AR.map((t) => (
              <p key={t} className="max-w-[65ch] text-sm leading-relaxed text-ink">
                <BidiText>{t}</BidiText>
              </p>
            ))}
          </div>
        </aside>

        <section
          aria-label="أطياف المعادن الثلاثة"
          className={cx(
            'flex min-h-0 min-w-0 flex-1 flex-col gap-3 rounded-panel border border-line bg-glass p-4 shadow-panel',
            zone === 'spectra' ? 'flex' : 'max-md:hidden',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              أطياف <Ltr mono>Mie</Ltr> عند <NumUnit value={formatNumber(d, 0)} unit="nm" />
            </h2>
            <span className="flex items-center gap-2">
              {pending ? <span className="text-xs text-ink-muted">جارٍ الحساب…</span> : null}
              <ApproxBadge />
            </span>
          </div>
          {error ? <p className="text-sm text-danger">تعذّر الحساب. حرّك المنزلق للمحاولة مرة أخرى.</p> : null}
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(data?.metals ?? []).map((m) => (
              <div key={m.metal} data-metal={m.metal} className="flex items-center gap-3">
                <Swatch hex={m.hex} className="h-12 w-12 rounded-control" label={`لون جسيمات ${METALS[m.metal].nameAr}`} />
                <div className="flex min-w-0 flex-col">
                  <dt className="flex items-center gap-2 text-sm text-ink-muted">
                    <span className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: COLOR[m.metal] }} />
                    {METALS[m.metal].nameAr}
                  </dt>
                  <dd className="text-xl leading-tight">
                    {m.lambdaMax === null ? (
                      <span className="text-base text-ink-muted">{COMPARE_TEXT_AR.noPeak}</span>
                    ) : (
                      <>
                        <span className="me-1.5 text-xs text-ink-muted">
                          <Ltr>λmax</Ltr>
                        </span>
                        <NumUnit value={formatNumber(m.lambdaMax, 0)} unit="nm" />
                      </>
                    )}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
          <ScientificChart
            className="min-h-[240px] flex-1"
            series={series}
            xDomain={[METALS_AT_SIZE.range.min, METALS_AT_SIZE.range.max]}
            yDomain={[0, 1.05]}
            xLabel="الطول الموجي (nm)"
            yLabel="الامتصاص المطبَّع"
            xSymbol="λ"
            ySymbol="A/Amax"
            xUnit="nm"
            xDecimals={0}
            yDecimals={2}
            showLegend
            ariaLabel={`أطياف Mie المطبَّعة لجسيمات Ag و Au و Pt بقطر ${d} nm في الماء`}
            svgRef={svgRef}
          />
          <p className="max-w-[65ch] text-xs leading-relaxed text-ink-muted">
            الوسط هنا ماء للمعادن الثلاثة لمقارنة خواصها البصرية الذاتية. في تجربة الفضة تقع القمة عند{' '}
            <NumUnit value={formatNumber(EXPERIMENTS['ag-nabh4'].expected.lambdaMax.value ?? 0, 0)} unit="nm" /> لأن غلاف MSA يرفع معامل
            الانكسار المحلي (<Ltr mono>nLocal = {formatNumber(AG_MODEL.nLocal.value, 3)}</Ltr>، قيمة معايَرة).{' '}
            <Link to="/references" className="text-ink underline underline-offset-4 hover:text-accent">
              التفاصيل في المراجع
            </Link>
          </p>
        </section>
      </div>
      <MobileZones views={ZONES} value={zone} onChange={setZone} />
    </>
  );
}
