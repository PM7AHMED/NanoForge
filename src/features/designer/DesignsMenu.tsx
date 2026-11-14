import { useEffect, useId, useRef, useState } from 'react';
import { Button, Ltr } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { isolateLatin } from '../../lib/bidi';
import type { Design } from '../../store/design';
import { isoDate } from './format';
import { loadSavedDesigns, newSavedDesign, storeSavedDesigns, type SavedDesign } from './savedDesigns';

const time = (ms: number) => {
  const d = new Date(ms);
  return `${isoDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Action-bar menu: save the current design in this browser, load or delete saved ones. */
export function DesignsMenu({ design, onLoad }: { design: Design; onLoad: (design: Design) => void }) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<SavedDesign[]>(() => loadSavedDesigns());
  const [name, setName] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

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

  const commit = (next: SavedDesign[], okText: string) => {
    if (storeSavedDesigns(next)) {
      setList(next);
      setMessage({ ok: true, text: okText });
    } else {
      setMessage({ ok: false, text: 'تعذّر الحفظ: المتصفح لا يسمح بالتخزين المحلي.' });
    }
  };
  const save = () => {
    const label = name.trim() || `تصميم ${list.length + 1}`;
    commit([newSavedDesign(label, design), ...list], `حُفظ «${label}».`);
    setName('');
  };

  return (
    <div ref={rootRef} className="relative">
      <Button size="sm" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => setOpen((o) => !o)}>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M3 2.5h8l2.5 2.5v8.5h-10.5z" strokeLinejoin="round" />
          <path d="M5.5 2.5v3h4v-3M5 13.5v-4h6v4" strokeLinejoin="round" />
        </svg>
        حفظ وتحميل
      </Button>
      {open ? (
        <div
          id={`${id}-menu`}
          role="dialog"
          aria-label="التصاميم المحفوظة"
          className="absolute end-0 top-full z-50 mt-2 flex w-80 flex-col gap-3 rounded-panel border border-line bg-bg-raised p-3 shadow-panel"
        >
          <div className="flex gap-2">
            <label htmlFor={`${id}-name`} className="sr-only">
              اسم التصميم
            </label>
            <input
              id={`${id}-name`}
              value={name}
              maxLength={60}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save();
              }}
              placeholder="اسم التصميم (اختياري)"
              className="min-h-9 min-w-0 flex-1 rounded-control border border-line bg-bg px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent/60 focus:outline-none"
            />
            <Button size="sm" variant="primary" onClick={save}>
              حفظ
            </Button>
          </div>
          {message ? (
            <p role="status" className={message.ok ? 'text-xs text-ok' : 'text-xs text-danger'}>
              {message.text}
            </p>
          ) : null}
          {list.length === 0 ? (
            <p className="text-xs text-ink-muted">لا توجد تصاميم محفوظة في هذا المتصفح بعد.</p>
          ) : (
            <ul className="nf-scroll flex max-h-72 flex-col">
              {list.map((item) => {
                const metal = METALS[EXPERIMENTS[item.design.experimentId].metal];
                return (
                  <li key={item.id} data-metal={metal.id} className="flex items-center gap-2 py-1">
                    <Ltr mono className="w-6 shrink-0 text-sm text-accent">
                      {metal.symbol}
                    </Ltr>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm text-ink">{isolateLatin(item.name)}</span>
                      <Ltr mono className="self-start text-xs text-ink-muted">
                        {time(item.savedAt)}
                      </Ltr>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        onLoad(item.design);
                        setMessage({ ok: true, text: `حُمّل «${item.name}».` });
                        setOpen(false);
                      }}
                    >
                      تحميل
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={isolateLatin(`حذف ${item.name}`)}
                      onClick={() => commit(list.filter((x) => x.id !== item.id), `حُذف «${item.name}».`)}
                    >
                      حذف
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
