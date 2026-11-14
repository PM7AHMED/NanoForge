import { BidiText, Ltr } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { REAGENTS } from '../../data/reagents';
import { PPE, WASTE } from '../../data/safety';

function Source({ text }: { text: string }) {
  return (
    <p className="text-xs leading-relaxed text-ink-faint">
      المصدر: <BidiText>{text}</BidiText>
    </p>
  );
}

/** PPE, the hazards of every reagent used, and waste handling. */
export function SafetySheet({ experiment }: { experiment: Experiment }) {
  const waste = WASTE[experiment.metal];
  const ppeSources = [...new Set(PPE.map((p) => p.source))];
  return (
    <div className="flex flex-col gap-6">
      <section className="flex break-inside-avoid flex-col gap-2">
        <h3 className="text-base font-semibold">معدّات الوقاية الشخصية (PPE)</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {PPE.map((p) => (
            <li key={p.value} className="flex items-center gap-2 rounded-control border border-line bg-glass px-3 py-2 text-sm">
              <span aria-hidden="true" className="text-ok">
                ✓
              </span>
              <BidiText>{p.value}</BidiText>
            </li>
          ))}
        </ul>
        {ppeSources.map((s) => (
          <Source key={s} text={s} />
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">مخاطر المواد المستعملة</h3>
        <ul className="flex flex-col gap-2">
          {experiment.steps.map((step) => {
            const r = REAGENTS[step.reagentId];
            return (
              <li key={step.reagentId} className="flex break-inside-avoid flex-col gap-1 rounded-control border border-line px-3 py-2.5">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
                  <span>{r.nameAr}</span>
                  <Ltr className="font-normal text-accent">{r.formula}</Ltr>
                </p>
                <p className="text-sm leading-relaxed text-ink">
                  <BidiText>{r.hazard.value}</BidiText>
                </p>
                <Source text={r.hazard.source} />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex break-inside-avoid flex-col gap-2">
        <h3 className="text-base font-semibold">التخلّص من النفايات</h3>
        <p className="text-sm leading-relaxed text-ink">
          <BidiText>{waste.value}</BidiText>
        </p>
        <Source text={waste.source} />
      </section>
    </div>
  );
}
