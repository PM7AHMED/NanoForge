import type { MetalId } from './metals';
import type { Quantity } from './types';

/**
 * Free-electron (Drude) parameters used to correct the bulk dielectric
 * function for small particles (surface scattering of the conduction
 * electrons). See src/engine/mie/dielectric.ts.
 *
 * Only Ag and Au have them: no size correction is applied to Pt (see the
 * comment in dielectric.ts).
 */
export interface DrudeParams {
  /** Plasma energy ħωp, eV. */
  plasmaEnergy: Quantity;
  /** Bulk damping ħγ_bulk, eV. */
  bulkDamping: Quantity;
  /** Fermi velocity vF, m/s. */
  fermiVelocity: Quantity;
}

const SRC_DRUDE =
  'Kreibig & Vollmer, Optical Properties of Metal Clusters (Springer, 1995), and common literature values';

export const DRUDE: Partial<Record<MetalId, DrudeParams>> = {
  Ag: {
    plasmaEnergy: { value: 9.17, unit: 'eV', source: SRC_DRUDE, isApproximate: true },
    bulkDamping: { value: 0.021, unit: 'eV', source: SRC_DRUDE, isApproximate: true },
    fermiVelocity: { value: 1.39e6, unit: 'm/s', source: SRC_DRUDE, isApproximate: true },
  },
  Au: {
    plasmaEnergy: { value: 9.03, unit: 'eV', source: SRC_DRUDE, isApproximate: true },
    bulkDamping: { value: 0.072, unit: 'eV', source: SRC_DRUDE, isApproximate: true },
    fermiVelocity: { value: 1.4e6, unit: 'm/s', source: SRC_DRUDE, isApproximate: true },
  },
};

/**
 * Surface-damping factor A in γ(r) = γ_bulk + A·vF / r. Dimensionless.
 * Its value depends on the model and on the particle surface, so it is a
 * tunable parameter. The default is used for Au (Pt has no size
 * correction); Ag–MSA uses its own calibrated value (src/data/synthesis.ts).
 */
export const DAMPING_A = {
  default: 1.0,
  min: 0.5,
  max: 3,
  step: 0.05,
  unit: '1',
  source:
    'Kreibig & Vollmer 1995: A of order 1; used for Au, whose Turkevich peak (517–523 nm) it reproduces. Ag–MSA uses its calibrated A (src/data/synthesis.ts)',
  isApproximate: true,
} as const;
