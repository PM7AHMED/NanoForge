import { useId, useState, type ReactNode } from 'react';
import { BidiText, Ltr, ParamSlider } from '../../components/ui';
import { UVVIS } from '../../data/uvvis';
import { cx } from '../../lib/cx';
import { formatNumber, fromDisplay, toDisplay } from '../../lib/units';
import { Instrument } from './Instrument';
import { dilutionFactor, type DilutionSetting, type Range } from './uvvisModel';

type GroupId = 'samples' | 'measure' | 'questions';

function Group({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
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
          onClick={onToggle}
          className="flex min-h-12 w-full items-center gap-3 py-2 text-start"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cx('text-base text-ink', open && 'font-semibold')}>{title}</span>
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

export interface AliquotChoice {
  id: string;
  label: string;
  color: string;
  hex: string | null;
}

interface MeasureSidebarProps {
  aliquots: AliquotChoice[];
  selected: string[];
  onSelected: (ids: string[]) => void;
  dilution: DilutionSetting;
  onDilution: (d: DilutionSetting) => void;
  noise: boolean;
  onNoise: (on: boolean) => void;
  range: Range;
  /** Instrument drawing. */
  cuvetteHex: string | null;
  measureKey: string;
  busy: boolean;
  className?: string;
}

const QUESTIONS = [
  'كيف تغيّر FWHM مع الزمن؟ وماذا يدلّ ذلك على توزيع أحجام الجسيمات؟',
  'لماذا يجب تخفيف العيّنة قبل القياس؟',
  'لماذا لا تكفي مطيافية UV-Vis لتقدير حجم جسيمات البلاتين؟',
];

/** "القياس": the instrument, the aliquots to measure and the measurement settings. */
export function MeasureSidebar({
  aliquots,
  selected,
  onSelected,
  dilution,
  onDilution,
  noise,
  onNoise,
  range,
  cuvetteHex,
  measureKey,
  busy,
  className,
}: MeasureSidebarProps) {
  const baseId = useId();
  const [open, setOpen] = useState<GroupId>('samples');
  const group = (id: GroupId) => ({ id: `${baseId}-${id}`, open: open === id, onToggle: () => setOpen(id) });
  const df = dilutionFactor(dilution);
  const toggle = (id: string) =>
    onSelected(selected.includes(id) ? selected.filter((s) => s !== id) : aliquots.filter((a) => a.id === id || selected.includes(a.id)).map((a) => a.id));
  const allOn = selected.length === aliquots.length;

  return (
    <aside
      aria-labelledby={`${baseId}-h`}
      className={cx('flex min-h-0 flex-col rounded-panel border border-line bg-glass shadow-panel', className)}
    >
      <div className="flex flex-col gap-2 px-4 pb-1 pt-4">
        <h2 id={`${baseId}-h`} className="text-base font-semibold">
          الجهاز
        </h2>
        <Instrument hex={cuvetteHex} measureKey={measureKey} busy={busy} range={range} />
      </div>
      <div className="nf-scroll min-h-0 flex-1 px-4">
        <Group
          {...group('samples')}
          title="العيّنات"
          summary={`${selected.length} من ${aliquots.length} عيّنات`}
        >
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-muted">زمن سحب العيّنة</span>
            <button
              type="button"
              className="rounded-control px-2 py-1 text-sm text-accent hover:bg-glass-strong"
              onClick={() => onSelected(allOn ? aliquots.slice(-1).map((a) => a.id) : aliquots.map((a) => a.id))}
            >
              {allOn ? 'آخر عيّنة فقط' : 'الكل'}
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {aliquots.map((a) => {
              const on = selected.includes(a.id);
              return (
                <li key={a.id}>
                  <label
                    className={cx(
                      'flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-2.5 text-sm transition-colors',
                      on ? 'border-accent/50 bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(a.id)} />
                    <span
                      aria-hidden="true"
                      className="nf-swatch h-4 w-3 shrink-0 rounded-[3px] border border-white/20"
                      style={{ backgroundColor: a.hex ?? 'transparent' }}
                    />
                    <span aria-hidden="true" className="h-0.5 w-3 shrink-0 rounded" style={{ backgroundColor: a.color }} />
                    <Ltr mono>{a.label}</Ltr>
                  </label>
                </li>
              );
            })}
          </ul>
        </Group>

        <Group
          {...group('measure')}
          title="إعدادات القياس"
          summary={`×${formatNumber(df, 1)} · ${formatNumber(range.min, 0)}–${formatNumber(range.max, 0)} nm${noise ? ' · ضجيج' : ''}`}
        >
          <p className="flex items-center justify-between gap-2 text-sm">
            <span className="text-ink-muted">المدى</span>
            <Ltr mono className="text-ink">
              {formatNumber(range.min, 0)}–{formatNumber(range.max, 0)} nm
            </Ltr>
          </p>
          <ParamSlider
            compact
            label="العيّنة"
            value={dilution.drops}
            min={UVVIS.dropsLimits.min}
            max={UVVIS.dropsLimits.max}
            step={1}
            unit="قطرة"
            isApproximate={UVVIS.dropVolume.isApproximate}
            onChange={(drops) => onDilution({ ...dilution, drops })}
          />
          <ParamSlider
            compact
            label="ماء التخفيف"
            value={toDisplay(dilution.diluent, 'mL')}
            min={toDisplay(UVVIS.diluentLimits.min, 'mL')}
            max={toDisplay(UVVIS.diluentLimits.max, 'mL')}
            step={0.5}
            unit="mL"
            onChange={(v) => onDilution({ ...dilution, diluent: fromDisplay(v, 'mL') })}
          />
          <p className="flex items-center justify-between gap-2 text-sm">
            <span className="text-ink-muted">معامل التخفيف</span>
            <span className="flex items-center gap-2">
              <Ltr mono className="text-base text-ink">
                ×{formatNumber(df, 1)}
              </Ltr>
            </span>
          </p>
          <p className="text-xs leading-relaxed text-ink-muted">
            القطرة نحو <Ltr mono>{formatNumber(toDisplay(UVVIS.dropVolume.value, 'mL'), 2)} mL</Ltr>. المعامل = (حجم العيّنة + الماء) ÷ حجم العيّنة.
          </p>
          <p className="flex items-center justify-between gap-2 text-sm">
            <span className="text-ink-muted">طول المسار</span>
            <Ltr mono className="text-ink">
              {formatNumber(UVVIS.pathLength.value, 0)} cm
            </Ltr>
          </p>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={noise}
              onChange={(e) => onNoise(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[rgb(var(--nf-accent))]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-ink">ضجيج واقعي</span>
              <span className="text-xs leading-relaxed text-ink-muted">
                ضجيج غاوسي <Ltr mono>σ = {formatNumber(UVVIS.noise.sigma.value, 3)} A</Ltr> وانحراف صغير في الخط القاعدي، ثابت لكل عيّنة.
              </span>
            </span>
          </label>
        </Group>

        <Group {...group('questions')} title="أسئلة للتقرير" summary="ثلاثة أسئلة مستوحاة من الورقة">
          <ol className="flex list-decimal flex-col gap-3 ps-5 text-sm leading-relaxed text-ink marker:text-ink-muted">
            {QUESTIONS.map((q) => (
              <li key={q} className="max-w-[65ch]">
                <BidiText>{q}</BidiText>
              </li>
            ))}
          </ol>
        </Group>
      </div>
    </aside>
  );
}
