import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui';
import { cx } from '../../lib/cx';
import { DefaultsTab } from './DefaultsTab';
import { MetalsTab } from './MetalsTab';
import { SeriesTab } from './SeriesTab';

type Tab = 'series' | 'metals' | 'defaults';
const TABS: { id: Tab; label: string }[] = [
  { id: 'series', label: 'سلسلة تجارب' },
  { id: 'metals', label: 'المعادن بالحجم نفسه' },
  { id: 'defaults', label: 'التجارب الافتراضية' },
];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v);

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const requested = params.get('tab');
  const tab: Tab = isTab(requested) ? requested : 'series';
  const refs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const select = (id: Tab) => setParams(id === 'series' ? {} : { tab: id }, { replace: true });

  // Tabs read right to left: ArrowLeft moves to the next tab.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next: number;
    if (e.key === 'ArrowLeft') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowRight') next = (i - 1 + TABS.length) % TABS.length;
    else return;
    e.preventDefault();
    const id = TABS[next]!.id;
    select(id);
    refs.current[id]?.focus();
  };

  /** The action bar: title, the three views, then the tab's own actions. */
  const bar = (actions: ReactNode) => (
    <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
      <h1 className="text-xl font-semibold md:text-title">المقارنة</h1>
      <div role="tablist" aria-label="نوع المقارنة" className="inline-flex max-w-full overflow-hidden rounded-control bg-glass p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => select(t.id)}
            onKeyDown={onKey}
            className={cx(
              'min-h-9 rounded-[8px] px-3 text-sm transition-colors max-sm:px-2 max-sm:text-xs',
              tab === t.id ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="ms-auto flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => navigate('/report')}>
          تقرير التجربة
        </Button>
        {actions}
      </div>
    </header>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {tab === 'series' ? <SeriesTab bar={bar} /> : tab === 'metals' ? <MetalsTab bar={bar} /> : <DefaultsTab bar={bar} />}
    </div>
  );
}
