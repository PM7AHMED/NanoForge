import { useId, useState } from 'react';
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

/** Save the current design in this browser, and load or delete saved ones. */
export function SavedDesignsPanel({ design, onLoad }: { design: Design; onLoad: (design: Design) => void }) {
  const inputId = useId();
  const [list, setList] = useState<SavedDesign[]>(() => loadSavedDesigns());
  const [name, setName] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const commit = (next: SavedDesign[], okText: string) => {
    if (storeSavedDesigns(next)) {
      setList(next);
      setMessage({ ok: true, text: okText });
    } else {
      setMessage({ ok: false, text: 'تعذّر الحفظ: المتصفح لا يسمح بالتخزين المحلي (localStorage).' });
    }
  };

  const save = () => {
    const label = name.trim() || `تصميم ${list.length + 1}`;
    commit([newSavedDesign(label, design), ...list], `حُفظ «${label}».`);
    setName('');
  };

  return (
    <section aria-labelledby={`${inputId}-h`} className="flex flex-col gap-3 border-t border-line pt-4">
      <h3 id={`${inputId}-h`} className="text-base font-semibold">
        التصاميم المحفوظة
      </h3>
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          اسم التصميم
        </label>
        <input
          id={inputId}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
          }}
          placeholder="اسم التصميم (اختياري)"
          className="min-h-9 min-w-0 flex-1 rounded-control border border-line bg-bg-raised px-3 text-sm text-ink placeholder:text-ink-faint focus:border-accent/60 focus:outline-none"
        />
        <Button size="sm" onClick={save}>
          حفظ
        </Button>
      </div>
      {message ? (
        <p role="status" className={message.ok ? 'text-xs text-ok' : 'text-xs text-danger'}>
          {message.text}
        </p>
      ) : null}
      {list.length === 0 ? (
        <p className="text-xs text-ink-faint">لا توجد تصاميم محفوظة في هذا المتصفح بعد.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {list.map((item) => {
            const metal = METALS[EXPERIMENTS[item.design.experimentId].metal];
            return (
              <li
                key={item.id}
                data-metal={metal.id}
                className="flex items-center gap-2 rounded-control border border-line bg-glass px-2.5 py-1.5"
              >
                <Ltr mono className="w-6 shrink-0 text-sm text-accent">
                  {metal.symbol}
                </Ltr>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm text-ink">{isolateLatin(item.name)}</span>
                  <Ltr mono className="self-start text-[0.7rem] text-ink-faint">
                    {time(item.savedAt)}
                  </Ltr>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onLoad(item.design);
                    setMessage({ ok: true, text: `حُمّل «${item.name}».` });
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
    </section>
  );
}
