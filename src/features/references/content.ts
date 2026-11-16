import { CIE_1931_2DEG, CIE_D65 } from '../../data/color';
import { OPTICAL_DATA } from '../../data/optical';

/** Text of the /references page "النموذج والمراجع". */

export interface Equation {
  id: string;
  titleAr: string;
  tex: string;
  /** One-line Arabic explanation. */
  explainAr: string;
  source: string;
  /** Part of the empirical (calibrated) synthesis model. */
  empirical?: boolean;
}

export const EQUATIONS: Equation[] = [
  {
    id: 'mie',
    titleAr: 'نظرية Mie',
    tex: String.raw`C_\text{ext} = \frac{2\pi}{k^2}\sum_{n=1}^{\infty}(2n+1)\,\mathrm{Re}\,(a_n + b_n),\qquad k = \frac{2\pi\, n_m}{\lambda}`,
    explainAr:
      'مقطع الإطفاء لكرة واحدة من معاملات Mie للتشتّت aₙ و bₙ، محسوبة بخوارزمية BHMIE من الثوابت الضوئية للمعدن ومعامل انكسار الوسط. قمته في الفضة والذهب هي رنين البلازمون السطحي الموضعي (LSPR).',
    source: 'Bohren & Huffman, Absorption and Scattering of Light by Small Particles (Wiley 1983), Appendix A (BHMIE)',
  },
  {
    id: 'size',
    titleAr: 'تصحيح الحجم',
    tex: String.raw`\varepsilon(\omega, r) = \varepsilon_\text{bulk}(\omega) + \frac{\omega_p^2}{\omega^2 + i\gamma_\text{bulk}\,\omega} - \frac{\omega_p^2}{\omega^2 + i\gamma(r)\,\omega},\qquad \gamma(r) = \gamma_\text{bulk} + \frac{A\,v_F}{r}`,
    explainAr:
      'في الجسيم الصغير تصطدم الإلكترونات الحرّة بالسطح، فيُستبدل التخميد الحجمي في دالة العزل المقيسة بتخميد يزداد كلما صغر نصف القطر r (للفضة والذهب فقط).',
    source: 'Kreibig & Vollmer, Optical Properties of Metal Clusters (Springer 1995)',
  },
  {
    id: 'beer',
    titleAr: 'قانون بير–لامبرت',
    tex: String.raw`A(\lambda) = \frac{N\,\langle C_\text{ext}(\lambda)\rangle\,L}{\ln 10}`,
    explainAr:
      'الامتصاص العشري للعيّنة يساوي عدد الجسيمات في وحدة الحجم N بعد التخفيف × متوسط مقطع الإطفاء × طول المسار L، مقسوماً على ln 10.',
    source: 'Bohren & Huffman 1983 (extinction by a dilute collection of particles)',
  },
  {
    id: 'lognormal',
    titleAr: 'التوزيع اللوغاريتمي الطبيعي',
    tex: String.raw`f(d) = \frac{1}{d\,\ln\sigma_g\sqrt{2\pi}}\exp\!\left[-\frac{(\ln d - \ln d_\text{med})^2}{2\ln^2\sigma_g}\right]`,
    explainAr:
      'توزيع أقطار الجسيمات عددياً: d_med القطر الوسيط و σg الانحراف المعياري الهندسي (σg = 1 يعني جسيمات متماثلة الحجم).',
    source: 'Granqvist & Buhrman, J. Appl. Phys. 47 (1976) 2200 (lognormal size distributions of ultrafine metal particles)',
  },
  {
    id: 'x',
    titleAr: 'نسبة الاختزال X(t)',
    tex: String.raw`X(t) = \min\!\left(1 - e^{-t/\tau},\ \mathrm{cap}(t)\right)`,
    explainAr:
      'الجزء المختزَل من أيونات المعدن: يقترب من 1 بثابت زمن τ، ولا يتجاوز ما يكفي المختزِل المضاف حتى اللحظة t لاختزاله.',
    source: 'نموذج NanoForge على فكرة LaMer (LaMer & Dinegar 1950)؛ τ لكل تجربة في src/data/synthesis.ts',
    empirical: true,
  },
  {
    id: 'd',
    titleAr: 'القطر الوسيط d(t)',
    tex: String.raw`d(t) = d_\text{final}\; X(t)^{1/3}`,
    explainAr:
      'عدد الجسيمات ثابت بعد التنوّي، فيتناسب حجم الجسيم مع X ويتناسب قطره مع الجذر التكعيبي لـ X.',
    source: 'نموذج NanoForge (نموّ عند عدد ثابت من الجسيمات بعد انفجار التنوّي، LaMer & Dinegar 1950)',
    empirical: true,
  },
  {
    id: 'sigma',
    titleAr: 'ضيق التوزيع σg(t)',
    tex: String.raw`\sigma_g(t) = \sigma_\text{final} + (\sigma_0 - \sigma_\text{final})\, e^{-t/\tau_\text{ripen}}`,
    explainAr:
      'مع الزمن يتجانس توزيع الأحجام فيضيق من σ₀ إلى σ_final بثابت زمن τ_ripen، كما تضيق قمة الفضة في الورقة خلال أول 30 دقيقة (تلدّن، وليس نضج أوستفالد).',
    source: 'Orbaek et al., J. Chem. Educ. (2015)؛ القيم في src/data/synthesis.ts',
    empirical: true,
  },
  {
    id: 'color',
    titleAr: 'اللون من الطيف',
    tex: String.raw`X = \frac{\sum_\lambda T(\lambda)\, S_{D65}(\lambda)\, \bar x(\lambda)}{\sum_\lambda S_{D65}(\lambda)\, \bar y(\lambda)},\qquad T(\lambda) = 10^{-A(\lambda)\,L}`,
    explainAr:
      'النفاذية عند كل طول موجي تُوزن بالمُنير D65 ودوال المطابقة اللونية (وكذلك Y و Z)، ثم تتحوّل XYZ إلى sRGB بمصفوفة ودالة غاما.',
    source: 'CIE 015:2018 Colorimetry؛ IEC 61966-2-1:1999 (sRGB)',
  },
  {
    id: 'ssa',
    titleAr: 'المساحة السطحية النوعية (SSA)',
    tex: String.raw`S = \frac{6}{\rho\, d} = \frac{6000}{\rho\,[\mathrm{g/cm^3}]\;\, d\,[\mathrm{nm}]}\ \ \mathrm{m^2/g}`,
    explainAr: 'مساحة سطح الكرة ÷ كتلتها: كلما صغر القطر كبرت المساحة المتاحة لكل غرام من المعدن.',
    source: 'هندسة الكرة: المساحة πd² والكتلة ρπd³/6',
  },
];

/** "حدود النموذج", in plain Arabic. */
export const LIMITS_AR: { titleAr: string; textAr: string }[] = [
  {
    titleAr: 'الجسيمات كروية',
    textAr:
      'نظرية Mie هنا تحسب كرات تامة. الجسيمات الحقيقية قد تكون متعدّدة الأوجه أو مستطيلة قليلاً، وهذا يزيح القمة ويوسّعها. يمثّل النموذج جزءاً من هذا الأثر في الفضة بتوسيع تجريبي فقط.',
  },
  {
    titleAr: 'حزمة التكتّلات تقريب نوعي',
    textAr:
      'حين تتلامس الجسيمات تقترن بلازموناتها فتظهر حزمة عريضة عند أطوال موجية أطول. في المحاكاة هذه الحزمة منحنى ثابت الموضع والعرض تتناسب شدّته مع حصّة المعدن المتكتّل، وليست حساباً لاقتران البلازمونات.',
  },
  {
    titleAr: 'العلاقة بين الظروف والحجم تجريبية',
    textAr:
      'لا يحسب النموذج التنوّي والنموّ من الكيمياء. الحجم النهائي يأتي من قانون مبسّط (الفضة والبلاتين) أو من استيفاء بين نقاط Frens (الذهب)، والحركية دالة أُسّية واحدة. لذلك يُعرض الاتجاه بثقة أكبر من القيمة الدقيقة.',
  },
  {
    titleAr: 'القيم الافتراضية للبلاتين تعليمية',
    textAr:
      'وصفة البلاتين وثابت زمنه وقانون حجمه قيم نموذجية للتدريس، وليست منقولة عن ورقة بعينها. الثوابت الضوئية للبلاتين محسوبة (DFT) وليست مقيسة، ولا يُطبَّق عليها تصحيح الحجم.',
  },
  {
    titleAr: 'الوسط ماء بمعامل انكسار ثابت',
    textAr:
      'يُعامل الماء بمعامل انكسار 1.333 عند كل الأطوال الموجية، مع أن قيمته الحقيقية ترتفع قليلاً في الأزرق وفوق البنفسجي. تُهمل أيضاً الأيونات الذائبة. استثناء واحد: غلاف MSA حول الفضة يُمثَّل بمعامل انكسار محلي معايَر.',
  },
];

export interface LiteratureRef {
  id: string;
  text: string;
  doi?: string;
  url?: string;
  /** Arabic note on what the app takes from it. */
  usedForAr: string;
}

/** Literature behind the data files. Data downloads come from the data files themselves. */
export const LITERATURE: LiteratureRef[] = [
  { id: 'orbaek', text: 'Orbaek, McHale & Barron, J. Chem. Educ. (2015)', doi: '10.1021/ed500036b', usedForAr: 'الورقة المرجعية: بروتوكول الفضة وأهداف المعايرة (400 nm و 87 nm).' },
  { id: 'turkevich', text: 'Turkevich, Stevenson & Hillier, Discuss. Faraday Soc. 11 (1951) 55–75', doi: '10.1039/DF9511100055', usedForAr: 'طريقة الذهب بالسترات عند الغليان، ونقطة 13 nm.' },
  { id: 'frens', text: 'Frens, Nature Phys. Sci. 241 (1973) 20–22', doi: '10.1038/physci241020a0', usedForAr: 'علاقة نسبة السترات بحجم جسيمات الذهب.' },
  { id: 'polte', text: 'Polte et al., J. Am. Chem. Soc. 132 (2010) 1296–1301', doi: '10.1021/ja906506j', usedForAr: 'المرحلة البنفسجية العابرة في تحضير الذهب.' },
  { id: 'lee-meisel', text: 'Lee & Meisel, J. Phys. Chem. 86 (1982) 3391–3395', doi: '10.1021/j100214a025', usedForAr: 'اختزال نترات الفضة بالسترات (للتسمية فقط).' },
  { id: 'creighton', text: 'Creighton, Blatchford & Albrecht, J. Chem. Soc., Faraday Trans. 2 75 (1979) 790–798', doi: '10.1039/F29797500790', usedForAr: 'اختزال الفضة ببوروهيدريد الصوديوم على البارد (للتسمية).' },
  { id: 'lamer', text: 'LaMer & Dinegar, J. Am. Chem. Soc. 72 (1950) 4847–4854', doi: '10.1021/ja01167a001', usedForAr: 'فكرة انفجار التنوّي ثم النموّ.' },
  { id: 'bohren', text: 'Bohren & Huffman, Absorption and Scattering of Light by Small Particles (Wiley 1983)', doi: '10.1002/9783527618156', usedForAr: 'نظرية Mie وخوارزمية BHMIE.' },
  { id: 'kreibig', text: 'Kreibig & Vollmer, Optical Properties of Metal Clusters (Springer 1995)', doi: '10.1007/978-3-662-09109-8', usedForAr: 'تصحيح الحجم وثوابت Drude.' },
  { id: 'granqvist', text: 'Granqvist & Buhrman, J. Appl. Phys. 47 (1976) 2200–2219', doi: '10.1063/1.322870', usedForAr: 'التوزيع اللوغاريتمي الطبيعي للأحجام.' },
  { id: 'haiss', text: 'Haiss, Thanh, Aveyard & Fernig, Anal. Chem. 79 (2007) 4215–4221', doi: '10.1021/ac0702084', usedForAr: 'تقدير حجم الذهب من الطيف.' },
  { id: 'king', text: 'King, Massicot & McDonagh, Metals 5 (2015) 1454–1461', doi: '10.3390/met5031454', usedForAr: 'حزمة AuCl₄⁻ عند 313 nm.' },
  { id: 'luty', text: 'Luty-Błocho et al., Materials 16 (2023) 4630 (citing Murray, Koch & van Eldik, Dalton Trans. 43 (2014) 6308)', doi: '10.3390/ma16134630', usedForAr: 'حزمة PtCl₆²⁻ عند 262 nm (مصدر ثانوي).' },
  { id: 'jain', text: 'Jain, Lee, El-Sayed & El-Sayed, J. Phys. Chem. B 110 (2006) 7238–7248', doi: '10.1021/jp057170o', usedForAr: 'نسبة التشتّت إلى الامتصاص (تأثير تندال).' },
  { id: 'reimer', text: 'Reimer & Kohl, Transmission Electron Microscopy, 5th ed. (Springer 2008)', doi: '10.1007/978-0-387-40093-8', usedForAr: 'تباين السماكة–الكتلة في صور TEM.' },
  { id: 'sg', text: 'Savitzky & Golay, Anal. Chem. 36 (1964) 1627–1639', doi: '10.1021/ac60214a047', usedForAr: 'تنعيم الطيف الضجيجي.' },
  { id: 'fd', text: 'Freedman & Diaconis, Z. Wahrscheinlichkeitstheorie verw. Gebiete 57 (1981) 453–476', doi: '10.1007/BF01025868', usedForAr: 'عرض فئات المدرّج التكراري.' },
  { id: 'codata', text: 'Tiesinga et al., CODATA 2018, Rev. Mod. Phys. 93 (2021) 025010', doi: '10.1103/RevModPhys.93.025010', usedForAr: 'الثوابت الفيزيائية.' },
  { id: 'iupac', text: 'Prohaska et al., Standard atomic weights 2021, Pure Appl. Chem. 94 (2022) 573', doi: '10.1515/pac-2019-0603', usedForAr: 'الكتل المولية.' },
  { id: 'iapws', text: 'IAPWS R9-97, Refractive Index of Ordinary Water Substance', url: 'https://www.iapws.org/relguide/rindex.pdf', usedForAr: 'معامل انكسار الماء.' },
];

export interface DataDownload {
  id: string;
  titleAr: string;
  reference: string;
  doi: string;
  url: string;
  license: string;
  downloadedAt: string;
}

/** Where the tabulated data were downloaded from, read from the generated JSON files. */
export function dataDownloads(): DataDownload[] {
  const optical = Object.entries(OPTICAL_DATA).map(([metal, ds]) => ({
    id: `optical-${metal}`,
    titleAr: `الثوابت الضوئية لـ ${metal} (قاعدة refractiveindex.info)`,
    reference: ds.reference,
    doi: ds.doi,
    url: ds.fileUrl,
    license: ds.license,
    downloadedAt: ds.downloadedAt,
  }));
  const cie = [
    ['cie-cmf', 'دوال المطابقة اللونية CIE 1931 (2°)', CIE_1931_2DEG.value],
    ['cie-d65', 'المُنير القياسي D65', CIE_D65.value],
  ] as const;
  return [
    ...optical,
    ...cie.map(([id, titleAr, t]) => ({
      id,
      titleAr,
      reference: t.reference,
      doi: t.doi,
      url: t.sourceUrl,
      license: t.license,
      downloadedAt: t.downloadedAt,
    })),
  ];
}
