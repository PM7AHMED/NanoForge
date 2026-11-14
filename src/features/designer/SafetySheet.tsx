import type { ReactNode } from 'react';
import { BidiText } from '../../components/ui';
import type { Experiment } from '../../data/experiments';
import { REAGENTS } from '../../data/reagents';
import { PPE, WASTE } from '../../data/safety';
import { isolateLatin } from '../../lib/bidi';
import { reagentShort } from './format';

const svg = (children: ReactNode) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

/** Icons for the PPE items, matched on the Arabic name. */
const PPE_ICONS: [RegExp, ReactNode][] = [
  [/نظارات/, svg(<><path d="M3 10h18v3a3 3 0 0 1-3 3h-2.5a2 2 0 0 1-1.8-1.1L12 13l-1.7 1.9a2 2 0 0 1-1.8 1.1H6a3 3 0 0 1-3-3v-3Z" /><path d="M3 10 5 7M21 10l-2-3" /></>)],
  [/معطف/, svg(<><path d="M8 3h8l4 4-2 3-2-1v12H8V9l-2 1-2-3 4-4Z" /><path d="M12 3v18" /></>)],
  [/قفازات/, svg(<><path d="M7 21v-6L5 11a1.5 1.5 0 0 1 2.5-1.6L9 11V4.5a1.5 1.5 0 0 1 3 0V10V3.5a1.5 1.5 0 0 1 3 0V10V5a1.5 1.5 0 0 1 3 0v10l-1 6H7Z" /></>)],
  [/حذاء/, svg(<><path d="M3 16V9h6l2 3 7 1.5a3 3 0 0 1 3 3V18H3v-2Z" /><path d="M3 18h18" /></>)],
];
const fallbackIcon = svg(<path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6l-7-3Z" />);

/** "نظارات واقية (Safety goggles)" → Arabic label and the English term for the tooltip. */
function splitTerm(text: string): { ar: string; en?: string } {
  const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(text);
  return m ? { ar: m[1] as string, en: m[2] } : { ar: text };
}

/** PPE as an icon row, the hazards per reagent, and waste in one line. */
export function SafetySheet({ experiment }: { experiment: Experiment }) {
  const waste = WASTE[experiment.metal];
  const sources = [...new Set([...PPE.map((p) => p.source), ...experiment.steps.map((s) => REAGENTS[s.reagentId].hazard.source), waste.source])];
  return (
    <div className="flex max-w-[65ch] flex-col gap-6">
      <section className="flex break-inside-avoid flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink-muted">معدّات الوقاية</h3>
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {PPE.map((p) => {
            const { ar, en } = splitTerm(p.value);
            const icon = PPE_ICONS.find(([re]) => re.test(ar))?.[1] ?? fallbackIcon;
            return (
              <li key={p.value} className="flex items-center gap-2 text-ink" title={en ? isolateLatin(en) : undefined}>
                <span className="text-accent">{icon}</span>
                <span className="text-sm">{ar}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex break-inside-avoid flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink-muted">مخاطر المواد</h3>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {experiment.steps.map((step) => (
              <tr key={step.reagentId} className="border-b border-white/[0.06] last:border-b-0">
                <th scope="row" className="w-24 py-2 pe-4 text-start align-baseline font-medium text-ink">
                  <BidiText>{reagentShort(step.reagentId)}</BidiText>
                </th>
                <td className="py-2 align-baseline leading-relaxed text-ink">
                  <BidiText>{REAGENTS[step.reagentId].hazard.value}</BidiText>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex break-inside-avoid flex-col gap-1">
        <h3 className="text-sm font-semibold text-ink-muted">النفايات</h3>
        <p className="text-sm text-ink">
          <BidiText>{waste.value}</BidiText>
        </p>
      </section>

      <footer className="flex flex-col gap-0.5 text-xs text-ink-muted">
        <p>المصادر:</p>
        {sources.map((s) => (
          <p key={s}>
            <BidiText>{s}</BidiText>
          </p>
        ))}
      </footer>
    </div>
  );
}
