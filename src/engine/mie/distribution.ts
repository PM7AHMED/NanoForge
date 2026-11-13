import { CONSTANTS } from '../../data/constants';
import type { Metal } from '../../data/metals';

/**
 * Number-weighted lognormal size distribution, discretised into bins.
 * `weights` are number fractions and sum to 1.
 */
export interface SizeBins {
  /** Bin-centre diameters, nm. */
  diameters: number[];
  /** Number fraction of particles in each bin. */
  weights: number[];
}

export const MIN_BINS = 40;

/**
 * Bins a lognormal distribution with median diameter `dMedian` (nm) and
 * geometric standard deviation `sigmaG` (≥ 1) over d·σg⁻³ … d·σg³ (±3σ in
 * ln d), with bins of equal width in ln d. The truncated tails (0.27 % of
 * the particles) are renormalised away. σg = 1 means monodisperse.
 */
export function lognormalBins(dMedian: number, sigmaG: number, bins = 48): SizeBins {
  if (!(dMedian > 0)) throw new RangeError(`median diameter must be > 0, got ${dMedian}`);
  if (!(sigmaG >= 1)) throw new RangeError(`σg must be ≥ 1, got ${sigmaG}`);
  if (sigmaG === 1) return { diameters: [dMedian], weights: [1] };
  const count = Math.max(MIN_BINS, Math.round(bins));

  const lnS = Math.log(sigmaG);
  const lnMid = Math.log(dMedian);
  const lo = lnMid - 3 * lnS;
  const width = (6 * lnS) / count;

  const diameters: number[] = [];
  const weights: number[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const lnD = lo + (i + 0.5) * width;
    const z = (lnD - lnMid) / lnS;
    const w = Math.exp(-0.5 * z * z);
    diameters.push(Math.exp(lnD));
    weights.push(w);
    total += w;
  }
  return { diameters, weights: weights.map((w) => w / total) };
}

/** Number-weighted mean particle volume of the binned distribution, nm³. */
export function meanParticleVolumeNm3(bins: SizeBins): number {
  let v = 0;
  bins.diameters.forEach((d, i) => {
    v += (bins.weights[i] as number) * (Math.PI / 6) * d ** 3;
  });
  return v;
}

/** Atoms in one sphere of diameter d (nm): ρ·(π/6)d³·N_A / M. */
export function atomsPerParticle(metal: Metal, diameterNm: number): number {
  const volumeCm3 = (Math.PI / 6) * diameterNm ** 3 * 1e-21;
  return (metal.density.value * volumeCm3 * CONSTANTS.avogadro.value) / metal.molarMass.value;
}

/**
 * Particle number density, particles per cm³.
 * The reduced metal is shared out over particles of the distribution's mean
 * volume (not the volume at the median diameter, which would overestimate
 * the number of particles for a broad distribution).
 *
 * @param molReduced   moles of reduced metal
 * @param totalVolumeL total liquid volume, L
 */
export function particleNumberDensity(
  metal: Metal,
  molReduced: number,
  totalVolumeL: number,
  bins: SizeBins,
): number {
  if (!(totalVolumeL > 0)) throw new RangeError('volume must be > 0');
  const massG = molReduced * metal.molarMass.value;
  const particleMassG = metal.density.value * meanParticleVolumeNm3(bins) * 1e-21;
  const particles = massG / particleMassG;
  return particles / (totalVolumeL * 1000);
}
