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

/**
 * Colour of a status that is not normal. Scientific states are amber (warn);
 * red (danger) is kept for application errors only.
 */
export const STATUS_TONE: Record<Exclude<SynthesisStatus, 'normal'>, 'warn'> = {
  incomplete: 'warn',
  aggregating: 'warn',
  precipitated: 'warn',
};

const isAggregated = (s: SynthesisStatus) => s === 'aggregating' || s === 'precipitated';

interface TimedStatus {
  t: number;
  label: string;
  status: SynthesisStatus;
}

/** The first aliquot in time whose colloid is aggregating or has precipitated, if any. */
export function firstAggregated<T extends TimedStatus>(all: readonly T[]): T | null {
  return [...all].sort((x, y) => x.t - y.t).find((a) => isAggregated(a.status)) ?? null;
}

/**
 * Caption under the λmax and FWHM charts. It follows the status of the
 * aliquots: narrowing while the particles ripen, widening once they aggregate.
 */
export function evolutionCaptionAr(metal: MetalId, all: readonly TimedStatus[]): string {
  const agg = firstAggregated(all);
  if (agg) {
    const earlier = all.some((a) => a.t < agg.t && !isAggregated(a.status));
    const before = !earlier ? '' : metal === 'Ag' ? 'تضيق القمة مع تجانس الجسيمات، ثم ' : 'يستقرّ موضع القمة وعرضها، ثم ';
    return (
      `${before}تتّسع القمة وتنزاح نحو الأحمر ابتداءً من العيّنة ${agg.label}: الجسيمات تتكتّل، ` +
      'والجسيمات المتلامسة تقترن بلازموناتها فيظهر امتصاص عريض في الأطوال الموجية الأطول. هذا الاتساع من التكتّل لا من نموّ الجسيمات المنفردة.'
    );
  }
  if (all.some((a) => a.status === 'incomplete')) {
    return 'الاختزال غير مكتمل في بعض العيّنات: يبقى جزء من الأيونات دون اختزال، فتبقى القمة أضعف.';
  }
  return metal === 'Ag'
    ? 'تضيق القمة مع الزمن لأن أشكال الجسيمات وطبقة MSA حولها تتجانس (تلدّن، Annealing)، كما في الشكل 1 من الورقة. هذا ليس نضج أوستفالد (Ostwald ripening) الذي يوسّع توزيع الأحجام.'
    : 'يستقرّ موضع القمة وعرضها بعد اكتمال الاختزال.';
}

/**
 * One line on why the aliquot is not a normal colloid; null when it is.
 * `saltAt` is the time of the first NaCl addition before the aliquot was drawn, s.
 */
export function statusNoteAr(metal: MetalId, status: SynthesisStatus, saltAt: number | null): string | null {
  const band = AGGREGATE_BANDS[metal];
  const bandPart = band ? `، والحزمة العريضة قرب ${formatNumber(band.center.value, 0)} nm تأتي من التكتّلات لا من جسيمات منفردة` : '';
  const cause = saltAt !== null ? `بعد إضافة NaCl عند ${aliquotLabel(saltAt)}` : 'بسبب ظروف التحضير';
  switch (status) {
    case 'normal':
      return null;
    case 'incomplete':
      return 'لم يُختزل كل المعدن لأن المختزل لا يكفي، فبقي جزء من الأيونات في المحلول.';
    case 'aggregating':
      return `تكتّلت الجسيمات ${cause}${bandPart}.`;
    case 'precipitated':
      return `ترسّب المعدن ${cause}، فلم يبقَ معلّقاً في المحلول إلا القليل مما يمتصّ الضوء.`;
  }
}
