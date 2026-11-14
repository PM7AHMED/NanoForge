import { useId, useState, type ReactNode } from 'react';
import { ApproxBadge, BidiText, Ltr, ParamSlider, Tooltip } from '../../components/ui';
import { EXPERIMENT_IDS, EXPERIMENTS, type Experiment, type ExperimentId, type ReagentStep } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import type { Param } from '../../data/types';
import type { ReagentAmount } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { fromDisplay, toDisplay, toDisplayDelta } from '../../lib/units';
import type { Design } from '../../store/design';
import { fmtParam, reagentShort } from './format';

/** A compact ParamSlider bound to an internal-unit value and a data-file Param. */
function ParamControl({
  label,
  param,
  value,
  onChange,
}: {
  label: string;
  param: Param;
  value: number;
  onChange: (internal: number) => void;
}) {
  const u = param.displayUnit;
  return (
    <ParamSlider
      compact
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

/** Ag / Au / Pt segmented control. */
export function ExperimentSwitch({ current, onSelect }: { current: ExperimentId; onSelect: (id: ExperimentId) => void }) {
  return (
    <div role="radiogroup" aria-label="التجربة" className="inline-flex rounded-control bg-glass p-1">
      {EXPERIMENT_IDS.map((id) => {
        const metal = METALS[EXPERIMENTS[id].metal];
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
              'flex min-h-9 items-center gap-2 rounded-[8px] px-3 text-sm transition-colors',
              active ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted hover:text-ink',
            )}
          >
            <Ltr mono className={cx('text-base', active ? 'text-accent' : '')}>
              {metal.symbol}
            </Ltr>
            <span>{metal.nameAr}</span>
          </button>
        );
      })}
    </div>
  );
}

type GroupId = 'precursor' | 'reducer' | 'capping' | 'conditions';

function Group({
  id,
  title,
  hint,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-white/[0.06] last:border-b-0">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          title={hint}
          onClick={onToggle}
          className="flex min-h-12 w-full items-center gap-3 py-2 text-start"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cx('text-base', open ? 'font-semibold text-ink' : 'text-ink')}>{title}</span>
            {open ? null : (
              <span className="truncate text-xs text-ink-muted">
                <BidiText>{summary}</BidiText>
              </span>
            )}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={cx('h-4 w-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h3>
      {open ? (
        <div id={id} className="flex flex-col gap-4 pb-4">
          {children}
        </div>
      ) : null}
    </section>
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
  const r = REAGENTS[step.reagentId];
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-baseline gap-2 text-sm">
        <span className="text-ink">{r.nameAr}</span>
        <BidiText className="text-accent">{reagentShort(step.reagentId)}</BidiText>
        {step.noteAr ? (
          <Tooltip content={<BidiText>{step.noteAr}</BidiText>}>
            <span aria-label="ملاحظة" className="text-xs text-info">
              ⓘ
            </span>
          </Tooltip>
        ) : null}
      </p>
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

interface ParamsSidebarProps {
  experiment: Experiment;
  design: Design;
  onChange: (design: Design) => void;
  className?: string;
}

/** "المتغيرات": accordion groups, one open at a time. The body is the sidebar's only scroll area. */
export function ParamsSidebar({ experiment, design, onChange, className }: ParamsSidebarProps) {
  const baseId = useId();
  const [open, setOpen] = useState<GroupId>('precursor');
  const amount = (step: ReagentStep) => design.reagents[step.reagentId] as ReagentAmount;
  const setAmount = (step: ReagentStep, next: ReagentAmount) =>
    onChange({ ...design, reagents: { ...design.reagents, [step.reagentId]: next } });
  const summaryOf = (steps: ReagentStep[]) =>
    steps
      .map((s) => `${reagentShort(s.reagentId)} ${fmtParam(amount(s).concentration, s.concentration)} · ${fmtParam(amount(s).volume, s.volume)}`)
      .join('، ');

  const precursor = experiment.steps.filter((s) => s.role === 'precursor');
  const reducers = experiment.steps.filter(isReducer);
  const cappers = experiment.steps.filter((s) => s.role === 'stabilizer');
  const dualRole = experiment.steps.find((s) => s.role === 'reducer-stabilizer');
  const timed = experiment.steps.filter((s) => s.additionTime);

  const group = (id: GroupId) => ({
    id: `${baseId}-${id}`,
    open: open === id,
    onToggle: () => setOpen(id),
  });

  return (
    <aside
      aria-labelledby={`${baseId}-h`}
      className={cx('flex min-h-0 flex-col rounded-panel border border-line bg-glass shadow-panel', className)}
    >
      <div className="flex flex-col gap-1 px-4 pb-2 pt-4">
        <h2 id={`${baseId}-h`} className="text-base font-semibold">
          المتغيرات
        </h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          <BidiText>{experiment.methodAr}</BidiText>
          {experiment.isApproximate ? <ApproxBadge compact className="ms-2 align-middle" /> : null}
        </p>
      </div>
      <div className="nf-scroll min-h-0 flex-1 px-4">
        <Group {...group('precursor')} title="المادة الأولية" hint={'Precursor'} summary={summaryOf(precursor)}>
          {precursor.map((s) => (
            <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
          ))}
        </Group>
        <Group
          {...group('reducer')}
          title={dualRole ? 'المختزِل والمُغلِّف' : 'المختزِل'}
          hint="Reductant"
          summary={summaryOf(reducers)}
        >
          {reducers.map((s) => (
            <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
          ))}
        </Group>
        <Group
          {...group('capping')}
          title="العامل المُغلِّف"
          hint="Capping agent"
          summary={cappers.length > 0 ? summaryOf(cappers) : 'السترات نفسها'}
        >
          {cappers.length > 0 ? (
            cappers.map((s) => (
              <ReagentControls key={s.reagentId} step={s} amount={amount(s)} onChange={(a) => setAmount(s, a)} />
            ))
          ) : dualRole ? (
            <p className="text-sm leading-relaxed text-ink-muted">السترات نفسها تُغلّف الجسيمات وتثبّتها، فلا يُضاف عامل آخر.</p>
          ) : null}
        </Group>
        <Group
          {...group('conditions')}
          title="الظروف"
          hint="Conditions"
          summary={[
            fmtParam(design.temperatureK, experiment.temperature),
            ...timed.map((s) =>
              amount(s).additionTime > 0 ? fmtParam(amount(s).additionTime, s.additionTime as Param) : 'دفعة واحدة',
            ),
          ].join(' · ')}
        >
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
            <p className="flex items-center justify-between gap-2 text-sm">
              <span className="text-ink-muted">التحريك</span>
              <span className="flex items-center gap-2 text-ink">
                مغناطيسي
                {experiment.stirring.isApproximate ? <ApproxBadge compact /> : null}
              </span>
            </p>
          ) : null}
        </Group>
      </div>
    </aside>
  );
}
