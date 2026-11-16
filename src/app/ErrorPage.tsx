import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link, useRouteError } from 'react-router-dom';

/** A friendly message instead of a white screen. Red is reserved for application errors like this one. */
function ErrorMessage({ inRouter }: { inRouter: boolean }) {
  const reload = () => window.location.reload();
  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-start gap-4 py-8">
      <h1 className="text-xl font-semibold text-danger">حدث خطأ غير متوقّع في هذه الصفحة</h1>
      <p className="max-w-[65ch] text-ink-muted">
        لم يتأثّر عملك المحفوظ: التصاميم والتجارب محفوظة في المتصفح. أعد تحميل الصفحة، أو ارجع إلى الرئيسية وافتح القسم من
        جديد.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reload}
          className="inline-flex min-h-11 items-center rounded-control bg-accent/15 px-4 font-medium text-ink transition-colors hover:bg-accent/25"
        >
          أعد تحميل الصفحة
        </button>
        {inRouter ? (
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-control border border-line bg-glass px-4 transition-colors hover:bg-glass-strong"
          >
            العودة إلى الرئيسية
          </Link>
        ) : (
          <a
            href="/"
            className="inline-flex min-h-11 items-center rounded-control border border-line bg-glass px-4 transition-colors hover:bg-glass-strong"
          >
            العودة إلى الرئيسية
          </a>
        )}
      </div>
    </div>
  );
}

/** Route-level error element: the navigation stays, the page area shows the message. */
export function RouteErrorPage() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return <ErrorMessage inRouter />;
}

/** Last resort around the whole app (errors outside the router). */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error(error, info.componentStack);
  }

  override render() {
    return this.state.failed ? (
      <div className="px-4">
        <ErrorMessage inRouter={false} />
      </div>
    ) : (
      this.props.children
    );
  }
}
