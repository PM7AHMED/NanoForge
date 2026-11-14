import type { Quantity } from './types';

const SRC_CODATA =
  'CODATA 2018 recommended values (Tiesinga et al., Rev. Mod. Phys. 93, 025010 (2021)); NIST physics.nist.gov/constants';

/** Physical constants used by the engine. */
export const CONSTANTS = {
  /** Avogadro constant, 1/mol (exact in the 2019 SI). */
  avogadro: { value: 6.02214076e23, unit: '1/mol', source: SRC_CODATA, isApproximate: false },
  /** h·c expressed in eV·nm, so photon energy E = hc / λ. */
  hcEvNm: { value: 1239.84198, unit: 'eV·nm', source: SRC_CODATA, isApproximate: false },
  /** Reduced Planck constant in eV·s. */
  hbarEvS: { value: 6.582119569e-16, unit: 'eV·s', source: SRC_CODATA, isApproximate: false },
  /** Molar gas constant R = N_A·k, J/(mol·K) (exact in the 2019 SI). */
  gasConstant: { value: 8.314462618, unit: 'J/(mol·K)', source: SRC_CODATA, isApproximate: false },
} satisfies Record<string, Quantity>;
