import { REAGENTS } from '../../data/reagents';
import { AG_MODEL, AU_MODEL, WARNINGS_AR, type WarningCode } from '../../data/synthesis';
import type { Stoichiometry } from '../../engine/analysis';
import type { OutcomePreview, SynthesisStatus } from '../../engine/synthesis';
import { formatNumber, toDisplay } from '../../lib/units';
import { fmtMin, fmtMl } from './format';

export const STATUS_AR: Record<SynthesisStatus, string> = {
  normal: 'طبيعي',
  incomplete: 'اختزال غير مكتمل',
  aggregating: 'تكتّل',
  precipitated: 'ترسّب المعدن',
};

type Category = Exclude<SynthesisStatus, 'normal'> | 'calibration';

const CATEGORY: Record<WarningCode, Category> = {
  'ag-fast-addition': 'precipitated',
  'ag-low-msa': 'aggregating',
  'pt-low-citrate': 'aggregating',
  'nacl-aggregation': 'aggregating',
  'nabh4-insufficient': 'incomplete',
  'au-slow': 'calibration',
  'au-ratio-outside-frens': 'calibration',
  'ag-size-at-limit': 'calibration',
  'pt-size-at-limit': 'calibration',
  'temperature-not-modelled': 'calibration',
};

const TITLE: Record<Category, string> = {
  precipitated: 'ترسّب المعدن (Precipitation)',
  aggregating: 'تكتّل الجسيمات (Aggregation)',
  incomplete: 'اختزال غير مكتمل',
  calibration: 'خارج نطاق المعايرة',
};

export interface DesignBanner {
  key: string;
  tone: 'warning' | 'danger';
  title: string;
  message: string;
}

/** Why each warning appears, in Arabic, when the engine's message alone does not say. */
function explain(code: WarningCode): string {
  switch (code) {
    case 'ag-fast-addition':
      return `أُضيف بوروهيدريد الصوديوم (NaBH₄) كلّه في أقل من ${fmtMin(AG_MODEL.minAdditionTime.value)}: ${WARNINGS_AR[code]}.`;
    case 'au-slow':
      return `درجة الحرارة أقل من ${formatNumber(toDisplay(AU_MODEL.slowBelow.value, '°C'), 0)} °C، و${WARNINGS_AR[code]}، فقد لا يكتمل الاختزال خلال الجلسة.`;
    default:
      return WARNINGS_AR[code];
  }
}

/**
 * One banner for every abnormal status or out-of-calibration value of the
 * design, plus one for every stock solution too small for the synthesis.
 */
export function designBanners(stoich: Stoichiometry, preview: OutcomePreview | null): DesignBanner[] {
  const banners: DesignBanner[] = [];
  const seen = new Set<WarningCode>();
  for (const w of preview?.warnings ?? []) {
    if (seen.has(w.code)) continue;
    seen.add(w.code);
    const category = CATEGORY[w.code];
    banners.push({
      key: w.code,
      tone: category === 'precipitated' || category === 'aggregating' ? 'danger' : 'warning',
      title: TITLE[category],
      message: explain(w.code),
    });
  }
  // A status with no warning behind it still gets a banner.
  const status = preview?.final.status;
  if (status && status !== 'normal' && !banners.some((b) => b.title === TITLE[status])) {
    banners.push({
      key: `status-${status}`,
      tone: status === 'incomplete' ? 'warning' : 'danger',
      title: TITLE[status],
      message: `حالة المحلول في نهاية الجلسة: ${STATUS_AR[status]}.`,
    });
  }
  for (const s of stoich.stocks) {
    if (!s.insufficient) continue;
    banners.push({
      key: `stock-${s.reagentId}`,
      tone: 'warning',
      title: 'المحلول الأم لا يكفي',
      message: `يحتاج التحضير إلى ${fmtMl(s.volumeUsed)} من محلول ${REAGENTS[s.reagentId].formula}، والمحضَّر ${fmtMl(s.stockVolume)} فقط. زِد حجم المحلول الأم.`,
    });
  }
  return banners;
}
