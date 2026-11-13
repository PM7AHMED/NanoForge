import type { ReactNode } from 'react';
import { bidi, GlassPanel, WarningBanner } from '../components/ui';

interface PlaceholderPageProps {
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
}

/** Scaffold for a lab section that is built in a later stage. */
export function PlaceholderPage({ title, description, children }: PlaceholderPageProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold sm:text-3xl">{bidi(title)}</h1>
        <p className="text-ink-muted">{bidi(description)}</p>
      </header>
      {children}
      <GlassPanel padding="sm">
        <WarningBanner tone="info" title="قيد الإنشاء">
          هذا القسم من المختبر لم يُبنَ بعد، وسيُضاف في مرحلة لاحقة.
        </WarningBanner>
      </GlassPanel>
    </div>
  );
}
