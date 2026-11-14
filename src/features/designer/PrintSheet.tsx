import { BidiText, Ltr } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { Stoichiometry } from '../../engine/analysis';
import type { Design } from '../../store/design';
import { fmtMg, fmtMl, fmtMm, fmtParam, fmtRatio, fmtUmol } from './format';
import type { ProtocolStep } from './protocol';
import { ProtocolView } from './ProtocolView';
import { SafetySheet } from './SafetySheet';

interface PrintSheetProps {
  experiment: Experiment;
  design: Design;
  stoich: Stoichiometry;
  steps: ProtocolStep[];
  studentName: string;
  date: string;
}

const cell = 'border border-line px-2 py-1 text-start align-top';

/**
 * The A4 handout printed by window.print(). Hidden on screen; the print
 * stylesheet (index.css) switches the colour tokens to black on white.
 */
export function PrintSheet({ experiment, design, stoich, steps, studentName, date }: PrintSheetProps) {
  const metal = METALS[experiment.metal];
  return (
    <article className="hidden text-[11pt] leading-relaxed print:block" aria-hidden="true">
      <header className="mb-4 flex items-start justify-between gap-4 border-b border-line pb-3">
        <div>
          <Ltr className="text-xl font-bold">NanoForge</Ltr>
          <p className="text-sm text-ink-muted">المختبر الافتراضي للجسيمات النانوية · مقرر تقنية النانو</p>
          <h1 className="mt-1 text-lg font-semibold">
            تحضير جسيمات {metal.nameAr} النانوية: <BidiText>{experiment.methodAr}</BidiText>
          </h1>
        </div>
        <dl className="grid shrink-0 grid-cols-[auto_12rem] gap-x-2 gap-y-2 text-sm">
          <dt className="text-ink-muted">اسم الطالب:</dt>
          <dd className="border-b border-dotted border-ink-muted">{studentName || ' '}</dd>
          <dt className="text-ink-muted">التاريخ:</dt>
          <dd>
            <Ltr mono>{date}</Ltr>
          </dd>
        </dl>
      </header>

      <section className="mb-4 break-inside-avoid">
        <h2 className="mb-2 text-base font-semibold">الكميات</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cell}>المادة</th>
              <th className={cell}>التركيز</th>
              <th className={cell}>الحجم المستعمل</th>
              <th className={cell}>المول</th>
              <th className={cell}>
                الكتلة لمحلول أم حجمه <Ltr mono>{fmtMl(design.stockVolumeL)}</Ltr>
              </th>
            </tr>
          </thead>
          <tbody>
            {experiment.steps.map((step) => {
              const a = design.reagents[step.reagentId];
              const stock = stoich.stocks.find((s) => s.reagentId === step.reagentId);
              const moles = stoich.moles.find((m) => m.reagentId === step.reagentId);
              if (!a || !stock || !moles) return null;
              return (
                <tr key={step.reagentId}>
                  <td className={cell}>
                    {REAGENTS[step.reagentId].nameAr} <Ltr>{REAGENTS[step.reagentId].formula}</Ltr>
                  </td>
                  <td className={cell}>
                    <Ltr mono>{fmtParam(a.concentration, step.concentration)}</Ltr>
                  </td>
                  <td className={cell}>
                    <Ltr mono>{fmtParam(a.volume, step.volume)}</Ltr>
                  </td>
                  <td className={cell}>
                    <Ltr mono>{fmtUmol(moles.moles)}</Ltr>
                  </td>
                  <td className={cell}>
                    <Ltr mono>{fmtMg(stock.massMg)}</Ltr>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <dl className="mt-2 grid grid-cols-3 gap-x-4 gap-y-1 text-sm">
          {[
            ['درجة الحرارة', fmtParam(design.temperatureK, experiment.temperature)],
            ['المختزِل ÷ المعدن', `${fmtRatio(stoich.reducerToMetal)} mol/mol`],
            ['المُغلِّف ÷ المعدن', `${fmtRatio(stoich.stabilizerToMetal)} mol/mol`],
            ...(stoich.electrons ? [['مكافئات الإلكترونات', fmtRatio(stoich.electrons.ratio)]] : []),
            ['الحجم النهائي', fmtMl(stoich.finalVolume)],
            [`تركيز ${metal.symbol} النهائي`, fmtMm(stoich.finalMetalConcentration)],
            [`كتلة ${metal.nameAr} النظرية`, fmtMg(stoich.theoreticalMetalMassMg)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2 border-b border-line py-0.5">
              <dt className="text-ink-muted">
                <BidiText>{label as string}</BidiText>
              </dt>
              <dd>
                <Ltr mono>{value}</Ltr>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mb-4">
        <h2 className="mb-2 text-base font-semibold">البروتوكول</h2>
        <ProtocolView steps={steps} />
        <p className="mt-2 text-xs text-ink-muted">النتائج المتوقعة من {MODEL_LABELS_AR.empirical}.</p>
      </section>

      <section className="break-before-page">
        <h2 className="mb-2 text-base font-semibold">ورقة السلامة</h2>
        <SafetySheet experiment={experiment} />
      </section>
    </article>
  );
}
