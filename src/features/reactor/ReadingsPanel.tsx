import { Badge, StatReadout } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import { formatNumber, toDisplay } from '../../lib/units';
import { FloatingPanel } from './FloatingPanel';

export interface Readings {
  /** s */
  t: number;
  /** K */
  temperatureK: number;
  /** Reduced fraction 0–1. */
  X: number;
  /** nm; null before nucleation. */
  dMedian: number | null;
  sigmaG: number | null;
  statusAr: string;
  hex: string;
}

/** "القراءات الحية": what the instruments read at the current time. */
export function ReadingsPanel({ r, className }: { r: Readings; className?: string }) {
  return (
    <FloatingPanel title="القراءات الحية" className={className}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span
            className="nf-swatch h-11 w-11 shrink-0 rounded-control border border-white/15"
            style={{ backgroundColor: r.hex }}
            role="img"
            aria-label={`لون المحلول ${r.hex}`}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-ink-muted">الحالة</span>
            <span className="text-base text-ink">{r.statusAr}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <StatReadout label="الزمن" value={formatNumber(toDisplay(r.t, 'min'), 1, 1)} unit="min" />
          <StatReadout label="الحرارة" value={formatNumber(toDisplay(r.temperatureK, '°C'), 1, 1)} unit="°C" />
          <StatReadout label="نسبة الاختزال X" value={formatNumber(r.X * 100, 1)} unit="%" />
          <StatReadout label="القطر الوسيط" value={r.dMedian === null ? '—' : formatNumber(r.dMedian, 1)} unit="nm" />
          <StatReadout label="σg" value={r.sigmaG === null ? '—' : formatNumber(r.sigmaG, 2)} />
        </div>
        <Badge tone="approx" className="self-start">
          <span aria-hidden="true">≈</span>
          {MODEL_LABELS_AR.empirical}
        </Badge>
      </div>
    </FloatingPanel>
  );
}
