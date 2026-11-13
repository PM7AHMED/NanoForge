import type { Quantity } from './types';

/**
 * The colloid's surrounding medium.
 *
 * Simplification: water is given one constant refractive index over the
 * whole 200–900 nm range. Its real dispersion (about 1.37 near 200 nm down to
 * 1.33 in the red) is ignored. This shifts plasmon peaks by only a few nm,
 * and the reference experiments are all compared in water.
 */
export const WATER = {
  refractiveIndex: {
    value: 1.333,
    unit: '1',
    source:
      'IAPWS Release on the Refractive Index of Ordinary Water Substance (R9-97): n ≈ 1.333 at 589 nm and 20–25 °C; dispersion ignored',
    isApproximate: true,
  },
} satisfies Record<string, Quantity>;
