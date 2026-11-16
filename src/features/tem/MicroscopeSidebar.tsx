import { useId, useState, type ReactNode } from 'react';
import { BidiText, Button, Ltr } from '../../components/ui';
import { HRTEM_LEVEL, TEM, TEM_LEVELS, type TemLevel } from '../../data/tem';
import { scaleBar } from '../../engine/analysis';
import type { SynthesisStatus } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { STATUS_AR } from '../uvvis/texts';
import { fovLabel, magnificationLabel, type Ruler } from './temModel';

type GroupId = 'sample' | 'microscope' | 'measure';
export type ToolMode = 'ruler' | 'count';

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

/** A radio drawn as a selectable row. */
function Choice({ name, checked, onChange, disabled, children }: { name: string; checked: boolean; onChange: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label
      className={cx(
        'flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-2.5 text-sm transition-colors',
        checked ? 'border-accent/50 bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} disabled={disabled} />
      {children}
    </label>
  );
}

export interface AliquotOption {
  id: string;
  label: string;
  status: SynthesisStatus | null;
}

interface MicroscopeSidebarProps {
  aliquots: AliquotOption[];
  aliquotId: string | null;
  onAliquot: (id: string) => void;
  level: TemLevel;
  onLevel: (l: TemLevel) => void;
  hrtem: boolean;
  onHrtem: (on: boolean) => void;
  mode: ToolMode;
  onMode: (m: ToolMode) => void;
  manual: Ruler[];
  onUndo: () => void;
  onClear: () => void;
  className?: string;
}

/** "المجهر": the aliquot on the grid, the magnification, and how to measure. */
export function MicroscopeSidebar({
  aliquots,
  aliquotId,
  onAliquot,
  level,
  onLevel,
  hrtem,
  onHrtem,
  mode,
  onMode,
  manual,
  onUndo,
  onClear,
  className,
}: MicroscopeSidebarProps) {
  const baseId = useId();
  const [open, setOpen] = useState<GroupId>('microscope');
  const group = (id: GroupId) => ({ id: `${baseId}-${id}`, open: open === id, onToggle: () => setOpen(id) });
  const current = aliquots.find((a) => a.id === aliquotId) ?? null;
  const target = TEM.manualTarget.value;

  return (
    <aside aria-label="المجهر" className={cx('flex min-h-0 flex-col rounded-panel border border-line bg-glass shadow-panel', className)}>
      <div className="nf-scroll min-h-0 flex-1 px-4 pt-1">
        <Group {...group('sample')} title="العيّنة" summary={current ? `العيّنة ${current.label}` : 'لا توجد عيّنات'}>
          <p className="text-xs leading-relaxed text-ink-muted">قطرة من العيّنة جُفّفت على شبكة نحاسية مغطّاة بغشاء كربوني.</p>
          <ul className="grid grid-cols-2 gap-2">
            {aliquots.map((a) => (
              <li key={a.id}>
                <Choice name={`${baseId}-aliquot`} checked={a.id === aliquotId} onChange={() => onAliquot(a.id)}>
                  <Ltr mono>{a.label}</Ltr>
                  {a.status && a.status !== 'normal' ? <span className="truncate text-xs text-danger">{STATUS_AR[a.status]}</span> : null}
                </Choice>
              </li>
            ))}
          </ul>
        </Group>

        <Group
          {...group('microscope')}
          title="التكبير"
          summary={`${magnificationLabel(level)} · الحقل ${fovLabel(level)}${hrtem && level === HRTEM_LEVEL ? ' · HRTEM' : ''}`}
        >
          <div role="radiogroup" aria-label="التكبير" className="flex flex-col gap-2">
            {TEM_LEVELS.map((l) => (
              <Choice key={l} name={`${baseId}-level`} checked={l === level} onChange={() => onLevel(l)}>
                <span className="flex w-full items-baseline justify-between gap-2">
                  <Ltr mono className="text-ink">
                    {magnificationLabel(l)}
                  </Ltr>
                  <span className="text-xs">
                    الحقل <Ltr mono>{fovLabel(l)}</Ltr> · المقياس <Ltr mono>{formatNumber(scaleBar(l).nm, 0)} nm</Ltr>
                  </span>
                </span>
              </Choice>
            ))}
          </div>
          <label className={cx('flex items-start gap-3 text-sm', level === HRTEM_LEVEL ? 'cursor-pointer' : 'cursor-not-allowed opacity-45')}>
            <input
              type="checkbox"
              checked={hrtem && level === HRTEM_LEVEL}
              disabled={level !== HRTEM_LEVEL}
              onChange={(e) => onHrtem(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[rgb(var(--nf-accent))]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-ink">
                الدقة العالية (<Ltr>HRTEM</Ltr>)
              </span>
              <span className="text-xs leading-relaxed text-ink-muted">
                {level === HRTEM_LEVEL
                  ? 'تظهر أهداب الشبيكة (lattice fringes) داخل كل جسيم، والمسافة بينها هي d₁₁₁.'
                  : 'متاحة عند أعلى تكبير فقط.'}
              </span>
            </span>
          </label>
        </Group>

        <Group
          {...group('measure')}
          title="القياس"
          summary={mode === 'ruler' ? 'المسطرة' : `قِس ${formatNumber(target, 0)} جسيماً · ${manual.length} من ${formatNumber(target, 0)}`}
        >
          <div role="radiogroup" aria-label="أداة القياس" className="grid grid-cols-2 gap-2">
            <Choice name={`${baseId}-mode`} checked={mode === 'ruler'} onChange={() => onMode('ruler')}>
              المسطرة
            </Choice>
            <Choice name={`${baseId}-mode`} checked={mode === 'count'} onChange={() => onMode('count')}>
              قِس {formatNumber(target, 0)} جسيماً
            </Choice>
          </div>
          <p className="max-w-[65ch] text-sm leading-relaxed text-ink-muted">
            {mode === 'ruler'
              ? 'اسحب على الصورة بين نقطتين لقراءة المسافة بينهما بالنانومتر عند التكبير الحالي.'
              : `اسحب عبر قطر ${formatNumber(target, 0)} جسيماً منفرداً واحداً تلو الآخر. تُجمع القياسات في المدرّج التكراري. تجنّب الجسيمات المتكتّلة وتلك التي تقطعها حافة الصورة.`}
          </p>
          {mode === 'count' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-ink">
                  <Ltr mono>
                    {manual.length} / {formatNumber(target, 0)}
                  </Ltr>{' '}
                  {manual.length >= target ? 'اكتمل القياس' : 'جسيماً'}
                </span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={onUndo} disabled={manual.length === 0}>
                    تراجع
                  </Button>
                  <Button size="sm" variant="ghost" onClick={onClear} disabled={manual.length === 0}>
                    مسح
                  </Button>
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-1.5 overflow-hidden rounded-full bg-glass-strong"
              >
                <div className="h-full bg-accent" style={{ width: `${Math.min(100, (manual.length / target) * 100)}%` }} />
              </div>
            </div>
          ) : null}
        </Group>
      </div>
    </aside>
  );
}
