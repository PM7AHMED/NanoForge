import { Link, NavLink, Outlet, ScrollRestoration, useMatches } from 'react-router-dom';
import { Ltr } from '../components/ui';
import { cx } from '../lib/cx';
import { NAV_ITEMS } from './nav';

function Brand() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-control" aria-label="NanoForge">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7">
        <circle cx="11" cy="20" r="5.5" className="fill-ag" />
        <circle cx="21" cy="20" r="5.5" className="fill-pt" />
        <circle cx="16" cy="11" r="5.5" className="fill-au" />
      </svg>
      <Ltr className="text-lg font-semibold tracking-tight text-ink">NanoForge</Ltr>
    </Link>
  );
}

/** Routes with `handle: { tool: true }` are app-style pages: viewport height, no page scroll. */
function useIsToolPage(): boolean {
  return useMatches().some((m) => (m.handle as { tool?: boolean } | undefined)?.tool === true);
}

export function AppShell() {
  const tool = useIsToolPage();
  return (
    <div
      className={cx(
        'flex flex-col',
        tool ? 'h-dvh overflow-hidden print:h-auto print:overflow-visible' : 'min-h-screen',
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-bg-raised focus:px-4 focus:py-2"
      >
        انتقل إلى المحتوى
      </a>

      <header className="sticky top-0 z-40 shrink-0 border-b border-line bg-bg/80 backdrop-blur-glass print:hidden">
        <div className={cx(
          'mx-auto flex w-full flex-col gap-x-6 gap-y-1 px-4 py-2.5 sm:px-6 md:flex-row md:items-center md:justify-between',
          tool ? 'max-w-[1680px]' : 'max-w-6xl',
        )}>
          <Brand />
          <nav aria-label="أقسام المختبر" className="nf-scroll-quiet -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <ul className="flex w-max items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      cx(
                        'flex min-h-10 items-center whitespace-nowrap rounded-control px-3 text-sm transition-colors',
                        isActive
                          ? 'bg-glass-strong font-semibold text-ink'
                          : 'text-ink-muted hover:bg-glass hover:text-ink',
                      )
                    }
                  >
                    {item.latin ? <Ltr>{item.label}</Ltr> : item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <main
        id="main"
        className={cx(
          'mx-auto w-full flex-1 print:block print:max-w-none print:p-0',
          tool
            ? 'flex min-h-0 max-w-[1680px] flex-col px-4 pb-0 pt-3 md:px-6 md:pb-4'
            : 'max-w-6xl px-4 py-8 sm:px-6 sm:py-12',
        )}
      >
        <Outlet />
      </main>

      <ScrollRestoration />
    </div>
  );
}
