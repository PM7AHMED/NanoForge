import type { Quantity, Sourced } from './types';

export type ReagentId = 'AgNO3' | 'HAuCl4' | 'H2PtCl6' | 'NaBH4' | 'citrate' | 'MSA' | 'NaCl';

export interface Reagent {
  id: ReagentId;
  /** Chemical formula with Unicode subscripts. Render inside an LTR-isolated span. */
  formula: string;
  nameAr: string;
  nameEn: string;
  /** Molar mass of the form actually weighed (hydrate where given), g/mol. */
  molarMass: Quantity;
  /**
   * Molar mass of the anhydrous salt, g/mol, when a recipe states its
   * concentration as % w/v of the anhydrous form.
   */
  anhydrousMolarMass?: Quantity;
  /** Short hazard text in Arabic. */
  hazard: Sourced<string>;
  /** What the reagent is for, when it is not obvious from the experiments. */
  noteAr?: string;
}

const SRC_MOLAR_MASS =
  'محسوبة من الأوزان الذرية القياسية IUPAC 2021، ومطابقة لقيمة كتالوج المورّد (Sigma-Aldrich)';
const SRC_HAZARD_PAPER = 'Orbaek et al., J. Chem. Educ. (2015), DOI: 10.1021/ed500036b';
const SRC_HAZARD_SDS = 'تصنيف GHS في صحيفة بيانات السلامة (SDS) للمورّد (Sigma-Aldrich)';

export const REAGENTS: Record<ReagentId, Reagent> = {
  AgNO3: {
    id: 'AgNO3',
    formula: 'AgNO₃',
    nameAr: 'نترات الفضة',
    nameEn: 'Silver nitrate',
    molarMass: { value: 169.87, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value: 'مؤكسد وأكّال، ويترك بقعاً داكنة على الجلد. يُحفظ بعيداً عن المواد العضوية.',
      source: SRC_HAZARD_PAPER,
      isApproximate: false,
    },
  },
  HAuCl4: {
    id: 'HAuCl4',
    formula: 'HAuCl₄·3H₂O',
    nameAr: 'حمض الكلوروأوريك ثلاثي الماء',
    nameEn: 'Chloroauric acid trihydrate',
    molarMass: { value: 393.83, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value: 'أكّال ومحسِّس للجلد.',
      source: SRC_HAZARD_SDS,
      isApproximate: false,
    },
  },
  H2PtCl6: {
    id: 'H2PtCl6',
    formula: 'H₂PtCl₆·6H₂O',
    nameAr: 'حمض الكلوروبلاتينيك سداسي الماء',
    nameEn: 'Chloroplatinic acid hexahydrate',
    molarMass: { value: 517.9, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value: 'سام عند البلع، وأكّال، ومحسِّس للجلد والجهاز التنفسي.',
      source: SRC_HAZARD_SDS,
      isApproximate: false,
    },
  },
  NaBH4: {
    id: 'NaBH4',
    formula: 'NaBH₄',
    nameAr: 'بوروهيدريد الصوديوم',
    nameEn: 'Sodium borohydride',
    molarMass: { value: 37.83, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value:
        'يتفاعل مع الماء مُطلِقاً غاز الهيدروجين القابل للاشتعال، وهو سام وأكّال. يُحضَّر محلوله طازجاً قبل الاستعمال.',
      source: SRC_HAZARD_SDS,
      isApproximate: false,
    },
  },
  citrate: {
    id: 'citrate',
    formula: 'Na₃C₆H₅O₇·2H₂O',
    nameAr: 'سترات الصوديوم الثلاثية ثنائية الماء',
    nameEn: 'Trisodium citrate dihydrate',
    molarMass: { value: 294.1, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    anhydrousMolarMass: {
      value: 258.07,
      unit: 'g/mol',
      source: SRC_MOLAR_MASS,
      isApproximate: false,
    },
    hazard: {
      value: 'منخفضة الخطورة، وقد تترك بقعاً على الملابس.',
      source: SRC_HAZARD_PAPER,
      isApproximate: false,
    },
    noteAr:
      'تركيز 38.8 mM المستعمل في التجارب هو محلول 1% (كتلة/حجم) من السترات اللامائية Na₃C₆H₅O₇ (258.07 g/mol)، إذ إن 10 g/L ÷ 258.07 g/mol ≈ 38.75 mM، وتقرّبه المراجع إلى 38.8 mM. أمّا في المختبر فيُوزن الملح ثنائي الماء Na₃C₆H₅O₇·2H₂O (294.10 g/mol)، فيلزم منه 11.41 g/L للحصول على التركيز نفسه.',
  },
  MSA: {
    id: 'MSA',
    formula: 'C₄H₆O₄S',
    nameAr: 'حمض المركابتوسكسينيك',
    nameEn: 'Mercaptosuccinic acid (MSA)',
    molarMass: { value: 150.15, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value: 'مهيّج، وله رائحة كريهة.',
      source: SRC_HAZARD_PAPER,
      isApproximate: false,
    },
  },
  NaCl: {
    id: 'NaCl',
    formula: 'NaCl',
    nameAr: 'كلوريد الصوديوم',
    nameEn: 'Sodium chloride',
    molarMass: { value: 58.44, unit: 'g/mol', source: SRC_MOLAR_MASS, isApproximate: false },
    hazard: {
      value: 'غير مصنَّف مادةً خطرة وفق نظام GHS.',
      source: SRC_HAZARD_SDS,
      isApproximate: false,
    },
    noteAr: 'يُستعمل لاحقاً لإظهار تكتّل (Aggregation) المحلول الغروي.',
  },
};

export const REAGENT_IDS: readonly ReagentId[] = [
  'AgNO3',
  'HAuCl4',
  'H2PtCl6',
  'NaBH4',
  'citrate',
  'MSA',
  'NaCl',
];
