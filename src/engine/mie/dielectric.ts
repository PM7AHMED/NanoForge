import { CONSTANTS } from '../../data/constants';
import { DRUDE } from '../../data/drude';
import type { MetalId } from '../../data/metals';
import { Complex } from './complex';
import { nkOnGrid } from './opticalConstants';

/** Photon energy ħω in eV for a vacuum wavelength in nm. */
export function photonEnergyEv(wlNm: number): number {
  return CONSTANTS.hcEvNm.value / wlNm;
}

/** ε = (n + ik)². */
export function epsilonFromNk(n: number, k: number): Complex {
  return new Complex(n * n - k * k, 2 * n * k);
}

/** Size-dependent damping ħγ(r) = ħγ_bulk + A·ħvF / r, in eV. */
export function sizeDampingEv(metal: MetalId, radiusNm: number, dampingA: number): number {
  const p = DRUDE[metal];
  if (!p) throw new Error(`no Drude parameters for ${metal}`);
  const hbarVfOverR = (CONSTANTS.hbarEvS.value * p.fermiVelocity.value) / (radiusNm * 1e-9);
  return p.bulkDamping.value + dampingA * hbarVfOverR;
}

/** Drude term ωp² / (ω² + iγω), all energies in eV. */
function drudeTerm(plasmaEv: number, energyEv: number, dampingEv: number): Complex {
  return Complex.realDiv(plasmaEv * plasmaEv, new Complex(energyEv * energyEv, dampingEv * energyEv));
}

/**
 * Dielectric function of a particle of radius r, at one grid wavelength.
 *
 *   ε(ω, r) = ε_bulk(ω) + ωp²/(ω² + iγ_bulk·ω) − ωp²/(ω² + iγ(r)·ω)
 *
 * The bulk Drude damping already contained in the measured ε_bulk is
 * swapped for the size-dependent damping γ(r) (electron scattering at the
 * particle surface, Kreibig & Vollmer 1995).
 *
 * Simplification: no size correction for Pt. Its measured ε is dominated by
 * interband transitions and strong bulk damping, so extra surface damping
 * changes the featureless Pt spectrum very little, and reliable free-electron
 * parameters for Pt are not well established. Pt uses ε_bulk at every size.
 *
 * @param gridIndex index into the 200–900 nm grid
 */
export function particleEpsilon(
  metal: MetalId,
  gridIndex: number,
  radiusNm: number,
  dampingA: number,
): Complex {
  const nk = nkOnGrid(metal);
  const eps = epsilonFromNk(nk.n[gridIndex] as number, nk.k[gridIndex] as number);
  const p = DRUDE[metal];
  if (!p) return eps;
  const e = photonEnergyEv(nk.wl[gridIndex] as number);
  const wp = p.plasmaEnergy.value;
  return eps
    .add(drudeTerm(wp, e, p.bulkDamping.value))
    .sub(drudeTerm(wp, e, sizeDampingEv(metal, radiusNm, dampingA)));
}
