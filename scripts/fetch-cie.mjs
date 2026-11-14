#!/usr/bin/env node
/**
 * Downloads the CIE 1931 2° colour-matching functions and CIE standard
 * illuminant D65 from the CIE's own dataset server, checks each file against
 * the SHA-256 checksum published in its CIE metadata record, and writes
 * src/data/color/{cie1931-2deg,d65}.json for 380–780 nm at 1 nm.
 *
 * Usage:  node scripts/fetch-cie.mjs
 *
 * Only the numeric CSV rows are read; nothing downloaded is executed.
 *
 * Datasets (CC BY-SA 4.0, © CIE):
 *   CIE_xyz_1931_2deg.csv  doi:10.25039/CIE.DS.xvudnb9b  (CIE 018:2019, Table 6)
 *   CIE_std_illum_D65.csv  doi:10.25039/CIE.DS.hjfjmt59  (ISO/CIE 11664-2:2022, Table B.1)
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://files.cie.co.at/Publications-datasets/';
const WL_MIN = 380;
const WL_MAX = 780;

const SOURCES = [
  {
    out: 'cie1931-2deg.json',
    file: 'CIE_xyz_1931_2deg.csv',
    metadata: 'CIE_xyz_1931_2deg.csv_metadata.json',
    columns: ['xbar', 'ybar', 'zbar'],
    title: 'CIE 1931 standard colorimetric observer (2°), colour-matching functions',
    reference: 'CIE (2019), Colour-matching functions of CIE 1931 standard colorimetric observer, CIE 018:2019 Table 6',
    doi: '10.25039/CIE.DS.xvudnb9b',
  },
  {
    out: 'd65.json',
    file: 'CIE_std_illum_D65.csv',
    metadata: 'CIE_std_illum_D65.csv_metadata_v2.json',
    columns: ['S'],
    title: 'CIE standard illuminant D65, relative spectral power distribution',
    reference: 'CIE (2019/2022), CIE standard illuminant D65, ISO/CIE 11664-2:2022 Table B.1',
    doi: '10.25039/CIE.DS.hjfjmt59',
  },
];

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function parseCsv(text, columnCount) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.split(',').map(Number);
    if (cells.length !== columnCount + 1 || !cells.every(Number.isFinite)) {
      throw new Error(`bad row: ${line}`);
    }
    rows.push(cells);
  }
  return rows;
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const outDir = join(root, 'src', 'data', 'color');
  await mkdir(outDir, { recursive: true });
  const downloadedAt = new Date().toISOString().slice(0, 10);

  for (const src of SOURCES) {
    const meta = JSON.parse((await get(BASE + src.metadata)).toString('utf8'));
    const expected = meta.checksums?.find((c) => c.hashMethod === 'sha256')?.checksum;
    if (!expected) throw new Error(`${src.metadata}: no sha256 checksum`);

    const csv = await get(BASE + src.file);
    const actual = createHash('sha256').update(csv).digest('hex');
    if (actual !== expected) throw new Error(`${src.file}: sha256 ${actual} ≠ published ${expected}`);

    const all = parseCsv(csv.toString('utf8'), src.columns.length);
    const rows = all.filter(([wl]) => wl >= WL_MIN && wl <= WL_MAX);
    if (rows.length !== WL_MAX - WL_MIN + 1) throw new Error(`${src.file}: expected 1 nm rows ${WL_MIN}–${WL_MAX}`);
    rows.forEach(([wl], i) => {
      if (wl !== WL_MIN + i) throw new Error(`${src.file}: gap at ${WL_MIN + i} nm`);
    });

    const json = {
      title: src.title,
      reference: src.reference,
      doi: src.doi,
      sourceUrl: BASE + src.file,
      sha256: actual,
      downloadedAt,
      license: meta.rightsList?.[0]?.rights ?? 'see CIE metadata',
      wlMin: WL_MIN,
      wlMax: WL_MAX,
      wlStep: 1,
      columns: src.columns,
      // One row per nm from wlMin to wlMax: the values of `columns`, wavelength dropped.
      data: rows.map((r) => r.slice(1)),
    };
    await writeFile(join(outDir, src.out), `${JSON.stringify(json)}\n`);
    console.log(`${src.out}: ${rows.length} rows, sha256 verified`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
