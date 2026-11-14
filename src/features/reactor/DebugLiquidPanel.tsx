import { useState } from 'react';
import { Ltr } from '../../components/ui';
import { formatNumber } from '../../lib/units';

interface DebugLiquidPanelProps {
  hex: string;
  absorbance: number;
  onHex: (hex: string) => void;
  onAbsorbance: (a: number) => void;
  className?: string;
}

/**
 * TEMPORARY (development builds only): sets the liquid's colour and mean
 * absorbance by hand until the reactor is wired to the engine.
 */
export function DebugLiquidPanel({ hex, absorbance, onHex, onAbsorbance, className }: DebugLiquidPanelProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      {open ? (
        <div className="pointer-events-auto flex w-56 flex-col gap-2 rounded-control border border-warn/40 bg-bg/90 p-3 text-xs shadow-panel">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-warn">لوحة تجريبية مؤقتة</span>
            <button type="button" className="text-ink-muted hover:text-ink" onClick={() => setOpen(false)}>
              إغلاق
            </button>
          </div>
          <label className="flex items-center justify-between gap-2">
            <span>لون السائل</span>
            <input type="color" value={hex} onChange={(e) => onHex(e.target.value)} className="h-7 w-12 cursor-pointer bg-transparent" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between">
              <span>متوسط الامتصاص المرئي</span>
              <Ltr mono>{formatNumber(absorbance, 2, 2)}</Ltr>
            </span>
            <input
              type="range"
              dir="ltr"
              min={0}
              max={3}
              step={0.05}
              value={absorbance}
              onChange={(e) => onAbsorbance(Number(e.target.value))}
            />
          </label>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pointer-events-auto rounded-control border border-warn/40 bg-bg/80 px-2.5 py-1 text-xs text-warn"
        >
          لوحة تجريبية
        </button>
      )}
    </div>
  );
}
