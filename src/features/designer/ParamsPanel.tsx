import type { ReactNode } from 'react';
import { ApproxBadge, BidiText, GlassPanel, Ltr, ParamSlider } from '../../components/ui';
import { EXPERIMENT_IDS, EXPERIMENTS, type Experiment, type ExperimentId, type ReagentStep } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import type { Param } from '../../data/types';
import type { ReagentAmount } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { fromDisplay, toDisplay, toDisplayDelta } from '../../lib/units';
import type { Design } from '../../store/design';
import { reagentShort } from './format';

/** A ParamSlider bound to an internal-unit value and a data-file Param. */
function ParamControl({
  label,
  param,
  value,
  onChange,
}: {
  label: ReactNode;
  param: Param;
  value: number;
  onChange: (internal: number) => void;
}) {
  const u = param.displayUnit;
  return (
    <ParamSlider
      label={label}
      value={toDisplay(value, u)}
      min={toDisplay(param.min, u)}
      max={toDisplay(param.max, u)}
      step={toDisplayDelta(param.step, u)}
      unit={u}
      isApproximate={param.isApproximate}
      onChange={(v) => onChange(fromDisplay(v, u))}
    />
  );
}

function ExperimentPicker({ current, onSelect }: { current: ExperimentId; onSelect: (id: ExperimentId) => void }) {
  return (
    <div role="radiogroup" aria-label="اختيار التجربة" className="grid grid-cols-3 gap-2">
      {EXPERIMENT_IDS.map((id) => {
        const exp = EXPERIMENTS[id];
        const metal = METALS[exp.metal];
        const active = id === current;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            data-metal={metal.id}
            onClick={() => onSelect(id)}
            className={cx(
              'flex min-h-[4.5rem] flex-col items-start justify-between gap-1 rounded-control border p-2.5 text-start transition-colors',
              active
                ? 'border-accent/70 bg-accent/10'
                : 'border-line bg-glass hover:border-accent/40 hover:bg-glass-strong',
            )}
          >
            <Ltr mono className="text-xl font-medium leading-none text-accent">
              {metal.symbol}
            </Ltr>
            <span className={cx('text-sm', active ? 'font-semibold text-ink' : 'text-ink-muted')}>
              {metal.nameAr}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-4">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function ReagentHeading({ step }: { step: ReagentStep }) {
  const r = REAGENTS[step.reagentId];
  return (
    <div className="flex flex-col gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="text-ink">{r.nameAr}</span>
        <Ltr className="text-accent">{r.formula}</Ltr>
      </p>
      {step.noteAr ? (
        <p className="text-xs leading-relaxed text-ink-faint">
          <BidiText>{step.noteAr}</BidiText>
        </p>
      ) : null}
    </div>
  );
}

function ReagentControls({
  step,
  amount,
  onChange,
}: {
  step: ReagentStep;
  amount: ReagentAmount;
  onChange: (next: ReagentAmount) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ReagentHeading step={step} />
      <ParamControl
        label="التركيز"
        param={step.concentration}
        value={amount.concentration}
        onChange={(concentration) => onChange({ ...amount, concentration })}
      />
      <ParamControl
        label="الحجم"
        param={step.volume}
        value={amount.volume}
        onChange={(volume) => onChange({ ...amount, volume })}
      />
    </div>
  );
}

const isReducer = (s: ReagentStep) => s.role === 'reducer' || s.role === 'reducer-stabilizer';

interface ParamsPanelProps {
  experiment: Experiment;
  design: Design;
  onChange: (design: Design) => void;
  onSelectExperiment: (id: ExperimentId) => void;
  footer?: ReactNode;
}

/** Right panel: experiment selection and every parameter, grouped by role. */
export function ParamsPanel({ experiment, design, onChange, onSelectExperiment, footer }: ParamsPanelProps) {
  const amount = (step: ReagentStep) => design.reagents[step.reagentId] as ReagentAmount;
  const setAmount = (step: ReagentStep, next: ReagentAmount) =>
    onChange({ ...design, reagents: { ...design.reagents, [step.reagentId]: next } });

  const precursor = experiment.steps.filter((s) => s.role === 'precursor');
  const reducers = experiment.steps.filter(isReducer);
  const cappers = experiment.steps.filter((s) => s.role === 'stabilizer');
  const dualRole = experiment.steps.find((s) => s.role === 'reducer-stabilizer');
  const timed = experiment.steps.filter((s) => s.additionTime);

  return (
    <GlassPanel as="section" aria-labelledby="params-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h2 id="params-heading" className="text-lg font-semibold">
          التجربة والمتغيّرات
        </h2>
        <ExperimentPicker current={experiment.id} onSelect={onSelectExperiment} />
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <BidiText>{experiment.methodAr}</BidiText>
          {experiment.isApproximate ? <ApproxBadge /> : null}
        </p>
      </div>

      <Group title="المادة الأولية (Precursor)">
        {precursor.map((s) => (
          <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
        ))}
      </Group>

      <Group title={dualRole ? 'المختزِل (Reductant) والعامل المُغلِّف' : 'المختزِل (Reductant)'}>
        {reducers.map((s) => (
          <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
        ))}
      </Group>

      <Group title="العامل المُغلِّف (Capping agent)">
        {cappers.length > 0 ? (
          cappers.map((s) => (
            <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
          ))
        ) : dualRole ? (
          <p className="text-sm leading-relaxed text-ink-muted">
            <BidiText>السترات نفسها تُغلّف الجسيمات وتثبّتها، فلا يُضاف عامل آخر.</BidiText>
          </p>
        ) : null}
      </Group>

      <Group title="الظروف">
        <ParamControl
          label="درجة الحرارة"
          param={experiment.temperature}
          value={design.temperatureK}
          onChange={(temperatureK) => onChange({ ...design, temperatureK })}
        />
        {timed.map((s) => (
          <ParamControl
            key={s.reagentId}
            label={`زمن إضافة ${reagentShort(s.reagentId)}`}
            param={s.additionTime as Param}
            value={amount(s).additionTime}
            onChange={(additionTime) => setAmount(s, { ...amount(s), additionTime })}
          />
        ))}
        {experiment.stirring ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-ink-muted">التحريك</span>
            <span className="flex items-center gap-2 text-ink">
              <BidiText>تحريك مغناطيسي (Magnetic stirring)</BidiText>
              {experiment.stirring.isApproximate ? <ApproxBadge /> : null}
            </span>
          </div>
        ) : null}
      </Group>

      {footer}
    </GlassPanel>
  );
}
