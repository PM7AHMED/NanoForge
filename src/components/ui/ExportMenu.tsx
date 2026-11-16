import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';

export interface ExportItem {
  id: string;
  label: ReactNode;
  run: () => void | Promise<void>;
  disabled?: boolean;
}

/** Action-bar menu of downloads (CSV, PNG…). An item whose `run` rejects shows a short error. */
export function ExportMenu({ items, primary = false }: { items: ExportItem[]; primary?: boolean }) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const item =
    'flex min-h-10 w-full items-center gap-2 rounded-control px-3 text-start text-sm text-ink hover:bg-glass-strong disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent';
  return (
    <div ref={rootRef} className="relative">
      <Button
        size="sm"
        variant={primary ? 'primary' : 'secondary'}
        disabled={items.every((i) => i.disabled)}
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => {
          setFailed(false);
          setOpen((o) => !o);
        }}
      >
        تصدير
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      {open ? (
        <div
          id={`${id}-menu`}
          role="menu"
          className="absolute end-0 top-full z-50 mt-2 flex w-64 flex-col gap-1 rounded-panel border border-line bg-bg-raised p-2 shadow-panel"
        >
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              role="menuitem"
              className={item}
              disabled={it.disabled}
              onClick={() => {
                Promise.resolve()
                  .then(it.run)
                  .then(() => setOpen(false))
                  .catch(() => setFailed(true));
              }}
            >
              {it.label}
            </button>
          ))}
          {failed ? <p className="px-3 py-1 text-xs text-danger">تعذّر إنشاء الملف.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
