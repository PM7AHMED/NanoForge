import { BidiText, Ltr, NumUnit } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { Stoichiometry } from '../../engine/analysis';
import type { OutcomePreview } from '../../engine/synthesis';
import { formatNumber } from '../../lib/units';
import type { Design } from '../../store/design';
import { fmtMin } from './format';
import type { ProtocolStep } from './protocol';
import { ProtocolView } from './ProtocolView';
import { QuantitiesTab } from './QuantitiesTab';
import { SafetySheet } from './SafetySheet';
import { STATUS_AR } from './warnings';

interface PrintSheetProps {
  experiment: Experiment;
  design: Design;
  stoich: Stoichiometry;
  preview: OutcomePreview | null;
  steps: ProtocolStep[];
  studentName: string;
  date: string;
}

/**
 * The A4 handout printed by window.print(). Hidden on screen; the print
 * stylesheet (index.css) switches the colour tokens to black on white.
 */
export function PrintSheet({ experiment, design, stoich, preview, steps, studentName, date }: PrintSheetProps) {
  const metal = METALS[experiment.metal];
  const f = preview?.final;
  return (
    <article className="hidden text-[11pt] leading-relaxed print:block">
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

      <section className="mb-5 break-inside-avoid">
        <h2 className="mb-2 text-base font-semibold">الكميات</h2>
        <QuantitiesTab experiment={experiment} design={design} stoich={stoich} onStockVolumeChange={() => {}} readOnly />
      </section>

      {f ? (
        <section className="mb-5 break-inside-avoid">
          <h2 className="mb-2 text-base font-semibold">
            <BidiText>{`النتيجة المتوقعة بعد ${fmtMin(f.t)}`}</BidiText>
          </h2>
          <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-ink-muted">القطر الوسيط d</dt>
              <dd>
                <NumUnit value={formatNumber(f.dMedian, 1)} unit="nm" />
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">σg</dt>
              <dd>
                <NumUnit value={formatNumber(f.sigmaG, 2)} />
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">λmax</dt>
              <dd>{f.lambdaMax === null ? 'لا قمة' : <NumUnit value={formatNumber(f.lambdaMax, 0)} unit="nm" />}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">FWHM</dt>
              <dd>{f.fwhm === null ? '—' : <NumUnit value={formatNumber(f.fwhm, 0)} unit="nm" />}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-ink-muted">الحالة</dt>
              <dd>{STATUS_AR[f.status]}</dd>
            </div>
          </dl>
          <p className="mt-1 text-xs text-ink-muted">{MODEL_LABELS_AR.empirical}.</p>
        </section>
      ) : null}

      <section className="mb-5">
        <h2 className="mb-1 text-base font-semibold">البروتوكول</h2>
        <ProtocolView steps={steps} expandAll />
      </section>

      <section className="break-before-page">
        <h2 className="mb-2 text-base font-semibold">ورقة السلامة</h2>
        <SafetySheet experiment={experiment} />
      </section>
    </article>
  );
}
