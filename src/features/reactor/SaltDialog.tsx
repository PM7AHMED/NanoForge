import { useEffect, useId, useRef, useState } from 'react';
import { Button, Ltr } from '../../components/ui';
import { COLLOID_STABILITY } from '../../data/synthesis';
import { formatNumber, fromDisplay, toDisplay } from '../../lib/units';

/** Highest final NaCl concentration offered, mM (control limit, not a literature value). */
const MAX_MM = 200;
const STEP_MM = 5;

interface SaltDialogProps {
  open: boolean;
  /** NaCl already in the colloid, mol/L. */
  currentMolPerL: number;
  onClose: () => void;
  /** Final NaCl concentration in the colloid, mol/L. */
  onAdd: (finalMolPerL: number) => void;
}

/** Asks for the final NaCl concentration in the colloid (mM) and adds it at the current moment. */
export function SaltDialog({ open, currentMolPerL, onClose, onAdd }: SaltDialogProps) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const minMm = Math.ceil(toDisplay(currentMolPerL, 'mM') / STEP_MM) * STEP_MM + STEP_MM;
  const [mm, setMm] = useState(50);
  const threshold = toDisplay(COLLOID_STABILITY.naclThreshold.value, 'mM');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setMm((v) => Math.min(MAX_MM, Math.max(minMm, v)));
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open, minMm]);

  const value = Math.min(MAX_MM, Math.max(minMm, mm));
  const above = value > threshold;
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-h`}
      onClose={onClose}
      className="w-[min(26rem,calc(100vw-2rem))] rounded-panel border border-line bg-bg-raised p-5 text-ink shadow-panel backdrop:bg-black/60"
    >
      <form
        method="dialog"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(fromDisplay(value, 'mM'));
          onClose();
        }}
      >
        <h2 id={`${id}-h`} className="text-xl font-semibold">
          إضافة ملح <Ltr>NaCl</Ltr>
        </h2>
        <p className="max-w-[65ch] text-sm leading-relaxed text-ink-muted">
          يُضاف الملح الآن، ثم تُعاد المحاكاة من هذه اللحظة. فوق نحو <Ltr mono>{formatNumber(threshold, 0)} mM</Ltr> يُضعف الملح
          تثبيت الجسيمات فتتكتّل ويتغيّر اللون، ثم يترسّب المعدن في القاع.
        </p>
        <label className="flex flex-col gap-2 text-sm">
          <span className="flex items-baseline justify-between">
            <span className="text-ink-muted">التركيز النهائي في الدورق</span>
            <Ltr mono className="text-base text-ink">
              {formatNumber(value, 0)}
              <span className="ms-1 text-sm text-ink-muted">mM</span>
            </Ltr>
          </span>
          <input
            type="range"
            dir="ltr"
            min={minMm}
            max={MAX_MM}
            step={STEP_MM}
            value={value}
            onChange={(e) => setMm(Number(e.target.value))}
            className="w-full accent-[rgb(var(--nf-accent))]"
          />
        </label>
        <p className={above ? 'text-xs text-warn' : 'text-xs text-ink-muted'}>
          {above ? 'فوق عتبة التكتّل: سيتكتّل الغروي.' : 'تحت عتبة التكتّل: يبقى الغروي مستقراً.'}
          {currentMolPerL > 0 ? (
            <>
              {' '}
              في الدورق الآن <Ltr mono>{formatNumber(toDisplay(currentMolPerL, 'mM'), 1)} mM</Ltr>.
            </>
          ) : null}
        </p>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button size="sm" variant="primary" type="submit" disabled={minMm > MAX_MM}>
            أضف الملح
          </Button>
        </div>
      </form>
    </dialog>
  );
}
