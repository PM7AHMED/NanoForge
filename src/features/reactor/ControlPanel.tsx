import { BidiText, Button, Ltr, NumUnit } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import type { SimParams } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { fmtParam, reagentShort } from '../designer/format';
import { FloatingPanel } from './FloatingPanel';
import { SPEEDS, type Speed } from './reactorSetup';

/** Shown on the buttons that the simulation will drive. */
const LATER = 'يعمل هذا الزر عند ربط المفاعل بالمحاكاة';

interface ControlPanelProps {
  experiment: Experiment;
  params: SimParams;
  running: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  speed: Speed;
  onSpeed: (s: Speed) => void;
  className?: string;
}

/** "التحكم": the run's experiment and parameters, playback and the two interventions. */
export function ControlPanel({ experiment, params, running, onToggleRun, onReset, speed, onSpeed, className }: ControlPanelProps) {
  const metal = METALS[experiment.metal];
  return (
    <FloatingPanel title="التحكم" className={className}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <p className="flex items-baseline gap-2 text-base font-semibold">
            <Ltr mono className="text-accent">
              {metal.symbol}
            </Ltr>
            <span>{metal.nameAr}</span>
          </p>
          <p className="text-sm text-ink-muted">
            <BidiText>{experiment.methodAr}</BidiText>
          </p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          {experiment.steps.map((step) => {
            const a = params.reagents[step.reagentId];
            if (!a) return null;
            return (
              <div key={step.reagentId} className="contents">
                <dt className="text-ink-muted">
                  <BidiText>{reagentShort(step.reagentId)}</BidiText>
                </dt>
                <dd className="flex flex-wrap gap-x-2 text-ink">
                  <NumUnit value={formatNumber(toDisplay(a.volume, 'mL'), 2)} unit="mL" />
                  <span className="text-ink-faint">·</span>
                  <Ltr mono>{fmtParam(a.concentration, step.concentration)}</Ltr>
                  {step.additionTime && a.additionTime > 0 ? (
                    <>
                      <span className="text-ink-faint">·</span>
                      <span className="text-ink-muted">
                        خلال <Ltr mono>{fmtParam(a.additionTime, step.additionTime)}</Ltr>
                      </span>
                    </>
                  ) : null}
                </dd>
              </div>
            );
          })}
          <dt className="text-ink-muted">الحرارة</dt>
          <dd>
            <NumUnit value={formatNumber(toDisplay(params.temperatureK, '°C'), 0)} unit="°C" />
          </dd>
          <dt className="text-ink-muted">المدة</dt>
          <dd>
            <NumUnit value={formatNumber(toDisplay(params.durationS, 'min'), 0)} unit="min" />
          </dd>
        </dl>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button variant="primary" size="sm" className="flex-1" onClick={onToggleRun} aria-pressed={running}>
              {running ? 'إيقاف مؤقت' : 'ابدأ'}
            </Button>
            <Button size="sm" onClick={onReset}>
              إعادة الضبط
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-ink-muted">سرعة المحاكاة</span>
            <div role="radiogroup" aria-label="سرعة المحاكاة" dir="ltr" className="inline-flex flex-1 rounded-control bg-glass p-1">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={speed === s}
                  onClick={() => onSpeed(s)}
                  className={cx(
                    'nf-num min-h-8 flex-1 rounded-[8px] text-sm transition-colors',
                    speed === s ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  ×{s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2 border-t border-line pt-3">
          <Button size="sm" className="flex-1" disabled title={LATER}>
            سحب عينة
          </Button>
          <Button size="sm" className="flex-1" disabled title={LATER}>
            إضافة ملح <Ltr>NaCl</Ltr>
          </Button>
        </div>
      </div>
    </FloatingPanel>
  );
}
