import { VISIBLE_RANGE } from '../../data/apparatus';
import { TYNDALL, VIEWS } from '../../data/synthesis';
import { spectrumToSRGB } from '../color/srgb';
import { WAVELENGTHS_NM, WL_MIN_NM, WL_STEP_NM } from '../mie/grid';
import { getSpectrumAt, scatteringFromSpectrum, vialView, type Scattering } from './observe';
import type { SimulationResult, TimelinePoint } from './types';

/** Wavelengths of the small spectrum drawn for the current moment, nm. */
export interface SparkGrid {
  min: number;
  max: number;
  step: number;
}

/** Everything the reactor shows at one timeline sample; the UI interpolates between samples. */
export interface ReactorFrame {
  t: number;
  state: TimelinePoint;
  /** Flask: undiluted colloid seen through VIEWS.flaskPath, "#rrggbb". */
  flaskHex: string;
  /** CIELAB of the flask colour: lightness, chroma, hue angle (degrees). */
  lab: { L: number; C: number; h: number };
  /** Aliquot: the experiment's UV-Vis dilution, 1 cm path, "#rrggbb". */
  vialHex: string;
  /** Mean decadic absorbance across the flask (380–780 nm, VIEWS.flaskPath). */
  meanAbsorbance: number;
  /** Light scattering at the laser wavelength (undiluted). */
  scattering: Scattering;
  /** Absorbance of the diluted aliquot (1 cm) on the spark grid. */
  spark: number[];
}

/** Mean of a 200–900 nm spectrum over the visible range (380–780 nm). */
export function meanVisibleAbsorbance(wl: ArrayLike<number>, absorbance: ArrayLike<number>): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = wl[i] as number;
    if (w < VISIBLE_RANGE.min.value || w > VISIBLE_RANGE.max.value) continue;
    sum += absorbance[i] as number;
    n++;
  }
  return n > 0 ? sum / n : 0;
}

/** One reactor frame at timeline sample `point`. One spectrum serves every view (absorbance ∝ concentration × path). */
export function reactorFrameAt(sim: SimulationResult, point: TimelinePoint, spark: SparkGrid): ReactorFrame {
  const spec = getSpectrumAt(sim, point.t, { dilutionFactor: 1, pathCm: 1 });
  const perCm = spec.absorbance;
  const flaskPath = VIEWS.flaskPath.value;
  const flask = spectrumToSRGB(perCm, flaskPath);
  const vial = vialView(sim);
  const diluted = perCm.map((a) => a / vial.dilutionFactor);
  const sparkValues: number[] = [];
  for (let w = spark.min; w <= spark.max + 1e-9; w += spark.step) {
    const i = Math.round((w - WL_MIN_NM) / WL_STEP_NM);
    sparkValues.push((diluted[i] as number) * vial.pathCm);
  }
  return {
    t: point.t,
    state: point,
    flaskHex: flask.hex,
    lab: { L: flask.lab.L, C: flask.lab.C, h: flask.lab.h },
    vialHex: spectrumToSRGB(diluted, vial.pathCm).hex,
    meanAbsorbance: meanVisibleAbsorbance(WAVELENGTHS_NM, perCm) * flaskPath,
    scattering: scatteringFromSpectrum(sim, spec, TYNDALL.laserWavelength.value),
    spark: sparkValues,
  };
}

/**
 * Reactor frames for every timeline sample at or after `fromT` (s). The
 * reactor computes them once per run (and again from the moment of an
 * intervention) instead of running Mie every animation frame.
 */
export function reactorFrames(sim: SimulationResult, spark: SparkGrid, fromT = 0): ReactorFrame[] {
  return sim.points.filter((p) => p.t >= fromT - 1e-9).map((p) => reactorFrameAt(sim, p, spark));
}
