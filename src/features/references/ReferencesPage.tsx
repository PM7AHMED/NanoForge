import { useMemo, type ReactNode } from 'react';
import { ApproxBadge, Badge, BidiText, Formula, Ltr, NumUnit } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { METALS, nearestNeighbour } from '../../data/metals';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { isolateLatin } from '../../lib/bidi';
import { formatNumber } from '../../lib/units';
import { buildConstantGroups, type ConstantGroup } from './constantsTable';
import { dataDownloads, EQUATIONS, LIMITS_AR, LITERATURE, type Equation } from './content';
import { ModelDoc } from './ModelDoc';

const SECTIONS = [
  { id: 'equations', title: 'المعادلات' },
  { id: 'constants', title: 'الثوابت والمعاملات' },
  { id: 'limits', title: 'حدود النموذج' },
  { id: 'paper', title: 'ملاحظات على الورقة المرجعية' },
  { id: 'sources', title: 'المراجع' },
  { id: 'model', title: 'وثيقة النموذج' },
] as const;

/** Mixed Arabic/English text that must wrap (sources, references): direction from its first letter. */
function Plain({ children, className }: { children: string; className?: string }) {
  return (
    <span dir="auto" className={className} style={{ unicodeBidi: 'plaintext' }}>
      {children}
    </span>
  );
}

function Section({ id, title, children, aside }: { id: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="flex scroll-mt-24 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <h2 id={`${id}-h`} className="text-title font-semibold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function EquationItem({ eq }: { eq: Equation }) {
  return (
    <li className="flex min-w-0 flex-col gap-2 border-b border-line pb-5 last:border-b-0">
      <h4 className="text-base font-semibold">
        <BidiText>{eq.titleAr}</BidiText>
      </h4>
      <Formula block tex={eq.tex} className="nf-hscroll !my-1 py-1 text-[1.05rem]" />
      <p className="max-w-[65ch] text-ink-muted">
        <BidiText>{eq.explainAr}</BidiText>
      </p>
      <p className="text-xs text-ink-faint">
        المصدر: <Plain>{eq.source}</Plain>
      </p>
    </li>
  );
}

function EquationGroup({ title, ids, badge }: { title: string; ids: string[]; badge?: boolean }) {
  const eqs = EQUATIONS.filter((e) => ids.includes(e.id));
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-panel border border-line bg-glass p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-semibold">{title}</h3>
        {badge ? <Badge tone="approx">{MODEL_LABELS_AR.empirical}</Badge> : null}
      </div>
      <ul className="flex flex-col gap-5">
        {eqs.map((eq) => (
          <EquationItem key={eq.id} eq={eq} />
        ))}
      </ul>
    </div>
  );
}

function ConstantsTable({ group }: { group: ConstantGroup }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-baseline gap-x-3 text-base font-semibold">
        <BidiText>{group.titleAr}</BidiText>
        <Ltr mono className="text-xs font-normal text-ink-faint">
          src/data/{group.file.split('، ')[0]}
        </Ltr>
      </h3>
      <div className="nf-hscroll rounded-panel border border-line bg-bg-raised">
        <table className="nf-table min-w-[56rem] text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-[17rem]">المعامل</th>
              <th scope="col">القيمة</th>
              <th scope="col">الوحدة</th>
              <th scope="col">المصدر</th>
              <th scope="col">تقريبي</th>
              <th scope="col">معايَر</th>
            </tr>
          </thead>
          <tbody>
            {group.rows.map((r) => (
              <tr key={r.path}>
                <th scope="row" className="font-normal">
                  <span className="flex flex-col">
                    {r.labelAr ? <BidiText className="text-ink">{r.labelAr}</BidiText> : null}
                    <Ltr mono className="whitespace-normal break-all text-xs text-ink-faint">
                      {r.path}
                    </Ltr>
                  </span>
                </th>
                <td>
                  <Ltr mono className="whitespace-normal">
                    {r.value}
                  </Ltr>
                  {r.limits ? (
                    <span className="block text-xs text-ink-muted">
                      حدود المتحكّم: <Ltr mono>{r.limits}</Ltr>
                    </span>
                  ) : null}
                </td>
                <td>
                  <Ltr mono className="text-ink-muted">
                    {r.unit}
                  </Ltr>
                </td>
                <td className="min-w-[18rem] max-w-[32rem] text-xs leading-relaxed text-ink-muted">
                  <Plain>{r.source}</Plain>
                </td>
                <td>{r.isApproximate ? <ApproxBadge compact /> : <span className="text-ink-faint">لا</span>}</td>
                <td>
                  {r.calibrated ? (
                    <span title={isolateLatin(r.calibrationTarget ?? '')}>
                      <Badge tone="accent">{MODEL_LABELS_AR.calibrated}</Badge>
                    </span>
                  ) : (
                    <span className="text-ink-faint">لا</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PaperNotes() {
  const ag = METALS.Ag;
  const dnn = nearestNeighbour(ag);
  const radius = dnn / 2;
  const d = 20;
  const exp = EXPERIMENTS['ag-nabh4'];
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <article className="flex flex-col gap-3 rounded-panel border border-line bg-glass p-5">
        <h3 className="text-xl font-semibold">
          تسمية الطريقة: <Ltr>Lee–Meisel</Ltr> أم <Ltr>Creighton</Ltr>؟
        </h3>
        <p className="max-w-[65ch] text-ink-muted">
          تسمّي ورقة <Ltr>Orbaek</Ltr> طريقة الفضة «<Ltr>Lee–Meisel</Ltr>». لكنّ طريقة <Ltr>Lee</Ltr> و<Ltr>Meisel</Ltr>{' '}
          (1982) هي اختزال نترات الفضة بالسترات عند الغليان، وتعطي جسيمات أكبر وأقل انتظاماً. أمّا الاختزال
          ببوروهيدريد الصوديوم على البارد، وهو ما تفعله الورقة فعلاً، فيُنسب إلى <Ltr>Creighton</Ltr> وزملائه (1979).
        </p>
        <p className="max-w-[65ch] text-ink-muted">
          لذلك يسمّي المختبر التجربة «<BidiText>{exp.methodAr}</BidiText>» ويذكر تسمية الورقة في ملاحظة التجربة.
        </p>
      </article>
      <article className="flex flex-col gap-3 rounded-panel border border-line bg-glass p-5">
        <h3 className="text-xl font-semibold">رقم «140 ذرة»</h3>
        <p className="max-w-[65ch] text-ink-muted">
          تذكر الورقة أن جسيم فضة قطره <NumUnit value={formatNumber(d, 0)} unit="nm" /> يضمّ نحو 140 ذرة عبر قطره. هذا
          الرقم ناتج عن قسمة القطر على <em className="not-italic text-ink">نصف القطر الذري</em> (
          <NumUnit value={formatNumber(radius, 3)} unit="nm" />) لا على قطر الذرة:{' '}
          <Ltr mono>
            {d} / {formatNumber(radius, 3)} ≈ {formatNumber(d / radius, 0)}
          </Ltr>
          .
        </p>
        <p className="max-w-[65ch] text-ink-muted">
          المسافة بين مراكز ذرتين متجاورتين في شبكة <Ltr>fcc</Ltr> هي{' '}
          <Formula tex={String.raw`d_{nn} = a/\sqrt{2}`} /> = <NumUnit value={formatNumber(dnn, 3)} unit="nm" />، أي ضعف
          نصف القطر الذري. فعدد الذرات عبر القطر{' '}
          <Ltr mono>
            {d} / {formatNumber(dnn, 3)} ≈ {formatNumber(d / dnn, 0)}
          </Ltr>{' '}
          ذرة، وهي القيمة التي تعرضها صفحة <Ltr>TEM</Ltr>.
        </p>
      </article>
    </div>
  );
}

function SourcesList() {
  const downloads = useMemo(dataDownloads, []);
  return (
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold">المراجع العلمية</h3>
        <ol className="flex list-decimal flex-col gap-3 ps-5">
          {LITERATURE.map((ref) => (
            <li key={ref.id} className="text-sm">
              <Plain className="text-ink">{ref.text}</Plain>
              {ref.doi ? (
                <>
                  {' · '}
                  <a href={`https://doi.org/${ref.doi}`} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
                    <Ltr mono>DOI: {ref.doi}</Ltr>
                  </a>
                </>
              ) : null}
              {ref.url ? (
                <>
                  {' · '}
                  <a href={ref.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
                    رابط المصدر
                  </a>
                </>
              ) : null}
              <span className="block text-xs text-ink-muted">
                <BidiText>{ref.usedForAr}</BidiText>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold">مصادر البيانات المنزَّلة</h3>
        <p className="max-w-[65ch] text-sm text-ink-muted">
          جداول الثوابت الضوئية والألوان تُنزَّل بسكربتات في <Ltr mono>scripts/</Ltr> ولا تُعدَّل يدوياً.
        </p>
        <ul className="flex flex-col gap-4">
          {downloads.map((d) => (
            <li key={d.id} className="flex flex-col gap-0.5 border-b border-line pb-3 text-sm last:border-b-0">
              <BidiText className="font-medium text-ink">{d.titleAr}</BidiText>
              <Plain className="text-xs text-ink-muted">{d.reference}</Plain>
              <span className="flex flex-wrap gap-x-3 text-xs">
                <a href={`https://doi.org/${d.doi}`} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
                  <Ltr mono>DOI: {d.doi}</Ltr>
                </a>
                <a href={d.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
                  ملف البيانات
                </a>
              </span>
              <span className="text-xs text-ink-faint">
                الترخيص: <Plain>{d.license}</Plain> · نُزّل في <Ltr mono>{d.downloadedAt}</Ltr>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ReferencesPage() {
  const groups = useMemo(buildConstantGroups, []);
  const all = groups.flatMap((g) => g.rows);
  const approx = all.filter((r) => r.isApproximate).length;
  const calibrated = all.filter((r) => r.calibrated).length;

  return (
    <div className="nf-wrap-ltr relative flex min-w-0 flex-col gap-14 overflow-x-clip">
      <header className="flex flex-col gap-4">
        <h1 className="text-title font-bold">النموذج والمراجع</h1>
        <p className="max-w-[65ch] text-lg text-ink-muted">
          المعادلات التي يحسب بها المختبر، وكل ثابت يستعمله مع مصدره، وحدود ما يستطيع النموذج قوله.
        </p>
        <nav aria-label="أقسام الصفحة">
          <ul className="flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex min-h-10 items-center rounded-full border border-line bg-glass px-4 text-sm hover:border-accent/50 hover:text-ink"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <Section id="equations" title="المعادلات">
        <div className="grid gap-5 lg:grid-cols-2">
          <EquationGroup title="البصريات" ids={['mie', 'size', 'beer', 'lognormal']} />
          <div className="flex min-w-0 flex-col gap-5">
            <EquationGroup title="نموذج التخليق" ids={['x', 'd', 'sigma']} badge />
            <EquationGroup title="اللون والقراءات" ids={['color', 'ssa']} />
          </div>
        </div>
      </Section>

      <Section
        id="constants"
        title="الثوابت والمعاملات"
        aside={
          <p className="text-sm text-ink-muted">
            <Ltr mono>{all.length}</Ltr> قيمة، منها <Ltr mono>{approx}</Ltr> تقريبية و<Ltr mono>{calibrated}</Ltr> معايَرة
          </p>
        }
      >
        <p className="max-w-[65ch] text-ink-muted">
          يُولَّد هذا الجدول مباشرة من ملفات البيانات في <Ltr mono>src/data</Ltr>، فلا يمكن أن يختلف عمّا يستعمله المحرك.
          «تقريبي» يعني قيمة تعليمية أو مقرّبة، و«معايَر» قيمة ضُبطت لتطابق قياساً منشوراً (مرّر المؤشر لترى الهدف). في
          المعاملات القابلة للتعديل تُعرض القيمة الافتراضية، وحدود المتحكّم ليست قيماً من المراجع.
        </p>
        <div className="flex flex-col gap-8">
          {groups.map((g) => (
            <ConstantsTable key={g.id} group={g} />
          ))}
        </div>
      </Section>

      <Section id="limits" title="حدود النموذج">
        <ol className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          {LIMITS_AR.map((l, i) => (
            <li key={i} className="flex gap-3">
              <Ltr mono className="mt-0.5 text-lg text-accent">
                {i + 1}
              </Ltr>
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold">{l.titleAr}</h3>
                <p className="max-w-[65ch] text-ink-muted">
                  <BidiText>{l.textAr}</BidiText>
                </p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-sm text-ink-muted">
          القائمة الكاملة في <a href="#model" className="text-accent underline underline-offset-4">وثيقة النموذج</a>، البند 8.
        </p>
      </Section>

      <Section id="paper" title="ملاحظات على الورقة المرجعية">
        <PaperNotes />
      </Section>

      <Section id="sources" title="المراجع">
        <SourcesList />
      </Section>

      <Section id="model" title="وثيقة النموذج">
        <details className="group rounded-panel border border-line bg-glass">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-5 py-3 font-medium">
            <span>
              المعادلات والمعاملات والمعايرة بالتفصيل (<Ltr mono>docs/model.md</Ltr>)
            </span>
            <span aria-hidden="true" className="text-ink-muted transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="border-t border-line px-5 py-5">
            <ModelDoc />
          </div>
        </details>
      </Section>
    </div>
  );
}
