import type { MetalId } from '../../data/metals';
import { OPTICAL_DATA } from '../../data/optical';
import { WAVELENGTHS_NM } from './grid';
import { pchip } from './interpolate';

export interface NkGrid {
  /** Wavelengths, nm (the simulation grid). */
  wl: readonly number[];
  n: Float64Array;
  k: Float64Array;
}

const cache = new Map<MetalId, NkGrid>();

/** Bulk n and k of a metal interpolated onto the 200–900 nm, 1 nm grid. */
export function nkOnGrid(metal: MetalId): NkGrid {
  const hit = cache.get(metal);
  if (hit) return hit;
  const rows = OPTICAL_DATA[metal].data;
  const xs = rows.map((r) => r.wl_nm);
  const grid: NkGrid = {
    wl: WAVELENGTHS_NM,
    n: pchip(
      xs,
      rows.map((r) => r.n),
      WAVELENGTHS_NM,
    ),
    k: pchip(
      xs,
      rows.map((r) => r.k),
      WAVELENGTHS_NM,
    ),
  };
  cache.set(metal, grid);
  return grid;
}
