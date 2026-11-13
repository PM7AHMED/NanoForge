import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold">الصفحة غير موجودة</h1>
      <p className="text-ink-muted">لا يوجد قسم في المختبر بهذا العنوان.</p>
      <Link
        to="/"
        className="inline-flex min-h-11 items-center rounded-control border border-line bg-glass px-4 transition-colors hover:bg-glass-strong"
      >
        العودة إلى الرئيسية
      </Link>
    </div>
  );
}
