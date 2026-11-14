import { BidiText, Button, Ltr, NumUnit } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import type { SimParams } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import { SPEEDS, useSimClock } from '../../store/simClock';
import { fmtParam, reagentShort } from '../designer/format';
import { FloatingPanel } from './FloatingPanel';
import type { ReactorRun } from './useReactorRun';

interface ControlPanelProps {
  experiment: Experiment;
  params: SimParams;
  run: ReactorRun;
  laser: boolean;
  onLaser: (on: boolean) => void;
  onSalt: () => void;
  className?: string;
}

/** "التحكم": the run's experiment and parameters, playback, aliquots and the interventions. */
export function ControlPanel({ experiment, params, run, laser, onLaser, onSalt, className }: ControlPanelProps) {
  const metal = METALS[experiment.metal];
  const running = useSimClock((s) => s.running);
  const speed = useSimClock((s) => s.speed);
  const setSpeed = useSimClock((s) => s.setSpeed);
  const atStart = useSimClock((s) => s.simTime <= run.startT);
  const atEnd = useSimClock((s) => s.simTime >= run.durationS);
  const started = useSimClock((s) => s.simTime >= 0);
  const ready = run.frames.length > 0;
  const playLabel = running ? 'إيقاف مؤقت' : atEnd ? 'انتهت التجربة' : atStart && !run.run ? 'ابدأ' : 'استئناف';
  const interval = formatNumber(toDisplay(experiment.aliquotInterval.value, 'min'), 0);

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
            <NumUnit value={formatNumber(toDisplay(run.durationS, 'min'), 0)} unit="min" />
          </dd>
        </dl>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              className="flex-1"
              onClick={run.togglePlay}
              aria-pressed={running}
              disabled={atEnd && !running}
            >
              {playLabel}
            </Button>
            <Button size="sm" onClick={run.reset} disabled={atStart && !run.run}>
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
                  onClick={() => setSpeed(s)}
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
          {run.computing ? (
            <p className="text-xs text-ink-muted" role="status">
              جارٍ حساب المحاكاة…
            </p>
          ) : null}
          {run.error ? (
            <p className="text-xs text-danger" role="alert">
              تعذّر تشغيل المحاكاة: <Ltr>{run.error}</Ltr>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              onClick={run.takeAliquot}
              disabled={!run.canTakeAliquot || !started}
              title={run.aliquots.length >= 12 ? 'امتلأ حامل القوارير' : undefined}
            >
              سحب عينة
            </Button>
            <Button size="sm" className="flex-1" onClick={onSalt} disabled={!ready || !started || run.computing}>
              إضافة ملح <Ltr>NaCl</Ltr>
            </Button>
          </div>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={run.autoAliquots}
              onChange={(e) => run.setAutoAliquots(e.target.checked)}
              className="h-4 w-4 accent-[rgb(var(--nf-accent))]"
            />
            سحب عينة تلقائياً كل <Ltr mono>{interval}</Ltr> دقائق
          </label>
          <Button size="sm" variant={laser ? 'primary' : 'secondary'} aria-pressed={laser} onClick={() => onLaser(!laser)}>
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#3dff5a] shadow-[0_0_6px_#3dff5a]" />
            {laser ? 'أطفئ مؤشر الليزر' : 'شغّل مؤشر الليزر الأخضر'}
          </Button>
        </div>
      </div>
    </FloatingPanel>
  );
}
