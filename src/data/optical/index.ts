import type { MetalId } from '../metals';
import ag from './ag.json';
import au from './au.json';
import pt from './pt.json';

/**
 * Tabulated optical constants of the bulk metals, converted from the
 * refractiveindex.info database by scripts/fetch-optical.mjs.
 * Never edit the JSON files by hand: re-run the script.
 */
export interface NkPoint {
  wl_nm: number;
  n: number;
  k: number;
}

export interface OpticalDataset {
  metal: string;
  reference: string;
  doi: string;
  comment: string;
  sourceUrl: string;
  fileUrl: string;
  commit: string;
  downloadedAt: string;
  license: string;
  pointsInSource: number;
  data: NkPoint[];
}

export const OPTICAL_DATA: Record<MetalId, OpticalDataset> = {
  Ag: ag,
  Au: au,
  Pt: pt,
};
