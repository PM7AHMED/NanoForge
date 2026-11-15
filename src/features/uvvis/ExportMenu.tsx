import { useEffect, useId, useRef, useState } from 'react';
import { Button, Ltr } from '../../components/ui';

/** Action-bar menu: the spectra as CSV, the chart as PNG. */
export function ExportMenu({ onCsv, onPng, disabled }: { onCsv: () => void; onPng: () => Promise<void>; disabled: boolean }) {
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

  const item = 'flex min-h-10 w-full items-center gap-2 rounded-control px-3 text-start text-sm text-ink hover:bg-glass-strong';
  return (
    <div ref={rootRef} className="relative">
      <Button
        size="sm"
        variant="primary"
        disabled={disabled}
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
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              onCsv();
              setOpen(false);
            }}
          >
            الأطياف كملف <Ltr mono>CSV</Ltr>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              onPng()
                .then(() => setOpen(false))
                .catch(() => setFailed(true));
            }}
          >
            الرسم كصورة <Ltr mono>PNG</Ltr>
          </button>
          {failed ? <p className="px-3 py-1 text-xs text-danger">تعذّر إنشاء الصورة.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
