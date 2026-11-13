#!/usr/bin/env node
/**
 * Downloads the tabulated optical constants (n, k) from the public
 * refractiveindex.info database and converts them to
 * src/data/optical/{ag,au,pt}.json as [{ wl_nm, n, k }].
 *
 * Usage:  node scripts/fetch-optical.mjs [commit-sha]
 *
 * The files are fetched from a pinned commit so the recorded URL always
 * points at exactly the data that was converted. Only the numeric rows of
 * the "tabulated nk" block are read; nothing in the downloaded file is
 * executed or evaluated.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'polyanskiy/refractiveindex.info-database';
const DEFAULT_COMMIT = 'e6d15e364f70de1cad8a96a20f75689f2fba8b21';

/** Keep the source points that bracket the 200–900 nm simulation grid, with margin. */
const KEEP_MIN_NM = 150;
const KEEP_MAX_NM = 1000;

const SOURCES = [
  {
    out: 'ag.json',
    metal: 'Ag',
    path: 'database/data/main/Ag/nk/Johnson.yml',
    reference: 'P. B. Johnson and R. W. Christy, Optical constants of the noble metals, Phys. Rev. B 6, 4370–4379 (1972)',
    doi: '10.1103/PhysRevB.6.4370',
  },
  {
    out: 'au.json',
    metal: 'Au',
    path: 'database/data/main/Au/nk/Johnson.yml',
    reference: 'P. B. Johnson and R. W. Christy, Optical constants of the noble metals, Phys. Rev. B 6, 4370–4379 (1972)',
    doi: '10.1103/PhysRevB.6.4370',
  },
  {
    out: 'pt.json',
    metal: 'Pt',
    // Werner et al. publish two Pt datasets: experimental (Werner.yml, from
    // REELS spectra) and DFT (Werner-DFT.yml). The experimental set has a
    // one-point feature at 381 nm that puts a spurious bump in the spectrum of
    // small Pt particles, which are observed to rise smoothly toward the UV.
    // The DFT set from the same paper does not, so it is used here.
    //
    // Pt datasets compared at the pinned commit (BHMIE, water n = 1.333,
    // monodisperse 3 nm and 5 nm spheres, n and k interpolated with PCHIP,
    // Qext checked between 350 and 800 nm; checked 2026-11-14):
    //
    //   dataset      source range   local max 350–800   Qext(350) / Qext(800), 3 nm
    //   Werner       18–2480 nm     yes, 382 nm         7.16e-2 / 8.07e-4
    //   Werner-DFT   18–2480 nm     none, monotonic     7.25e-2 / 5.69e-3
    //   Rakic-BB     248–12398 nm   none, monotonic     9.44e-2 / 9.80e-3
    //   Rakic-LD     248–12398 nm   none, monotonic     9.51e-2 / 9.79e-3
    //
    // Rakić et al. 1998 (Appl. Opt. 37, 5271, doi:10.1364/AO.37.005271) fit
    // Brendel-Bormann / Lorentz-Drude models to measured data and would be
    // preferred, but the fit range ends at 5 eV, so its tables stop at 248 nm
    // and cannot cover the 200–248 nm part of the grid. Splicing it onto
    // Werner-DFT would leave a step at 248 nm (n 1.50 vs 1.20, k 1.68 vs 1.98),
    // and evaluating the model above 5 eV would be extrapolation. Werner-DFT is
    // kept because it is the only dataset here that covers the whole grid with
    // no false peak. Both Rakić fits agree with it on the shape (smooth rise
    // toward the UV), so that result does not depend on the dataset chosen.
    path: 'database/data/main/Pt/nk/Werner-DFT.yml',
    reference:
      'W. S. M. Werner, K. Glantschnig and C. Ambrosch-Draxl, Optical constants and inelastic electron-scattering data for 17 elemental metals, J. Phys. Chem. Ref. Data 38, 1013–1092 (2009) — DFT dataset',
    doi: '10.1063/1.3243762',
  },
];

/** Reads the rows "wavelength_um n k" of a `type: tabulated nk` block. */
function parseTabulatedNk(text) {
  const lines = text.split(/\r?\n/);
  const typeLine = lines.findIndex((l) => /type:\s*tabulated nk/.test(l));
  if (typeLine < 0) throw new Error('no "tabulated nk" block');
  const rows = [];
  for (const line of lines.slice(typeLine + 1)) {
    if (/^\s*data:\s*\|/.test(line)) continue;
    const m = line.match(/^\s+([0-9.eE+-]+)\s+([0-9.eE+-]+)\s+([0-9.eE+-]+)\s*$/);
    if (!m) {
      if (rows.length) break; // end of the block
      continue;
    }
    const [wlUm, n, k] = m.slice(1).map(Number);
    if (![wlUm, n, k].every(Number.isFinite)) throw new Error(`bad row: ${line}`);
    rows.push({ wl_nm: Number((wlUm * 1000).toFixed(4)), n, k });
  }
  if (rows.length < 10) throw new Error(`only ${rows.length} rows parsed`);
  return rows;
}

function extractComment(text) {
  const m = text.match(/COMMENTS:\s*\|\s*\n((?:\s{4}.*\n?)+)/);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

async function main() {
  const commit = process.argv[2] ?? DEFAULT_COMMIT;
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('commit must be a 40-character sha');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const outDir = join(root, 'src', 'data', 'optical');
  await mkdir(outDir, { recursive: true });
  const downloadedAt = new Date().toISOString().slice(0, 10);

  for (const src of SOURCES) {
    const sourceUrl = `https://raw.githubusercontent.com/${REPO}/${commit}/${src.path}`;
    const res = await fetch(sourceUrl);
    if (!res.ok) throw new Error(`${res.status} for ${sourceUrl}`);
    const text = await res.text();
    const all = parseTabulatedNk(text).sort((a, b) => a.wl_nm - b.wl_nm);

    // Keep the range plus one bracketing point on each side.
    const lo = Math.max(0, all.findIndex((r) => r.wl_nm >= KEEP_MIN_NM) - 1);
    const hiIdx = all.findIndex((r) => r.wl_nm > KEEP_MAX_NM);
    const hi = hiIdx < 0 ? all.length : hiIdx + 1;
    const data = all.slice(lo, hi);
    if (data[0].wl_nm > 200 || data[data.length - 1].wl_nm < 900) {
      throw new Error(`${src.metal}: data does not cover 200–900 nm`);
    }

    const json = {
      metal: src.metal,
      reference: src.reference,
      doi: src.doi,
      comment: extractComment(text),
      sourceUrl,
      fileUrl: `https://github.com/${REPO}/blob/${commit}/${src.path}`,
      commit,
      downloadedAt,
      license: 'CC0 1.0 (refractiveindex.info database is in the public domain)',
      units: { wl_nm: 'nm', n: '1', k: '1' },
      pointsInSource: all.length,
      data,
    };
    await writeFile(join(outDir, src.out), `${JSON.stringify(json, null, 2)}\n`);
    console.log(`${src.out}: ${data.length} points, ${data[0].wl_nm}–${data[data.length - 1].wl_nm} nm`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
