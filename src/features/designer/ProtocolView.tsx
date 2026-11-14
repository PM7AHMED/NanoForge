import { useId, useState } from 'react';
import { BidiText, Ltr } from '../../components/ui';
import { cx } from '../../lib/cx';
import { formatNumber, toDisplay } from '../../lib/units';
import type { ProtocolStep, Vial } from './protocol';
import { Qty } from './QuantitiesTab';

function CautionIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={cx('h-4 w-4 shrink-0 text-warn', className)} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M10 2.8 18 16.5H2L10 2.8Z" strokeLinejoin="round" />
      <path d="M10 8v4M10 14.2v.1" strokeLinecap="round" />
    </svg>
  );
}

/** A cuvette on a light chip, so pale aliquots stay visible on the dark page. */
function VialChip({ vial }: { vial: Vial }) {
  return (
    <li className="flex flex-col items-center gap-1">
      <span className="nf-swatch flex h-14 w-10 items-end justify-center rounded-control bg-[#eef1f5] p-1.5">
        <span
          className="nf-swatch block h-9 w-5 rounded-[3px] border border-black/15"
          style={{ backgroundColor: vial.hex }}
          role="img"
          aria-label={`عيّنة ${formatNumber(toDisplay(vial.t, 'min'), 0)} min، ${vial.hex}`}
        />
      </span>
      <Ltr mono className="text-xs text-ink-muted">
        {formatNumber(toDisplay(vial.t, 'min'), 0)} min
      </Ltr>
      <Ltr mono className="text-xs text-ink">
        {vial.lambdaMax === null ? '—' : `${formatNumber(vial.lambdaMax, 0)} nm`}
      </Ltr>
    </li>
  );
}

function StepBody({ step }: { step: ProtocolStep }) {
  return (
    <div className="flex max-w-[65ch] flex-col gap-2 pb-1 text-sm leading-relaxed">
      {step.detail ? (
        <p className="text-ink-muted">
          <BidiText>{step.detail}</BidiText>
        </p>
      ) : null}
      {step.caution ? (
        <p className="flex items-start gap-2 text-warn">
          <CautionIcon className="mt-1" />
          <BidiText>{step.caution}</BidiText>
        </p>
      ) : null}
      {step.expected.length > 0 ? (
        <div className="flex flex-col gap-0.5">
          <p className="text-xs text-ink-muted">المتوقَّع</p>
          {step.expected.map((line, i) => (
            <p key={i} className="text-ink">
              <BidiText>{line}</BidiText>
            </p>
          ))}
        </div>
      ) : null}
      {step.vials ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-ink-muted">العيّنات المخفَّفة و λmax</p>
          <ul dir="ltr" className="flex flex-wrap justify-end gap-3">
            {step.vials.map((v) => (
              <VialChip key={v.t} vial={v} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

interface ProtocolViewProps {
  steps: ProtocolStep[];
  pending?: boolean;
  /** Every step open and not clickable (printed sheet). */
  expandAll?: boolean;
}

/** Vertical stepper: one short line per step; a click opens its details and expected result. */
export function ProtocolView({ steps, pending = false, expandAll = false }: ProtocolViewProps) {
  const [open, setOpen] = useState<number | null>(0);
  const baseId = useId();
  return (
    <div className={cx('grid gap-x-8 transition-opacity', !expandAll && 'xl:grid-cols-2', pending && 'opacity-70')}>
    <ol className="flex min-w-0 flex-col">
      {steps.map((step, i) => {
        const isOpen = expandAll || open === i;
        const panelId = `${baseId}-${i}`;
        const header = (
          <>
            <Ltr
              mono
              className={cx(
                'z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm',
                isOpen ? 'border-accent bg-accent text-bg' : 'border-line bg-bg-raised text-ink-muted',
              )}
            >
              {formatNumber(i + 1, 0)}
            </Ltr>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-base text-ink">
                <BidiText>{step.title}</BidiText>
              </span>
              {step.chips.map((c, j) => (
                <span key={j} className="rounded-full bg-glass-strong px-2 py-0.5 text-sm">
                  <Qty text={c} />
                </span>
              ))}
            </span>
            {step.caution ? <CautionIcon /> : null}
            {expandAll ? null : (
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className={cx('h-4 w-4 shrink-0 text-ink-muted transition-transform', isOpen && 'rotate-180')}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </>
        );
        return (
          <li key={i} className="relative flex break-inside-avoid flex-col">
            {i < steps.length - 1 ? (
              <span aria-hidden="true" className="absolute bottom-0 start-[0.8125rem] top-4 w-px bg-line" />
            ) : null}
            {expandAll ? (
              <div className="flex items-center gap-3 py-2">{header}</div>
            ) : (
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex min-h-11 items-center gap-3 rounded-control py-2 text-start transition-colors hover:bg-glass"
              >
                {header}
              </button>
            )}
            {isOpen ? (
              // Wide screens show the open step in the side column instead.
              <div id={panelId} className={cx('ps-10', !expandAll && 'xl:hidden')}>
                <StepBody step={step} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
    {expandAll ? null : (
      <div className="hidden min-w-0 xl:block">
        {open !== null && steps[open] ? (
          <div className="flex flex-col gap-3 border-s border-line ps-8 pt-2">
            <p className="text-base font-semibold text-ink">
              <BidiText>{(steps[open] as ProtocolStep).title}</BidiText>
            </p>
            <StepBody step={steps[open] as ProtocolStep} />
          </div>
        ) : (
          <p className="border-s border-line ps-8 pt-2 text-sm text-ink-muted">اختر خطوة لعرض تفاصيلها.</p>
        )}
      </div>
    )}
    </div>
  );
}
