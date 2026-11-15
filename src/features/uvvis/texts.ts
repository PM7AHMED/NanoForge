/** Arabic texts of the /uvvis page: the method display and the status of aliquots. */
import { AGGREGATE_BANDS } from '../../data/synthesis';
import type { MetalId } from '../../data/metals';
import type { SynthesisStatus } from '../../engine/synthesis';
import { formatNumber } from '../../lib/units';
import { aliquotLabel } from './uvvisModel';

/** The paper's four steps for FWHM. */
export const METHOD_STEPS_AR = [
  'تحديد القمة',
  'خط قاعدي من أدنى نقطة في الجانب الأزرق إلى نهاية المدى',
  'نصف الارتفاع فوق الخط القاعدي',
  'نقطتا التقاطع: العرض هو الفرق بينهما',
] as const;

/** Short labels drawn next to the step numbers on the chart. */
export const STEP_TAGS_AR = ['القمة', 'الخط القاعدي', 'نصف الارتفاع', 'نقطتا التقاطع'] as const;

// ---------------------------------------------------------------------------
// Status of an aliquot

/** Short status names (legend tags and the status tile). */
export const STATUS_AR: Record<SynthesisStatus, string> = {
  normal: 'غروي مستقر',
  incomplete: 'اختزال غير مكتمل',
  aggregating: 'تكتّل',
  precipitated: 'ترسّب',
};

/** Colour of a status that is not normal. */
export const STATUS_TONE: Record<Exclude<SynthesisStatus, 'normal'>, 'warn' | 'danger'> = {
  incomplete: 'warn',
  aggregating: 'danger',
  precipitated: 'danger',
};

/**
 * One line on why the aliquot is not a normal colloid; null when it is.
 * `saltAt` is the time of the first NaCl addition before the aliquot was drawn, s.
 */
export function statusNoteAr(metal: MetalId, status: SynthesisStatus, saltAt: number | null): string | null {
  const band = AGGREGATE_BANDS[metal];
  const bandPart = band ? `، والنطاق العريض قرب ${formatNumber(band.center.value, 0)} nm يأتي من التكتّلات لا من جسيمات منفردة` : '';
  const cause = saltAt !== null ? `بعد إضافة NaCl عند ${aliquotLabel(saltAt)}` : 'بسبب ظروف التحضير';
  switch (status) {
    case 'normal':
      return null;
    case 'incomplete':
      return 'لم يُختزل كل المعدن لأن المختزل لا يكفي، فبقي جزء من الأيونات في المحلول.';
    case 'aggregating':
      return `تكتّلت الجسيمات ${cause}${bandPart}.`;
    case 'precipitated':
      return `ترسّب أكثر من نصف المعدن في القاع ${cause}، فانخفض الامتصاص.`;
  }
}
