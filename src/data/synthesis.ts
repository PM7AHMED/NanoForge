import { SRC_ORBAEK, SRC_TURKEVICH_FRENS } from './experiments';
import type { MetalId } from './metals';
import type { CalibratedQuantity, Quantity, Sourced } from './types';

/**
 * Parameters of the semi-empirical synthesis model (src/engine/synthesis).
 * The equations and the reasoning behind every value are in docs/model.md.
 *
 * Three kinds of source appear here:
 *  - a literature value (cited);
 *  - a value set by the NanoForge model specification (SRC_SPEC), chosen to
 *    reproduce a qualitative observation in the cited paper;
 *  - a NanoForge teaching choice (SRC_CHOICE) that only fixes the shape of a
 *    behaviour the specification describes in words.
 * Calibrated values are `CalibratedQuantity` and name what they were fitted to.
 */

const SRC_SPEC = 'مواصفات نموذج NanoForge: قيمة تعليمية تقريبية حدّدها مصمّم المقرر (docs/model.md)';
const SRC_CHOICE =
  'اختيار تعليمي في NanoForge يحدّد شكل السلوك الموصوف في المواصفات فقط، وليس قيمة مقيسة (docs/model.md)';
const SRC_FRENS_VERIFY = 'Frens 1973 — verify against the original table';
const SRC_FRENS = 'Frens, Nature Phys. Sci. 241 (1973) 20–22';
const SRC_TURKEVICH = 'Turkevich, Stevenson & Hillier, Discuss. Faraday Soc. 11 (1951) 55';
const SRC_POLTE =
  'Polte et al., J. Am. Chem. Soc. 132 (2010) 1296–1301 (aggregates of intermediate seeds during citrate reduction)';
const SRC_STOICH = 'قياس العناصر (Stoichiometry): حالات الأكسدة في المادة الأولية والمختزِل';
const SRC_KING_2015 =
  'King, Massicot & McDonagh, Metals 5 (2015) 1454–1461, DOI: 10.3390/met5031454 — UV-Vis of HAuCl₄ in water at pH 1.05: 313 nm, ε = 0.54 × 10⁴ M⁻¹ cm⁻¹';
const SRC_MURRAY_2014 =
  'Murray, Koch & van Eldik, Dalton Trans. 43 (2014) 6308–6314: ε₂₆₂ = 24,500 M⁻¹ cm⁻¹ for [PtCl₆]²⁻; as cited and re-measured (25,000) by Luty-Błocho et al., Materials 16 (2023) 4630, DOI: 10.3390/ma16134630';
const CAL_AG_SPECTRUM = `${SRC_ORBAEK}: λmax = 400 nm and FWHM = 87 nm after 30 min (FWHM read with the paper's baseline method)`;

const q = (value: number, unit: string, source: string, isApproximate = true): Quantity => ({
  value,
  unit,
  source,
  isApproximate,
});
const cal = (value: number, unit: string, calibrationTarget: string): CalibratedQuantity => ({
  value,
  unit,
  source: `معايَر في NanoForge على: ${calibrationTarget}`,
  isApproximate: true,
  calibrated: true,
  calibrationTarget,
});
const mL = (v: number) => v * 1e-3;

// ---------------------------------------------------------------------------
// Electron balance (NaBH₄ only)

export const ELECTRON_BALANCE = {
  /** Electrons released per BH₄⁻ oxidised to borate: B stays +3, 4 H go from −1 to +1. */
  perBorohydride: q(8, 'e⁻', `${SRC_STOICH}: BH₄⁻ + 8 OH⁻ → B(OH)₄⁻ + 4 H₂O + 8 e⁻`, false),
  /** Electrons needed per metal ion to reach the metal. */
  perMetalIon: {
    Ag: q(1, 'e⁻', `${SRC_STOICH}: Ag⁺ + e⁻ → Ag⁰`, false),
    Au: q(3, 'e⁻', `${SRC_STOICH}: AuCl₄⁻ (Au³⁺) + 3 e⁻ → Au⁰`, false),
    Pt: q(4, 'e⁻', `${SRC_STOICH}: PtCl₆²⁻ (Pt⁴⁺) + 4 e⁻ → Pt⁰`, false),
  } satisfies Record<MetalId, Quantity>,
};

// ---------------------------------------------------------------------------
// Ag: NaBH₄ reduction with MSA (Orbaek et al. 2015)

export const AG_MODEL = {
  /** Reduction time constant τ, s. The paper: particles form "within moments", no heating. */
  tau: q(20, 's', `${SRC_SPEC}; ${SRC_ORBAEK}: formation within moments at room temperature`),
  /** Ripening time constant τ_ripen, s. The paper's peak narrows over the first 30 min. */
  tauRipen: q(6 * 60, 's', `${SRC_SPEC}; ${SRC_ORBAEK}: peak narrows over the first 30 min`),
  /** σg right after nucleation. */
  sigma0: q(1.5, '1', SRC_SPEC),
  /** σg after ripening. Chosen together with A and the broadening (FWHM target). */
  sigmaFinal: cal(1.2, '1', CAL_AG_SPECTRUM),
  /** Reference final diameter at the reference MSA/Ag ratio, nm. */
  dRef: q(10, 'nm', `${SRC_ORBAEK}: ≈10 nm particles, λmax = 400 nm`),
  /** Reference MSA/Ag molar ratio. */
  ratioRef: q(2.5, 'mol/mol', `${SRC_ORBAEK}: 0.3 mmol MSA per 0.12 mmol AgNO₃`, false),
  /** Exponent p of the qualitative trend d = d_ref·(r_ref/r)^p. */
  sizeExponent: q(0.3, '1', SRC_SPEC),
  dMin: q(6, 'nm', SRC_SPEC),
  dMax: q(25, 'nm', SRC_SPEC),
  /** Below this MSA/Ag ratio the particles are not stabilised and aggregate. */
  aggregationBelowRatio: q(0.5, 'mol/mol', SRC_SPEC),
  /** All NaBH₄ added faster than this (s) → sudden pH jump, the metal precipitates. */
  minAdditionTime: q(0.3 * 60, 's', `${SRC_SPEC}; ${SRC_ORBAEK}: NaBH₄ must be added dropwise`),
  /**
   * Local refractive index around Ag–MSA particles. Stands in for the
   * thiolate shell, which raises the index the plasmon feels above water.
   */
  nLocal: cal(1.476, '1', `${SRC_ORBAEK}: λmax = 400 nm after 30 min (allowed range 1.333–1.50)`),
  /** Surface-damping factor A for Ag–MSA (thiol binding adds damping); limit 0.5–3. */
  dampingA: cal(3, '1', `${CAL_AG_SPECTRUM} (A held at the 3.0 upper limit)`),
  /**
   * Inhomogeneous broadening (shape and ligand-shell disorder), Gaussian FWHM
   * in photon energy, eV, right after nucleation. Anneals with τ_ripen.
   */
  broadening0: cal(0.8, 'eV', `${SRC_ORBAEK}: FWHM narrows monotonically from 5 to 30 min`),
  /** The same broadening after ripening, eV. */
  broadeningFinal: cal(0.46, 'eV', CAL_AG_SPECTRUM),
};

// ---------------------------------------------------------------------------
// Au: Turkevich–Frens citrate reduction

/** One row of Frens' table: V mL of 1 % citrate added to 50 mL of 0.01 % HAuCl₄. */
export interface FrensPoint {
  /** Volume of 1 % citrate solution, L. */
  citrateVolume: Quantity;
  /** Resulting particle diameter, nm. */
  diameter: Quantity;
}

const frens = (vMl: number, dNm: number): FrensPoint => ({
  citrateVolume: q(mL(vMl), 'L', SRC_FRENS_VERIFY),
  diameter: q(dNm, 'nm', SRC_FRENS_VERIFY),
});

export const AU_MODEL = {
  /** Reduction time constant at the reference temperature, s. */
  tauRef: q(120, 's', `${SRC_SPEC}; ${SRC_TURKEVICH_FRENS}: reduction complete within minutes at the boil`),
  temperatureRef: q(373.15, 'K', `${SRC_TURKEVICH_FRENS}: boiling water`, false),
  /** Activation energy for the Arrhenius scaling of τ, J/mol. */
  activationEnergy: q(80e3, 'J/mol', `${SRC_SPEC} (teaching approximation)`),
  /** Below this temperature the UI warns that the reaction is very slow, K. */
  slowBelow: q(273.15 + 70, 'K', SRC_SPEC),
  frens: {
    /** Gold solution: 50 mL of 0.01 % HAuCl₄, read as 0.1 g/L of HAuCl₄·3H₂O. */
    goldVolume: q(mL(50), 'L', SRC_FRENS),
    goldMassConcentration: q(0.1, 'g/L', `${SRC_FRENS}: 0.01 % HAuCl₄, taken as HAuCl₄·3H₂O`),
    /** 1 % citrate taken as 38.8 mM (1 g/100 mL anhydrous trisodium citrate, as the Turkevich default). */
    citrateConcentration: q(38.8e-3, 'mol/L', `${SRC_FRENS}: 1 % sodium citrate; 38.8 mM convention of ${SRC_ORBAEK}`),
    points: [frens(1.0, 16), frens(0.75, 24.5), frens(0.5, 41), frens(0.3, 71.5), frens(0.21, 97.5), frens(0.16, 147)],
  },
  /** Classic Turkevich conditions: citrate/Au = 3.88 gives ≈13 nm. */
  turkevichPoint: {
    ratio: q(
      3.88,
      'mol/mol',
      `default of the Au experiment (teaching protocol: 20 mL of 1 mM HAuCl₄ + 2 mL of 38.8 mM citrate); the ≈13 nm anchor follows ${SRC_TURKEVICH} — Turkevich's own recipe has a higher citrate/Au ratio, to be verified`,
    ),
    diameter: q(13, 'nm', SRC_TURKEVICH),
  },
  /** σg at the highest anchor ratio (narrow, Turkevich) … */
  sigmaFinalHighRatio: q(1.1, '1', SRC_SPEC),
  /** … rising to this value at the lowest Frens ratio (large, broad particles). */
  sigmaFinalLowRatio: q(1.35, '1', SRC_SPEC),
  /**
   * Transient purple stage: aggregates of intermediate seeds (Polte 2010).
   * Times are at the reference temperature and scale with τ(T)/τ_ref.
   */
  transient: {
    start: q(60, 's', `${SRC_SPEC}; ${SRC_POLTE}`),
    end: q(240, 's', `${SRC_SPEC}; ${SRC_POLTE}`),
    /** Rise time from the start to full strength, s. */
    rise: q(60, 's', SRC_CHOICE),
    /** Exponential fade after the end, s. */
    fade: q(60, 's', SRC_CHOICE),
    /**
     * Largest fraction of the reduced gold held in the transient aggregates.
     * 0.6 (was 0.3): at 0.3 the diluted sample only turns a deeper pink; 0.6
     * gives the grey-purple seen at 1–4 min (docs/model.md §2.2).
     */
    peakFraction: q(0.6, '1', SRC_CHOICE),
  },
};

// ---------------------------------------------------------------------------
// Pt: NaBH₄ with citrate (teaching values)

export const PT_MODEL = {
  tau: q(30, 's', SRC_SPEC),
  dRef: q(2.5, 'nm', SRC_SPEC),
  /** NaBH₄/Pt ratio at which d = d_ref. */
  ratioRef: q(6, 'mol/mol', `${SRC_SPEC}; default of the Pt experiment`),
  /** Same trend exponent as Ag, used only for the direction of the trend. */
  sizeExponent: q(0.3, '1', SRC_CHOICE),
  dMax: q(5, 'nm', SRC_SPEC),
  sigmaFinal: q(1.25, '1', SRC_SPEC),
  /** Below this citrate/Pt ratio the particles aggregate and a black precipitate forms. */
  aggregationBelowRatio: q(0.5, 'mol/mol', SRC_SPEC),
};

// ---------------------------------------------------------------------------
// Spectrum parts other than the isolated particles

export interface PrecursorBand {
  species: Sourced<string>;
  center: Quantity;
  fwhm: Quantity;
  /** Decadic molar absorptivity ε at the band centre, L/(mol·cm). */
  molarAbsorptivity: Quantity;
}

/** Ag⁺ has no band in 200–900 nm. */
export const PRECURSOR_BANDS: Partial<Record<MetalId, PrecursorBand>> = {
  Au: {
    species: { value: 'AuCl₄⁻', source: SRC_KING_2015, isApproximate: false },
    center: q(313, 'nm', SRC_KING_2015, false),
    fwhm: q(25, 'nm', SRC_SPEC),
    molarAbsorptivity: q(5400, 'L/(mol·cm)', `${SRC_KING_2015} (pH-dependent; used at all pH here)`),
  },
  Pt: {
    species: { value: 'PtCl₆²⁻', source: SRC_MURRAY_2014, isApproximate: false },
    center: q(262, 'nm', SRC_MURRAY_2014, false),
    fwhm: q(25, 'nm', SRC_SPEC),
    molarAbsorptivity: q(24500, 'L/(mol·cm)', `${SRC_MURRAY_2014} (pH- and chloride-dependent; used at all conditions here)`),
  },
};

export interface AggregateBand {
  center: Quantity;
  fwhm: Quantity;
  /** Peak molar extinction of the band ÷ peak molar extinction of the isolated particles. */
  relativeStrength: Quantity;
}

/**
 * Empirical Lorentzian band of aggregated particles. A qualitative stand-in
 * for plasmon coupling between touching particles, NOT a Mie calculation.
 * Pt has none: its particles have no plasmon band to couple.
 */
export const AGGREGATE_BANDS: Partial<Record<MetalId, AggregateBand>> = {
  Ag: {
    center: q(550, 'nm', SRC_SPEC),
    fwhm: q(200, 'nm', SRC_SPEC),
    relativeStrength: q(0.5, '1', SRC_CHOICE),
  },
  Au: {
    center: q(650, 'nm', SRC_SPEC),
    fwhm: q(200, 'nm', SRC_SPEC),
    relativeStrength: q(0.5, '1', SRC_CHOICE),
  },
};

// ---------------------------------------------------------------------------
// Colloid stability, aggregation and settling

export const COLLOID_STABILITY = {
  /** NaCl concentration above which the colloid starts to aggregate, mol/L. */
  naclThreshold: q(20e-3, 'mol/L', `${SRC_SPEC}; ${SRC_ORBAEK}: salt destabilises the colloid`),
  /** f_max = 1 − exp(−(c − c_th)/c_scale): how fast the aggregating share grows with excess salt. */
  naclScale: q(20e-3, 'mol/L', SRC_CHOICE),
  /** Time constant for metal joining aggregates, s. */
  aggregationTime: q(60, 's', SRC_CHOICE),
  /** Time constant for aggregates settling out, s ("settle over minutes"). */
  settlingTime: q(10 * 60, 's', `${SRC_SPEC} (settle over minutes)`),
  /** Status turns to "precipitated" once this share of the metal has settled. */
  precipitatedAbove: q(0.5, '1', SRC_CHOICE),
};

// ---------------------------------------------------------------------------
// Light scattering (Tyndall effect, laser pointer in /reactor)

export const TYNDALL = {
  /** Green laser pointer: frequency-doubled Nd:YVO₄ line, nm. */
  laserWavelength: q(532, 'nm', 'Nd:YVO₄ (1064 nm) frequency-doubled: the 532 nm line of green laser pointers', false),
  /**
   * Share of the aggregates' extinction taken as scattering. Large metal
   * particles scatter about as much as they absorb; applied qualitatively to
   * the aggregates, which have no Mie calculation.
   */
  aggregateScatteringShare: q(
    0.5,
    '1',
    'Jain, Lee, El-Sayed & El-Sayed, J. Phys. Chem. B 110 (2006) 7238–7248: scattering ≈ absorption for Au spheres near 80 nm; applied qualitatively to aggregates',
  ),
};

// ---------------------------------------------------------------------------
// Simulation and viewing conventions

export const SIMULATION = {
  /** Spacing of the returned timeline, s. */
  timelineStep: q(5, 's', SRC_SPEC, false),
  /** Integration step of the aggregation equations, s. */
  integrationStep: q(1, 's', SRC_CHOICE, false),
};

/** Sampling of the outcome preview (src/engine/synthesis/preview.ts). */
export const PREVIEW = {
  /** Reduced fractions X at which the flask colour is sampled to show how it changes. */
  progressFractions: { value: [0.25, 0.5, 0.75, 0.99], unit: '1', source: SRC_CHOICE, isApproximate: false },
  /** Window searched for the plasmon peak, nm (above the precursor bands at 262 and 313 nm). */
  peakSearchMin: q(350, 'nm', SRC_CHOICE, false),
  /** Number of colour samples on the colour-over-time strip, spaced evenly in √t. */
  stripSamples: q(25, '1', SRC_CHOICE, false),
};

export const VIEWS = {
  /** Flask: undiluted colloid seen through about 3 cm of liquid. */
  flaskPath: q(3, 'cm', SRC_SPEC),
  /** Aliquot vial / cuvette: diluted sample, 1 cm path. */
  vialPath: q(1, 'cm', SRC_SPEC, false),
};

// ---------------------------------------------------------------------------
// Arabic text for the UI

export const MODEL_LABELS_AR = {
  empirical: 'نموذج تجريبي معاير على المراجع',
  particles: 'الجسيمات المعزولة (حساب Mie)',
  precursor: 'أيونات المادة الأولية المتبقية',
  aggregates: 'التكتّلات: تقريب نوعي، وليس حساباً بنظرية Mie',
  calibrated: 'قيمة معايَرة',
} as const;

export type WarningCode =
  | 'ag-fast-addition'
  | 'ag-low-msa'
  | 'au-slow'
  | 'au-incomplete'
  | 'au-ratio-outside-frens'
  | 'pt-low-citrate'
  | 'nabh4-insufficient'
  | 'nacl-aggregation'
  | 'ag-size-at-limit'
  | 'pt-size-at-limit'
  | 'temperature-not-modelled';

export const WARNINGS_AR: Record<WarningCode, string> = {
  'ag-fast-addition': 'ارتفاع مفاجئ في pH يُرسّب المعدن',
  'ag-low-msa': 'كمية حمض المركابتوسكسينيك (MSA) أقل من اللازم لتثبيت الجسيمات، فتتكتّل.',
  'au-slow': 'التفاعل بطيء جداً',
  'au-incomplete':
    'لا يكتمل اختزال الذهب خلال الجلسة عند هذه الحرارة، فيبقى جزء من أيونات AuCl₄⁻ دون اختزال؛ الحركية هنا نموذج تجريبي (أرينيوس بطاقة تنشيط تقريبية).',
  'au-ratio-outside-frens':
    'نسبة السترات إلى الذهب خارج نطاق بيانات Frens، فاستُعمل الحجم عند أقرب طرف من النطاق.',
  'pt-low-citrate': 'كمية السترات أقل من اللازم لتثبيت جسيمات البلاتين، فتتكتّل ثم يتكوّن راسب أسود.',
  'nabh4-insufficient': 'كمية بوروهيدريد الصوديوم (NaBH₄) لا تكفي لاختزال كل أيونات المعدن، فيبقى الاختزال ناقصاً.',
  'nacl-aggregation': 'تركيز كلوريد الصوديوم (NaCl) أعلى من حدّ الاستقرار، فتتكتّل الجسيمات ثم تترسّب.',
  'ag-size-at-limit':
    'نسبة MSA إلى الفضة بعيدة عن نقطة المعايرة، فبلغ الحجم المحسوب حدّ النموذج (6–25 nm) وثُبّت عنده؛ النتيجة خارج نطاق المعايرة.',
  'pt-size-at-limit':
    'نسبة NaBH₄ إلى البلاتين منخفضة جداً، فبلغ الحجم المحسوب الحدّ الأعلى للنموذج (5 nm) وثُبّت عنده؛ النتيجة خارج نطاق المعايرة.',
  'temperature-not-modelled':
    'النموذج لا يربط حركية هذه التجربة بدرجة الحرارة، فالنتيجة هي نفسها عند أي درجة حرارة؛ القيمة المختارة خارج نطاق المعايرة.',
};
