import { useId, useState, type ReactNode } from 'react';
import { cx } from '../../lib/cx';

interface FloatingPanelProps {
  title: string;
  /** Next to the title (a badge, for example). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A glass panel floating over the scene; it folds down to its title bar to give the scene more room. */
export function FloatingPanel({ title, aside, className, children }: FloatingPanelProps) {
  const [open, setOpen] = useState(true);
  const id = useId();
  return (
    <section
      // The reactor measures panels to keep the scene's subject clear of them (safe area).
      data-reactor-panel=""
      aria-labelledby={`${id}-title`}
      className={cx(
        'pointer-events-auto flex min-h-0 flex-col rounded-panel border border-line bg-bg/75 shadow-panel backdrop-blur-glass',
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-2 px-4 py-2.5">
        <h2 id={`${id}-title`} className="text-base font-semibold">
          {title}
        </h2>
        <div className="ms-auto flex items-center gap-2">
          {open ? aside : null}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            onClick={() => setOpen((o) => !o)}
            className="flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:bg-glass-strong hover:text-ink"
            title={open ? 'طيّ اللوحة' : 'فتح اللوحة'}
            aria-label={open ? `طيّ لوحة ${title}` : `فتح لوحة ${title}`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" className={cx('h-4 w-4 transition-transform', open ? '' : 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="m5 12.5 5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
      {open ? (
        <div id={`${id}-body`} className="nf-scroll min-h-0 flex-1 border-t border-line px-4 pb-4 pt-3">
          {children}
        </div>
      ) : null}
    </section>
  );
}
