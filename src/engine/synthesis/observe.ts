import { EXPERIMENTS } from '../../data/experiments';
import { AGGREGATE_BANDS, PRECURSOR_BANDS, TYNDALL, VIEWS } from '../../data/synthesis';
import { spectrumToSRGB, type SrgbColor } from '../color/srgb';
import { broadenInEnergy } from '../mie/broadening';
import { WAVELENGTHS_NM, WL_MIN_NM, WL_STEP_NM } from '../mie/grid';
import { findLambdaMax } from '../mie/peaks';
import { spectrum } from '../mie/spectrum';
import { dilutionFactorOf } from './setup';
import type { SimulationResult, TimelinePoint } from './types';

/** How the colloid is looked at: dilution of the sample and light path through it. */
export interface ViewOptions {
  /** Total volume ÷ sample volume (1 = undiluted). */
  dilutionFactor: number;
  /** Path length, cm. */
  pathCm: number;
}

/** The reaction flask: undiluted colloid, ≈3 cm path. */
export function flaskView(): ViewOptions {
  return { dilutionFactor: 1, pathCm: VIEWS.flaskPath.value };
}

/** An aliquot vial / cuvette: the experiment's UV-Vis dilution, 1 cm path. */
export function vialView(sim: Pick<SimulationResult, 'experimentId'>): ViewOptions {
  return { dilutionFactor: dilutionFactorOf(EXPERIMENTS[sim.experimentId]), pathCm: VIEWS.vialPath.value };
}

/**
 * Timeline state at any time t (s), linearly interpolated between samples.
 * The status is that of the sample at or before t.
 */
export function stateAt(sim: Pick<SimulationResult, 'points'>, t: number): TimelinePoint {
  const pts = sim.points;
  if (pts.length === 0) throw new Error('empty timeline');
  const first = pts[0] as TimelinePoint;
  const last = pts[pts.length - 1] as TimelinePoint;
  if (t <= first.t) return first;
  if (t >= last.t) return last;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((pts[mid] as TimelinePoint).t <= t) lo = mid;
    else hi = mid;
  }
  const a = pts[lo] as TimelinePoint;
  const b = pts[hi] as TimelinePoint;
  const f = (t - a.t) / (b.t - a.t);
  const mix = (x: number, y: number) => x + f * (y - x);
  return {
    t,
    X: mix(a.X, b.X),
    dMedian: mix(a.dMedian, b.dMedian),
    sigmaG: mix(a.sigmaG, b.sigmaG),
    particlesPerL: mix(a.particlesPerL, b.particlesPerL),
    status: a.status,
    aggFraction: mix(a.aggFraction, b.aggFraction),
    settledFraction: mix(a.settledFraction, b.settledFraction),
    precursorRemaining: mix(a.precursorRemaining, b.precursorRemaining),
    temperatureK: mix(a.temperatureK, b.temperatureK),
    broadeningEv: mix(a.broadeningEv, b.broadeningEv),
  };
}

export interface SpectrumAt {
  /** Wavelengths, nm (200–900, 1 nm). */
  wl: Float64Array;
  /** Total decadic absorbance = particles + precursor + aggregates. */
  absorbance: Float64Array;
  parts: {
    /** Isolated particles: Mie calculation (plus the Ag broadening). */
    particles: Float64Array;
    /** Remaining precursor ions: Gaussian band with a literature ε. */
    precursor: Float64Array;
    /** Aggregates: empirical Lorentzian band, qualitative only. */
    aggregates: Float64Array;
  };
  /** C_sca/C_ext of the particles' Mie spectrum (0 before nucleation). */
  particleScatteringFraction: Float64Array;
  state: TimelinePoint;
}

interface ParticleOptics {
  /** Molar extinction, L/(mol·cm) per mole of metal. */
  molar: Float64Array;
  /** Share of the extinction that is scattering, C_sca/C_ext (0–1). */
  scatteringFraction: Float64Array;
}

/**
 * Molar extinction of the isolated particles, L/(mol·cm) per mole of metal,
 * at the given state (Mie, then the Ag inhomogeneous broadening), with the
 * scattering share of the unbroadened Mie result.
 */
function particleOptics(sim: Pick<SimulationResult, 'metal' | 'optics'>, s: TimelinePoint): ParticleOptics | null {
  if (!(s.dMedian > 0)) return null;
  const mie = spectrum({
    metal: sim.metal,
    dMedian: s.dMedian,
    sigmaG: s.sigmaG,
    metalMolPerL: 1,
    pathCm: 1,
    dilutionFactor: 1,
    dampingA: sim.optics.dampingA,
    nLocal: sim.optics.nLocal,
  });
  const molar = s.broadeningEv > 0 ? broadenInEnergy(WAVELENGTHS_NM, mie.absorbance, s.broadeningEv) : mie.absorbance;
  return { molar, scatteringFraction: mie.scatteringFraction };
}

/**
 * UV-Vis spectrum of the colloid at time t: isolated particles (Mie) +
 * remaining precursor (Gaussian, ε from the literature) + aggregates
 * (empirical Lorentzian ∝ aggregated metal; NOT a Mie calculation).
 * Settled metal no longer contributes.
 */
export function getSpectrumAt(sim: SimulationResult, t: number, view: ViewOptions): SpectrumAt {
  return spectrumOfState(sim, stateAt(sim, t), view);
}

/**
 * UV-Vis spectrum of a given state of the colloid (e.g. the snapshot stored
 * with an aliquot when it was drawn). `sim` only supplies the metal, its
 * total concentration and the optics, which do not depend on the events.
 */
export function spectrumOfState(
  sim: Pick<SimulationResult, 'metal' | 'metalMolPerL' | 'optics'>,
  s: TimelinePoint,
  view: ViewOptions,
): SpectrumAt {
  const { dilutionFactor, pathCm } = view;
  if (!(dilutionFactor >= 1)) throw new RangeError('dilution factor must be ≥ 1');
  if (!(pathCm > 0)) throw new RangeError('path length must be > 0');
  const len = WAVELENGTHS_NM.length;
  const cMetal = sim.metalMolPerL / dilutionFactor; // in the cuvette, mol/L
  const aggBand = AGGREGATE_BANDS[sim.metal];

  const particles = new Float64Array(len);
  const precursor = new Float64Array(len);
  const aggregates = new Float64Array(len);

  // Without an aggregate band (Pt), suspended aggregates keep the particles' own spectrum.
  const isolatedShare = Math.max(0, 1 - s.aggFraction - s.settledFraction) + (aggBand ? 0 : s.aggFraction);
  const optics = s.X > 0 ? particleOptics(sim, s) : null;
  const molar = optics?.molar ?? null;
  if (molar) {
    const c = cMetal * s.X * isolatedShare;
    for (let i = 0; i < len; i++) particles[i] = (molar[i] as number) * c * pathCm;
  }

  const band = PRECURSOR_BANDS[sim.metal];
  if (band && s.precursorRemaining > 0) {
    const peak = band.molarAbsorptivity.value * cMetal * s.precursorRemaining * pathCm;
    const sd = band.fwhm.value / (2 * Math.sqrt(2 * Math.LN2));
    for (let i = 0; i < len; i++) {
      const z = ((WAVELENGTHS_NM[i] as number) - band.center.value) / sd;
      precursor[i] = peak * Math.exp(-0.5 * z * z);
    }
  }

  if (aggBand && molar && s.aggFraction > 0) {
    // Peak molar extinction of the band = relativeStrength × the particles' plasmon peak.
    const plasmon = findLambdaMax(WAVELENGTHS_NM, molar)?.value ?? Math.max(...molar);
    const peak = aggBand.relativeStrength.value * plasmon * cMetal * s.X * s.aggFraction * pathCm;
    const half = aggBand.fwhm.value / 2;
    for (let i = 0; i < len; i++) {
      const u = ((WAVELENGTHS_NM[i] as number) - aggBand.center.value) / half;
      aggregates[i] = peak / (1 + u * u);
    }
  }

  const absorbance = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    absorbance[i] = (particles[i] as number) + (precursor[i] as number) + (aggregates[i] as number);
  }
  return {
    wl: Float64Array.from(WAVELENGTHS_NM),
    absorbance,
    parts: { particles, precursor, aggregates },
    particleScatteringFraction: optics?.scatteringFraction ?? new Float64Array(len),
    state: s,
  };
}

/** Colour of the colloid at time t seen through `view` (D65 light, sRGB). */
export function getColorAt(sim: SimulationResult, t: number, view: ViewOptions): SrgbColor {
  return colorOfState(sim, stateAt(sim, t), view);
}

/** Colour of a given state of the colloid seen through `view` (D65 light, sRGB). */
export function colorOfState(
  sim: Pick<SimulationResult, 'metal' | 'metalMolPerL' | 'optics'>,
  s: TimelinePoint,
  view: ViewOptions,
): SrgbColor {
  const perCm = spectrumOfState(sim, s, { dilutionFactor: view.dilutionFactor, pathCm: 1 }).absorbance;
  return spectrumToSRGB(perCm, view.pathCm);
}

/** Light scattering of the colloid at one wavelength (the Tyndall effect). Undiluted colloid. */
export interface Scattering {
  wavelengthNm: number;
  /** Isolated particles per cm³. */
  particlesPerCm3: number;
  /** Mean scattering cross-section of an isolated particle, cm² (Mie, number-weighted). */
  cScaCm2: number;
  /** N·C_sca of the isolated particles, cm⁻¹. */
  muParticles: number;
  /**
   * Scattering coefficient of the suspended aggregates, cm⁻¹: their extinction
   * × TYNDALL.aggregateScatteringShare. Qualitative, NOT a Mie calculation.
   */
  muAggregates: number;
  /** Total scattering coefficient, cm⁻¹. */
  mu: number;
  /** Decadic extinction per cm at this wavelength (everything in the colloid). */
  absorbancePerCm: number;
}

/**
 * Scattering at `wavelengthNm` from a spectrum computed with
 * `getSpectrumAt(sim, t, { dilutionFactor: 1, pathCm: 1 })`.
 *
 *   μ_particles = N·⟨C_sca⟩ = ln10 · A_particles(λ) · C_sca/C_ext
 *   μ_aggregates = ln10 · A_aggregates(λ) · s_agg
 *
 * Pt has no aggregate band, so its suspended aggregates sit in the particle
 * part of the spectrum; that share is moved to the aggregate term here.
 */
export function scatteringFromSpectrum(sim: SimulationResult, spec: SpectrumAt, wavelengthNm: number): Scattering {
  const i = Math.round((wavelengthNm - WL_MIN_NM) / WL_STEP_NM);
  if (!(i >= 0 && i < spec.wl.length)) throw new RangeError(`wavelength ${wavelengthNm} nm is off the grid`);
  const s = spec.state;
  const share = TYNDALL.aggregateScatteringShare.value;
  const iso = Math.max(0, 1 - s.aggFraction - s.settledFraction);
  const hasBand = AGGREGATE_BANDS[sim.metal] !== undefined;
  const particleShare = iso + (hasBand ? 0 : s.aggFraction);
  const aParticles = spec.parts.particles[i] as number;
  const aIsolated = particleShare > 0 ? (aParticles * iso) / particleShare : 0;
  const aAggregates = hasBand
    ? (spec.parts.aggregates[i] as number)
    : particleShare > 0
      ? (aParticles * s.aggFraction) / particleShare
      : 0;
  const muParticles = Math.LN10 * aIsolated * (spec.particleScatteringFraction[i] as number);
  const muAggregates = Math.LN10 * aAggregates * share;
  const particlesPerCm3 = s.particlesPerL / 1000;
  return {
    wavelengthNm,
    particlesPerCm3,
    cScaCm2: particlesPerCm3 > 0 ? muParticles / particlesPerCm3 : 0,
    muParticles,
    muAggregates,
    mu: muParticles + muAggregates,
    absorbancePerCm: spec.absorbance[i] as number,
  };
}

/** Scattering of the undiluted colloid at time t and one wavelength (nm). */
export function getScatteringAt(sim: SimulationResult, t: number, wavelengthNm: number): Scattering {
  return scatteringFromSpectrum(sim, getSpectrumAt(sim, t, { dilutionFactor: 1, pathCm: 1 }), wavelengthNm);
}
