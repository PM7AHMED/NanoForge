import { SRC_SESSION } from './experiments';
import type { Quantity, Sourced } from './types';

/**
 * Glassware and bench equipment shown in /reactor. Lengths are in m,
 * volumes in L, temperatures in K. Only the values that turn a volume into a
 * liquid height (the flasks) or that the instruments display live here; the
 * sizes of the bench, hot plate and stand are scene layout, not data.
 */

const SRC_ISO_1773 =
  'ISO 1773:1997, Laboratory glassware: narrow-necked boiling flasks; dimensions of the narrow-neck Erlenmeyer sizes as listed in the DURAN® (DWK) catalogue';
const SRC_DURAN_WALL = 'DWK DURAN® catalogue, Erlenmeyer flasks, narrow neck: typical wall thickness';
const SRC_SCENE = 'نمذجة هندسية في NanoForge: تقريب لشكل الدورق، يُستعمل لحساب ارتفاع السائل فقط';
const SRC_GRADUATION = `${SRC_ISO_1773}; approximate graduations printed on the flask`;

export interface ErlenmeyerSpec {
  /** Nominal capacity, L. */
  capacity: Quantity;
  /** Outer body diameter at the base, m. */
  bodyDiameter: Quantity;
  /** Total height, m. */
  height: Quantity;
  /** Outer neck diameter, m. */
  neckDiameter: Quantity;
  /** Glass wall thickness, m. */
  wall: Quantity;
  /** Inner radius of the rounded heel between base and cone, m. */
  heelRadius: Quantity;
  /** Volume graduations printed on the flask, L. */
  graduations: Sourced<number[]> & { unit: 'L' };
}

const q = (value: number, unit: string, source: string, isApproximate = true): Quantity => ({
  value,
  unit,
  source,
  isApproximate,
});

function spec(
  capacityMl: number,
  [d, h, neck]: [number, number, number],
  wallMm: number,
  heelMm: number,
  gradMl: number[],
): ErlenmeyerSpec {
  return {
    capacity: q(capacityMl / 1000, 'L', SRC_ISO_1773, false),
    bodyDiameter: q(d / 1000, 'm', SRC_ISO_1773),
    height: q(h / 1000, 'm', SRC_ISO_1773),
    neckDiameter: q(neck / 1000, 'm', SRC_ISO_1773),
    wall: q(wallMm / 1000, 'm', SRC_DURAN_WALL),
    heelRadius: q(heelMm / 1000, 'm', SRC_SCENE),
    graduations: { value: gradMl.map((v) => v / 1000), unit: 'L', source: SRC_GRADUATION, isApproximate: true },
  };
}

/**
 * Narrow-neck Erlenmeyer flasks, ascending capacity. The reaction flask is the
 * smallest one that keeps the run's final volume at or below FLASK_FILL.maxFill
 * of its capacity (engine/analysis/flask.ts).
 * Ø × height × neck Ø, mm (DURAN catalogue): 50 mL 51 × 80 × 22;
 * 100 mL 64 × 105 × 22; 250 mL 85 × 145 × 34; 500 mL 105 × 180 × 34;
 * 1000 mL 131 × 220 × 42.
 */
export const ERLENMEYERS: readonly ErlenmeyerSpec[] = [
  spec(50, [51, 80, 22], 1.2, 4, [10, 20, 30, 40]),
  spec(100, [64, 105, 22], 1.3, 5, [25, 50, 75]),
  spec(250, [85, 145, 34], 1.6, 7, [50, 100, 150, 200]),
  spec(500, [105, 180, 34], 1.8, 9, [100, 200, 300, 400]),
  spec(1000, [131, 220, 42], 2.0, 11, [200, 400, 600, 800]),
];

/** How full the reaction flask may be. */
export const FLASK_FILL = {
  /**
   * Largest share of the nominal capacity the liquid may take, so a stirred or
   * boiling solution has head space and does not splash out of the neck.
   */
  maxFill: {
    value: 0.6,
    unit: '1',
    source:
      'ممارسة مختبرية شائعة: لا يُملأ الدورق المخروطي الذي يُحرَّك أو يُسخَّن فوق نصف سعته إلى ثلاثة أخماسها تقريباً (قيمة تعليمية في NanoForge)',
    isApproximate: true,
  },
} satisfies Record<string, Quantity>;

export const BENCH = {
  /** Room temperature of the simulated lab; the heater is off at or below it, K. */
  ambient: { value: 298.15, unit: 'K', source: SRC_SESSION, isApproximate: false },
  /** Normal boiling point of water at 101.325 kPa (ITS-90), K. */
  waterBoiling: {
    value: 373.124,
    unit: 'K',
    source: 'IAPWS-95 / ITS-90: normal boiling point of water 99.974 °C at 101.325 kPa',
    isApproximate: false,
  },
  /** Stirring speed shown on the hot plate, rpm ("vigorous magnetic stirring"). */
  stirRate: { value: 500, unit: 'rpm', source: SRC_SESSION, isApproximate: true },
  /**
   * Heating rate of the hot plate for the small volumes of these runs, K/s.
   * Only sets how long the reactor's heating stage lasts; the model starts at
   * the reaction temperature.
   */
  heatingRate: {
    value: 0.5,
    unit: 'K/s',
    source: 'تقدير تقريبي: سخّان مختبري يرفع نحو 20 mL من الماء من حرارة الغرفة إلى الغليان في بضع دقائق (للعرض فقط)',
    isApproximate: true,
  },
} satisfies Record<string, Quantity>;

export const GLASSWARE = {
  /** Volume of one drop from a burette tip, L (about 20 drops per mL). */
  buretteDrop: {
    value: 0.05e-3,
    unit: 'L',
    source: 'Harris, Quantitative Chemical Analysis: a burette drop is ≈ 0.05 mL',
    isApproximate: true,
  },
} satisfies Record<string, Quantity>;

/** Visible range used to average the absorbance for the liquid's opacity, nm. */
export const VISIBLE_RANGE = {
  min: { value: 380, unit: 'nm', source: 'CIE 015:2018, Colorimetry: visible range 380–780 nm', isApproximate: false },
  max: { value: 780, unit: 'nm', source: 'CIE 015:2018, Colorimetry: visible range 380–780 nm', isApproximate: false },
} satisfies Record<string, Quantity>;
