import { CONSTANTS } from '../../data/constants';

/** FWHM of a Gaussian = 2·√(2 ln 2)·σ. */
const FWHM_PER_SIGMA = 2 * Math.sqrt(2 * Math.LN2);

/**
 * Gaussian convolution of a spectrum in photon energy.
 *
 * Inhomogeneous broadening (a spread of particle shapes and ligand-shell
 * environments) spreads resonance energies, so the kernel is a Gaussian in
 * E = hc/λ with the given full width at half maximum in eV, not in
 * wavelength. Each output point is the kernel-weighted mean of the input
 * over |dE| (trapezoid weights), renormalised so that the grid edges are not
 * pulled toward zero.
 *
 * @param wlNm   ascending wavelengths, nm
 * @param y      values on that grid
 * @param fwhmEv Gaussian FWHM in eV; ≤ 0 returns a copy of y
 */
export function broadenInEnergy(
  wlNm: ArrayLike<number>,
  y: ArrayLike<number>,
  fwhmEv: number,
): Float64Array {
  const len = y.length;
  const out = Float64Array.from(y as ArrayLike<number>);
  if (!(fwhmEv > 0) || len < 2) return out;

  const hc = CONSTANTS.hcEvNm.value;
  const e = new Float64Array(len);
  for (let i = 0; i < len; i++) e[i] = hc / (wlNm[i] as number);
  // |dE| attached to each point (half the distance to each neighbour).
  const de = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    const lo = e[Math.max(0, i - 1)] as number;
    const hi = e[Math.min(len - 1, i + 1)] as number;
    de[i] = Math.abs(hi - lo) / (i === 0 || i === len - 1 ? 1 : 2);
  }

  const sigma = fwhmEv / FWHM_PER_SIGMA;
  const reach = 4 * sigma;
  for (let i = 0; i < len; i++) {
    const ei = e[i] as number;
    let num = 0;
    let den = 0;
    for (let j = 0; j < len; j++) {
      const d = (e[j] as number) - ei;
      if (d > reach || d < -reach) continue;
      const w = Math.exp(-0.5 * (d / sigma) ** 2) * (de[j] as number);
      num += w * (y[j] as number);
      den += w;
    }
    out[i] = den > 0 ? num / den : (y[i] as number);
  }
  return out;
}
