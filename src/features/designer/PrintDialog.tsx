import { useId, useRef } from 'react';
import { Button } from '../../components/ui';

/** Print button and a small dialog asking for the student's name before window.print(). */
export function PrintDialog({ studentName, onStudentName }: { studentName: string; onStudentName: (name: string) => void }) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const print = () => {
    ref.current?.close();
    // Let the dialog close before the print snapshot is taken.
    window.setTimeout(() => window.print(), 50);
  };
  return (
    <>
      <Button size="sm" onClick={() => ref.current?.showModal()}>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M4.5 6V2.5h7V6M4.5 11.5h-2v-5.5h11v5.5h-2" strokeLinejoin="round" />
          <path d="M4.5 9.5h7v4h-7z" strokeLinejoin="round" />
        </svg>
        طباعة
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={`${id}-h`}
        className="w-[min(24rem,calc(100vw-2rem))] rounded-panel border border-line bg-bg-raised p-5 text-ink shadow-panel backdrop:bg-black/60 print:hidden"
      >
        <form
          method="dialog"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            print();
          }}
        >
          <h2 id={`${id}-h`} className="text-xl font-semibold">
            طباعة ورقة التجربة
          </h2>
          <label className="flex flex-col gap-1.5 text-sm text-ink-muted">
            اسم الطالب
            <input
              value={studentName}
              maxLength={80}
              autoFocus
              onChange={(e) => onStudentName(e.target.value)}
              className="min-h-11 rounded-control border border-line bg-bg px-3 text-base text-ink focus:border-accent/60 focus:outline-none"
            />
          </label>
          <p className="text-xs text-ink-muted">تُطبع صفحة A4 فيها الكميات والبروتوكول وورقة السلامة.</p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => ref.current?.close()}>
              إلغاء
            </Button>
            <Button size="sm" variant="primary" type="submit">
              طباعة
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
