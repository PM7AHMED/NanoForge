import type { Quantity } from './types';

export type MetalId = 'Ag' | 'Au' | 'Pt';

export interface Metal {
  id: MetalId;
  symbol: string;
  nameAr: string;
  nameEn: string;
  structure: 'fcc';
  /** Molar mass, g/mol. */
  molarMass: Quantity;
  /** Bulk density near room temperature, g/cm³. */
  density: Quantity;
  /** fcc lattice parameter a, nm. */
  latticeParameter: Quantity;
}

const SRC_ATOMIC_WEIGHT =
  'IUPAC Standard Atomic Weights 2021 (Prohaska et al., Pure Appl. Chem. 94 (2022) 573), rounded to 2 decimals';
const SRC_DENSITY =
  'Callister & Rethwisch, Materials Science and Engineering: An Introduction, Appendix B (room-temperature density values)';
const SRC_LATTICE =
  'CRC Handbook of Chemistry and Physics, Section 12: Crystal Structures and Lattice Parameters of Allotropes of the Elements (H. W. King), rounded to 4 significant figures';

export const METALS: Record<MetalId, Metal> = {
  Ag: {
    id: 'Ag',
    symbol: 'Ag',
    nameAr: 'الفضة',
    nameEn: 'Silver',
    structure: 'fcc',
    molarMass: { value: 107.87, unit: 'g/mol', source: SRC_ATOMIC_WEIGHT, isApproximate: false },
    density: { value: 10.49, unit: 'g/cm³', source: SRC_DENSITY, isApproximate: false },
    latticeParameter: { value: 0.4086, unit: 'nm', source: SRC_LATTICE, isApproximate: false },
  },
  Au: {
    id: 'Au',
    symbol: 'Au',
    nameAr: 'الذهب',
    nameEn: 'Gold',
    structure: 'fcc',
    molarMass: { value: 196.97, unit: 'g/mol', source: SRC_ATOMIC_WEIGHT, isApproximate: false },
    density: { value: 19.32, unit: 'g/cm³', source: SRC_DENSITY, isApproximate: false },
    latticeParameter: { value: 0.4078, unit: 'nm', source: SRC_LATTICE, isApproximate: false },
  },
  Pt: {
    id: 'Pt',
    symbol: 'Pt',
    nameAr: 'البلاتين',
    nameEn: 'Platinum',
    structure: 'fcc',
    molarMass: { value: 195.08, unit: 'g/mol', source: SRC_ATOMIC_WEIGHT, isApproximate: false },
    density: { value: 21.45, unit: 'g/cm³', source: SRC_DENSITY, isApproximate: false },
    latticeParameter: { value: 0.3924, unit: 'nm', source: SRC_LATTICE, isApproximate: false },
  },
};

export const METAL_IDS: readonly MetalId[] = ['Ag', 'Au', 'Pt'];

/** Nearest-neighbour distance in an fcc crystal, nm: a / √2. */
export function nearestNeighbour(metal: Metal): number {
  return metal.latticeParameter.value / Math.SQRT2;
}

/** Spacing of the {111} planes in an fcc crystal, nm: a / √3. */
export function d111(metal: Metal): number {
  return metal.latticeParameter.value / Math.sqrt(3);
}
