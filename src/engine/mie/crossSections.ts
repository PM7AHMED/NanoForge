import type { MetalId } from '../../data/metals';
import { WATER } from '../../data/medium';
import { bhmie } from './bhmie';
import { particleEpsilon } from './dielectric';
import { WAVELENGTHS_NM } from './grid';

/** Cross-sections of one sphere on the wavelength grid, nm². */
export interface CrossSections {
  ext: Float64Array;
  sca: Float64Array;
  abs: Float64Array;
}

/** Refractive index of the medium when none is given: water. */
export const DEFAULT_MEDIUM_INDEX = WATER.refractiveIndex.value;

/**
 * Cross-sections of a single sphere of diameter d, C = Q·πr², in a
 * non-absorbing medium of refractive index `nMedium` (default: water).
 * Uncached; use crossSectionsCached in the hot path.
 */
export function sphereCrossSections(
  metal: MetalId,
  diameterNm: number,
  dampingA: number,
  nMedium: number = DEFAULT_MEDIUM_INDEX,
): CrossSections {
  if (!(diameterNm > 0)) throw new RangeError(`diameter must be > 0, got ${diameterNm}`);
  if (!(nMedium >= 1)) throw new RangeError(`medium index must be ≥ 1, got ${nMedium}`);
  const nMed = nMedium;
  const r = diameterNm / 2;
  const area = Math.PI * r * r;
  const len = WAVELENGTHS_NM.length;
  const ext = new Float64Array(len);
  const sca = new Float64Array(len);
  const abs = new Float64Array(len);

  for (let i = 0; i < len; i++) {
    const wl = WAVELENGTHS_NM[i] as number;
    const x = (2 * Math.PI * r * nMed) / wl;
    const m = particleEpsilon(metal, i, r, dampingA).sqrt().scale(1 / nMed);
    const q = bhmie(x, m);
    ext[i] = q.qext * area;
    sca[i] = q.qsca * area;
    abs[i] = q.qabs * area;
  }
  return { ext, sca, abs };
}

/**
 * Cache keyed by (metal, diameter rounded to 0.1 nm, A rounded to 0.001,
 * medium index rounded to 0.0001).
 * Insertion-ordered Map used as an LRU: each entry is about 17 kB.
 */
const MAX_ENTRIES = 600;
const cache = new Map<string, CrossSections>();

/** Diameter actually computed for a requested diameter (cache resolution 0.1 nm). */
export function cacheDiameter(diameterNm: number): number {
  return Math.max(0.1, Math.round(diameterNm * 10) / 10);
}

export function crossSectionsCached(
  metal: MetalId,
  diameterNm: number,
  dampingA: number,
  nMedium: number = DEFAULT_MEDIUM_INDEX,
): CrossSections {
  const d = cacheDiameter(diameterNm);
  const key = `${metal}|${d.toFixed(1)}|${dampingA.toFixed(3)}|${nMedium.toFixed(4)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const value = sphereCrossSections(metal, d, dampingA, nMedium);
  cache.set(key, value);
  if (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return value;
}

export function clearCrossSectionCache(): void {
  cache.clear();
}

export function crossSectionCacheSize(): number {
  return cache.size;
}
