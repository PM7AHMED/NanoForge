import { Button, Ltr } from '../../components/ui';
import { formatNumber } from '../../lib/units';
import type { Aliquot } from '../../store/runStore';
import { fmtClock } from './runModel';

interface AliquotMenuProps {
  aliquot: Aliquot;
  onInspect: (kind: 'uvvis' | 'tem') => void;
  onClose: () => void;
}

/** What to do with a vial from the rack: measure it with UV-Vis or look at it with TEM. */
export function AliquotMenu({ aliquot, onInspect, onClose }: AliquotMenuProps) {
  return (
    <div
      dir="rtl"
      role="dialog"
      aria-label={`عيّنة عند ${fmtClock(aliquot.t)}`}
      className="pointer-events-auto flex w-56 flex-col gap-2 rounded-control border border-line bg-bg-raised/95 p-3 text-start shadow-panel backdrop-blur-glass"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <span className="h-5 w-5 shrink-0 rounded border border-white/20" style={{ backgroundColor: aliquot.vialHex }} aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">
          عيّنة عند <Ltr mono>t = {fmtClock(aliquot.t)}</Ltr>
        </p>
        <button
          type="button"
          onClick={onClose}
          className="ms-auto flex h-7 w-7 items-center justify-center rounded-control text-ink-muted hover:bg-glass-strong hover:text-ink"
          aria-label="إغلاق"
        >
          ×
        </button>
      </div>
      <p className="text-xs text-ink-muted">
        مخفّفة <Ltr mono>×{formatNumber(aliquot.dilutionFactor, 0)}</Ltr>، مسار <Ltr mono>1 cm</Ltr>
      </p>
      <Button size="sm" variant="primary" onClick={() => onInspect('uvvis')}>
        افحص بـ <Ltr>UV-Vis</Ltr>
      </Button>
      <Button size="sm" onClick={() => onInspect('tem')}>
        افحص بـ <Ltr>TEM</Ltr>
      </Button>
    </div>
  );
}
