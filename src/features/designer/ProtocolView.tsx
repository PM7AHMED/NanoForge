import { BidiText, Ltr } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { Swatch } from './CalcPanel';
import type { ProtocolStep } from './protocol';

/** The protocol as a numbered list; each step shows what the model expects. */
export function ProtocolView({ steps, pending = false }: { steps: ProtocolStep[]; pending?: boolean }) {
  return (
    <ol className="flex flex-col gap-4">
      {steps.map((step, i) => (
        <li key={i} className="flex break-inside-avoid gap-3">
          <Ltr
            mono
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-accent/50 text-sm text-accent"
          >
            {formatNumber(i + 1, 0)}
          </Ltr>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="leading-relaxed text-ink">
              <BidiText>{step.text}</BidiText>
            </p>
            {step.caution ? (
              <p className="rounded-control border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-ink">
                <span className="font-semibold text-warn">تنبيه: </span>
                <BidiText>{step.caution}</BidiText>
              </p>
            ) : null}
            {step.expected.length > 0 || step.swatches ? (
              <div
                className={cx(
                  'flex flex-col gap-2 rounded-control border border-line bg-glass px-3 py-2.5 transition-opacity',
                  pending && 'opacity-60',
                )}
              >
                <p className="text-xs font-medium text-ink-muted">
                  المتوقَّع <span className="text-ink-faint">({MODEL_LABELS_AR.empirical})</span>
                </p>
                {step.expected.length > 0 ? (
                  <ul className="flex flex-col gap-1 text-sm text-ink">
                    {step.expected.map((line, j) => (
                      <li key={j}>
                        <BidiText>{line}</BidiText>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {step.swatches ? (
                  <figure className="flex flex-col gap-1.5">
                    <figcaption className="text-xs text-ink-muted">{step.swatches.caption}</figcaption>
                    <ul className="flex flex-wrap gap-x-3 gap-y-2">
                      {step.swatches.items.map((s, j) => (
                        <li key={j} className="flex flex-col items-center gap-1">
                          <Swatch hex={s.hex} size="sm" label={`${s.label} ${s.hex}`} />
                          <span className="text-[0.7rem] text-ink-muted">
                            <BidiText>{s.label}</BidiText>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </figure>
                ) : null}
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
