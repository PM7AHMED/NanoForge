import { SRC_ORBAEK, SRC_SESSION } from './experiments';
import type { MetalId } from './metals';
import type { Sourced } from './types';

/**
 * Safety sheet of the designer: protective equipment and waste handling.
 * The hazards of each reagent are in reagents.ts.
 */

const paper = (value: string): Sourced<string> => ({ value, source: SRC_ORBAEK, isApproximate: false });

/** Personal protective equipment required by the reference paper. */
export const PPE: Sourced<string>[] = [
  paper('نظارات واقية (Safety goggles)'),
  paper('معطف المختبر (Lab coat)'),
  paper('قفازات (Gloves)'),
  paper('حذاء مغلق'),
];

/** What happens to the colloid and leftover solutions at the end of the session. */
export const WASTE: Record<MetalId, Sourced<string>> = {
  Ag: paper('تُجمع محاليل الفضة في وعاء مخصّص لإعادة استعمالها.'),
  Au: {
    value: 'تُجمع محاليل الذهب في وعاء نفايات المعادن الثمينة.',
    source: SRC_SESSION,
    isApproximate: false,
  },
  Pt: {
    value: 'تُجمع محاليل البلاتين في وعاء نفايات المعادن الثمينة.',
    source: SRC_SESSION,
    isApproximate: false,
  },
};
