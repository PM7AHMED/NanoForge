/**
 * The simulated TEM: a specimen laid out on the grid from an aliquot's size
 * distribution, its image (mass-thickness contrast, carbon film, lattice
 * fringes in HRTEM), and the measurements made on it. Everything is seeded
 * from the aliquot id, so the same aliquot always gives the same image.
 * Pure functions; the image is a plain RGBA buffer (the UI puts it on a canvas).
 */
import { d111, METAL_IDS, METALS, nearestNeighbour, type MetalId } from '../../data/metals';
import { HRTEM_LEVEL, TEM, TEM_LEVELS, type TemLevel } from '../../data/tem';
import { atomsPerParticle } from '../mie/distribution';
import type { SynthesisStatus } from '../synthesis/types';
import { hashSeed, mulberry32 } from './instrument';

export { atomsPerParticle };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Standard normal draw (Box–Muller). */
function gaussian(rand: () => number): number {
  const u1 = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rand());
}

// ---------------------------------------------------------------------------
// Specimen

/** What the microscope needs from an aliquot. */
export interface TemSampleInput {
  /** Aliquot id: the seed of everything random. */
  id: string;
  metal: MetalId;
  /** Median diameter of the primary particles, nm. */
  dMedian: number;
  sigmaG: number;
  status: SynthesisStatus;
  /** Share of the reduced metal in suspended aggregates. */
  aggFraction: number;
  /** Share of the reduced metal settled to the bottom (not in the aliquot). */
  settledFraction: number;
}

export interface TemParticle {
  /** Centre on the grid, nm. */
  x: number;
  y: number;
  /** True diameter, nm. */
  d: number;
  /** Index of its cluster, −1 for a separate particle. */
  cluster: number;
  /** Orientation of the {111} fringes, rad, and their phase. */
  theta: number;
  phase: number;
}

export interface TemSpecimen {
  id: string;
  metal: MetalId;
  /** Side of the square grid area, nm (the widest field of view). */
  field: number;
  particles: TemParticle[];
  clusters: number;
}

/**
 * Share of the particles in the aliquot that sit in clusters: the suspended
 * aggregates over everything still suspended. Only an aggregating or
 * precipitated sample has clusters.
 */
export function clusteredShare(input: Pick<TemSampleInput, 'status' | 'aggFraction' | 'settledFraction'>): number {
  if (input.status !== 'aggregating' && input.status !== 'precipitated') return 0;
  const suspended = 1 - input.settledFraction;
  return suspended > 1e-9 ? clamp(input.aggFraction / suspended, 0, 1) : 1;
}

/** Particles on the widest field for the grid coverage: coverage·F² ÷ mean projected area (lognormal). */
export function particleCount(dMedian: number, sigmaG: number): number {
  if (!(dMedian > 0)) return 0;
  const field = TEM.fieldOfView[0].value;
  const s = Math.log(Math.max(1, sigmaG));
  const meanArea = (Math.PI / 4) * dMedian * dMedian * Math.exp(2 * s * s);
  return clamp(Math.round((TEM.specimen.coverage.value * field * field) / meanArea), 1, TEM.specimen.maxParticles.value);
}

/** Uniform grid of buckets for neighbour searches. */
class Grid {
  private readonly buckets = new Map<number, number[]>();
  constructor(private readonly cell: number) {}
  private key(cx: number, cy: number) {
    return cx * 100003 + cy;
  }
  add(i: number, x: number, y: number) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(y / this.cell));
    const b = this.buckets.get(k);
    if (b) b.push(i);
    else this.buckets.set(k, [i]);
  }
  *near(x: number, y: number): Generator<number> {
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const b = this.buckets.get(this.key(cx + dx, cy + dy));
        if (b) yield* b;
      }
    }
  }
}

/** Placement attempts per particle before it is dropped. */
const RSA_TRIES = 200;
const ATTACH_TRIES = 40;

/**
 * Lays the aliquot's particles on the grid. Diameters follow the lognormal
 * distribution (d, σg). Separate particles are placed by random sequential
 * addition with a gap between them; in an aggregating sample the clustered
 * share grows touching clusters, one particle at a time on a random member.
 */
export function generateSpecimen(input: TemSampleInput, opts: { count?: number } = {}): TemSpecimen {
  const field = TEM.fieldOfView[0].value;
  const empty: TemSpecimen = { id: input.id, metal: input.metal, field, particles: [], clusters: 0 };
  if (!(input.dMedian > 0)) return empty;
  const rand = mulberry32(hashSeed(input.id));
  const n = opts.count ?? particleCount(input.dMedian, input.sigmaG);
  const lnS = Math.log(Math.max(1, input.sigmaG));
  const diameters = Array.from({ length: n }, () => input.dMedian * Math.exp(lnS * gaussian(rand)));
  const gap = TEM.specimen.minGap.value;
  const grid = new Grid(diameters.reduce((m, d) => Math.max(m, d), 0) + gap);
  const placed: TemParticle[] = [];

  const fits = (x: number, y: number, r: number, cluster: number) => {
    for (const j of grid.near(x, y)) {
      const p = placed[j] as TemParticle;
      const g = cluster >= 0 && p.cluster === cluster ? 0 : gap;
      if (Math.hypot(p.x - x, p.y - y) < r + p.d / 2 + g - 1e-6) return false;
    }
    return true;
  };
  const place = (x: number, y: number, d: number, cluster: number) => {
    grid.add(placed.length, x, y);
    placed.push({ x, y, d, cluster, theta: 0, phase: 0 });
  };
  const rsa = (d: number, cluster: number) => {
    for (let k = 0; k < RSA_TRIES; k++) {
      const x = rand() * field;
      const y = rand() * field;
      if (fits(x, y, d / 2, cluster)) {
        place(x, y, d, cluster);
        return true;
      }
    }
    return false;
  };

  // Clusters first (they need the room), then the separate particles.
  const nClustered = Math.round(clusteredShare(input) * n);
  const { min: cMin, max: cMax } = TEM.specimen.clusterSize;
  let next = 0;
  let clusters = 0;
  while (next < nClustered) {
    const size = Math.min(nClustered - next, cMin + Math.floor(rand() * (cMax - cMin + 1)));
    const id = clusters++;
    const members: number[] = [];
    for (let k = 0; k < size; k++) {
      const d = diameters[next++] as number;
      if (members.length === 0) {
        if (rsa(d, id)) members.push(placed.length - 1);
        continue;
      }
      for (let tryNo = 0; tryNo < ATTACH_TRIES; tryNo++) {
        const m = placed[members[Math.floor(rand() * members.length)] as number] as TemParticle;
        const a = rand() * 2 * Math.PI;
        const dist = m.d / 2 + d / 2;
        const x = m.x + dist * Math.cos(a);
        const y = m.y + dist * Math.sin(a);
        if (x < 0 || x > field || y < 0 || y > field || !fits(x, y, d / 2, id)) continue;
        place(x, y, d, id);
        members.push(placed.length - 1);
        break;
      }
    }
  }
  for (; next < n; next++) rsa(diameters[next] as number, -1);

  // Lattice orientation from a separate stream, so the layout does not depend on it.
  const lattice = mulberry32(hashSeed(`${input.id}:lattice`));
  for (const p of placed) {
    p.theta = lattice() * Math.PI;
    p.phase = lattice() * 2 * Math.PI;
  }
  return { ...empty, particles: placed, clusters };
}

// ---------------------------------------------------------------------------
// Views and the ruler

export interface TemView {
  level: TemLevel;
  /** Centre of the view on the grid, nm. */
  cx: number;
  cy: number;
  /** Width of the square field of view, nm. */
  fov: number;
}

/**
 * The field of view at a magnification level: the whole grid area at the
 * lowest level, its centre at the middle level, and at the highest level
 * centred on the separate particle nearest the middle (as an operator would).
 */
export function viewFor(specimen: TemSpecimen, level: TemLevel): TemView {
  const fov = TEM.fieldOfView[level].value;
  const mid = specimen.field / 2;
  let cx = mid;
  let cy = mid;
  if (level === HRTEM_LEVEL && specimen.particles.length > 0) {
    let best: TemParticle | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const p of specimen.particles) {
      // Separate particles first; a cluster member only when there is none.
      const dist = Math.hypot(p.x - mid, p.y - mid) + (p.cluster >= 0 ? specimen.field * 2 : 0);
      if (dist < bestD) {
        bestD = dist;
        best = p;
      }
    }
    if (best) {
      cx = best.x;
      cy = best.y;
    }
  }
  const half = fov / 2;
  return {
    level,
    cx: clamp(cx, half, specimen.field - half),
    cy: clamp(cy, half, specimen.field - half),
    fov,
  };
}

/** A point on the image as fractions of its width and height (0–1, origin top left). */
export interface ImagePoint {
  x: number;
  y: number;
}

/** Grid position (nm) of a point on the image. */
export function toSpecimen(p: ImagePoint, view: TemView): { x: number; y: number } {
  return { x: view.cx - view.fov / 2 + p.x * view.fov, y: view.cy - view.fov / 2 + p.y * view.fov };
}

/** Image position (fractions) of a grid point (nm). */
export function toImage(p: { x: number; y: number }, view: TemView): ImagePoint {
  return { x: (p.x - (view.cx - view.fov / 2)) / view.fov, y: (p.y - (view.cy - view.fov / 2)) / view.fov };
}

/** Length of a ruler drawn between two image points, nm. The image is square. */
export function rulerLengthNm(a: ImagePoint, b: ImagePoint, view: TemView): number {
  return Math.hypot(b.x - a.x, b.y - a.y) * view.fov;
}

/** Scale bar of a level: its length in nm and as a fraction of the image width. */
export function scaleBar(level: TemLevel): { nm: number; fraction: number } {
  const nm = TEM.scaleBar[level].value;
  return { nm, fraction: nm / TEM.fieldOfView[level].value };
}

/** Nominal magnification: reference detector width ÷ field of view. */
export function magnification(level: TemLevel): number {
  return (TEM.detectorWidth.value * 1e6) / TEM.fieldOfView[level].value;
}

// ---------------------------------------------------------------------------
// Image

/** Integer hash of a lattice point to [0, 1). */
function hash2(ix: number, iy: number, seed: number): number {
  let h = seed ^ Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Value noise: smoothly interpolated random values on an integer lattice, in [0, 1). */
function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Separable Gaussian blur in place. */
function blur(img: Float32Array, size: number, sigma: number) {
  if (!(sigma > 0)) return;
  const r = Math.ceil(3 * sigma);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = k.reduce((s, v) => s + v, 0);
  const w = k.map((v) => v / sum);
  const tmp = new Float32Array(img.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += (w[j + r] as number) * (img[y * size + clamp(x + j, 0, size - 1)] as number);
      tmp[y * size + x] = s;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += (w[j + r] as number) * (tmp[clamp(y + j, 0, size - 1) * size + x] as number);
      img[y * size + x] = s;
    }
  }
}

export interface RenderOptions {
  /** Side of the image, px. */
  size: number;
  /** Lattice fringes (highest magnification only). */
  hrtem: boolean;
}

/**
 * Bright-field image of the view as RGBA bytes (size × size). Light carbon
 * film with value noise; particles darken it by mass-thickness contrast,
 * I = exp(−μ·t) with t the chord through the sphere and μ ∝ density, so the
 * centre is darkest and Au, Pt are darker than Ag. In HRTEM the {111}
 * fringes (spacing d111) modulate each particle. Slight blur, then noise.
 */
export function renderTem(specimen: TemSpecimen, view: TemView, opts: RenderOptions): Uint8ClampedArray {
  const { size } = opts;
  const hrtem = opts.hrtem && view.level === HRTEM_LEVEL;
  const c = TEM.contrast;
  const scale = size / view.fov; // px per nm
  const x0 = view.cx - view.fov / 2;
  const y0 = view.cy - view.fov / 2;
  const seed = hashSeed(`${specimen.id}:film`);
  const img = new Float32Array(size * size);

  // Carbon film.
  const grains = c.filmGrains.map((g) => g.value);
  const amps = c.filmWeights.map((w) => w.value);
  for (let py = 0; py < size; py++) {
    const wy = y0 + (py + 0.5) / scale;
    for (let px = 0; px < size; px++) {
      const wx = x0 + (px + 0.5) / scale;
      let n = 0;
      for (let o = 0; o < grains.length; o++) {
        const g = grains[o] as number;
        n += (amps[o] as number) * (valueNoise(wx / g, wy / g, seed + o * 7919) - 0.5);
      }
      img[py * size + px] = c.background.value + 2 * c.filmNoise.value * n;
    }
  }

  // Particles.
  const metal = METALS[specimen.metal];
  const mu = c.muPerDensity.value * metal.density.value * (hrtem ? c.hrtemMuScale.value : 1);
  const spacing = d111(metal);
  for (const p of specimen.particles) {
    const R = p.d / 2;
    if (p.x + R < x0 || p.x - R > x0 + view.fov || p.y + R < y0 || p.y - R > y0 + view.fov) continue;
    const pxMin = clamp(Math.floor((p.x - R - x0) * scale) - 1, 0, size - 1);
    const pxMax = clamp(Math.ceil((p.x + R - x0) * scale) + 1, 0, size - 1);
    const pyMin = clamp(Math.floor((p.y - R - y0) * scale) - 1, 0, size - 1);
    const pyMax = clamp(Math.ceil((p.y + R - y0) * scale) + 1, 0, size - 1);
    const cos = Math.cos(p.theta);
    const sin = Math.sin(p.theta);
    for (let py = pyMin; py <= pyMax; py++) {
      const dy = y0 + (py + 0.5) / scale - p.y;
      for (let px = pxMin; px <= pxMax; px++) {
        const dx = x0 + (px + 0.5) / scale - p.x;
        const r = Math.hypot(dx, dy);
        const cover = clamp((R - r) * scale + 0.5, 0, 1);
        if (cover <= 0) continue;
        const t = 2 * Math.sqrt(Math.max(0, R * R - r * r));
        let trans = Math.exp(-mu * t);
        if (hrtem) {
          const fade = clamp(t / (0.3 * p.d), 0, 1);
          trans *= 1 + c.fringeContrast.value * fade * Math.cos((2 * Math.PI * (dx * cos + dy * sin)) / spacing + p.phase);
        }
        img[py * size + px] = (img[py * size + px] as number) * (1 - cover * (1 - trans));
      }
    }
  }

  blur(img, size, c.blur.value * (size / TEM.imageSize.value));

  const noise = mulberry32(hashSeed(`${specimen.id}:shot:${view.level}:${hrtem ? 1 : 0}`));
  const out = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(((img[i] as number) + c.shotNoise.value * gaussian(noise)) * 255);
    out[4 * i] = v;
    out[4 * i + 1] = v;
    out[4 * i + 2] = v;
    out[4 * i + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Automatic analysis

export interface AutoMeasurement {
  /** Measured diameters of the particles kept, nm. */
  diameters: number[];
  /** Particles left out because they touch the edge of the image. */
  excludedEdge: number;
  /** Particles left out because they sit in a cluster. */
  excludedAggregated: number;
}

/**
 * Measures every particle wholly inside the view that is not in a cluster:
 * its true diameter plus a Gaussian error (σ = TEM.measurementError), the
 * same error for the same particle every time.
 */
export function autoMeasure(specimen: TemSpecimen, view: TemView): AutoMeasurement {
  const err = mulberry32(hashSeed(`${specimen.id}:measure`));
  const sigma = TEM.measurementError.value;
  const x0 = view.cx - view.fov / 2;
  const y0 = view.cy - view.fov / 2;
  const x1 = x0 + view.fov;
  const y1 = y0 + view.fov;
  const out: AutoMeasurement = { diameters: [], excludedEdge: 0, excludedAggregated: 0 };
  for (const p of specimen.particles) {
    const e = sigma * gaussian(err);
    const R = p.d / 2;
    if (p.x + R <= x0 || p.x - R >= x1 || p.y + R <= y0 || p.y - R >= y1) continue;
    if (p.x - R < x0 || p.x + R > x1 || p.y - R < y0 || p.y + R > y1) out.excludedEdge++;
    else if (p.cluster >= 0) out.excludedAggregated++;
    else out.diameters.push(Math.max(0.1, p.d + e));
  }
  return out;
}

/** The default magnification of a specimen and what its field holds. */
export interface LevelChoice {
  level: TemLevel;
  /** Particles the automatic analysis keeps in that field. */
  analysable: number;
  /** Particles left out there because they sit in clusters. */
  excludedAggregated: number;
  /** Whether the field holds at least TEM.minAnalysable particles. */
  enough: boolean;
}

/**
 * The highest magnification whose field holds at least TEM.minAnalysable
 * particles for the automatic analysis (separate, wholly inside). When no
 * level does, the one holding the most (the higher magnification on a tie),
 * flagged `enough: false`.
 */
export function chooseLevel(specimen: TemSpecimen): LevelChoice {
  const min = TEM.minAnalysable.value;
  let best: LevelChoice | null = null;
  for (const level of [...TEM_LEVELS].reverse()) {
    const m = autoMeasure(specimen, viewFor(specimen, level));
    const choice = { level, analysable: m.diameters.length, excludedAggregated: m.excludedAggregated, enough: m.diameters.length >= min };
    if (choice.enough) return choice;
    if (!best || choice.analysable > best.analysable) best = choice;
  }
  return best as LevelChoice;
}

// ---------------------------------------------------------------------------
// Statistics of measured diameters

export interface SizeStats {
  n: number;
  mean: number;
  /** Sample standard deviation (n − 1), nm. */
  sd: number;
  median: number;
  /** Polydispersity: sd ÷ mean × 100, %. */
  pdi: number;
  q1: number;
  q3: number;
  min: number;
  max: number;
}

/** Quantile of sorted values by linear interpolation between order statistics. */
export function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return (sorted[lo] as number) + (h - lo) * ((sorted[hi] as number) - (sorted[lo] as number));
}

export function sizeStats(ds: readonly number[]): SizeStats {
  const n = ds.length;
  const sorted = [...ds].sort((a, b) => a - b);
  const mean = n > 0 ? ds.reduce((s, d) => s + d, 0) / n : Number.NaN;
  const sd = n > 1 ? Math.sqrt(ds.reduce((s, d) => s + (d - mean) ** 2, 0) / (n - 1)) : Number.NaN;
  return {
    n,
    mean,
    sd,
    median: quantile(sorted, 0.5),
    pdi: (sd / mean) * 100,
    q1: quantile(sorted, 0.25),
    q3: quantile(sorted, 0.75),
    min: sorted[0] ?? Number.NaN,
    max: sorted[n - 1] ?? Number.NaN,
  };
}

export interface Histogram {
  /** Bin edges, nm (counts.length + 1). */
  edges: number[];
  counts: number[];
  /** Bin width, nm. */
  width: number;
}

const MAX_BINS = 50;

/** Histogram with the Freedman–Diaconis bin width h = 2·IQR·n^(−1/3). */
export function histogram(ds: readonly number[]): Histogram {
  if (ds.length === 0) return { edges: [], counts: [], width: 0 };
  const st = sizeStats(ds);
  let width = (2 * (st.q3 - st.q1)) / Math.cbrt(st.n);
  const span = st.max - st.min;
  if (!(width > 0)) width = span > 0 ? span / Math.max(1, Math.ceil(Math.sqrt(st.n))) : Math.max(0.1, 0.05 * st.min);
  if (span / width > MAX_BINS) width = span / MAX_BINS;
  const start = Math.floor(st.min / width) * width;
  const bins = Math.max(1, Math.floor((st.max - start) / width) + 1);
  const counts = new Array<number>(bins).fill(0);
  for (const d of ds) counts[clamp(Math.floor((d - start) / width), 0, bins - 1)]! += 1;
  return { edges: Array.from({ length: bins + 1 }, (_, i) => start + i * width), counts, width };
}

export interface LognormalFit {
  /** Mean and standard deviation of ln d (maximum likelihood). */
  mu: number;
  s: number;
  /** e^μ, nm, and e^s. */
  median: number;
  sigmaG: number;
}

export function lognormalFit(ds: readonly number[]): LognormalFit {
  const logs = ds.filter((d) => d > 0).map(Math.log);
  const n = logs.length;
  const mu = logs.reduce((s, v) => s + v, 0) / n;
  const s = Math.sqrt(logs.reduce((a, v) => a + (v - mu) ** 2, 0) / n);
  return { mu, s, median: Math.exp(mu), sigmaG: Math.exp(s) };
}

export function lognormalPdf(fit: Pick<LognormalFit, 'mu' | 's'>, d: number): number {
  if (!(d > 0) || !(fit.s > 0)) return 0;
  const z = (Math.log(d) - fit.mu) / fit.s;
  return Math.exp(-0.5 * z * z) / (d * fit.s * Math.sqrt(2 * Math.PI));
}

/** The fitted curve in counts per bin (n·h·pdf), sampled over [from, to]. */
export function lognormalCurve(fit: LognormalFit, n: number, width: number, from: number, to: number, points = 160) {
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < points; i++) {
    const d = from + ((to - from) * i) / (points - 1);
    x.push(d);
    y.push(n * width * lognormalPdf(fit, d));
  }
  return { x, y };
}

// ---------------------------------------------------------------------------
// Nano readouts and HRTEM

/** Atoms across the diameter: d ÷ nearest-neighbour distance. */
export function atomsAcross(metal: MetalId, d: number): number {
  return d / nearestNeighbour(METALS[metal]);
}

/** Approximate share of atoms at the surface: 1 − ((d − 2·d_nn)/d)³ (an outer shell one atom thick). */
export function surfaceAtomFraction(metal: MetalId, d: number): number {
  const dnn = nearestNeighbour(METALS[metal]);
  if (d <= 2 * dnn) return 1;
  return 1 - ((d - 2 * dnn) / d) ** 3;
}

/** Specific surface area of spheres, m²/g: 6000 ÷ (ρ[g/cm³]·d[nm]). */
export function specificSurfaceArea(metal: MetalId, d: number): number {
  return 6000 / (METALS[metal].density.value * d);
}

/** {111} spacing of each metal, nm. */
export const D111_NM: Record<MetalId, number> = Object.fromEntries(METAL_IDS.map((m) => [m, d111(METALS[m])])) as Record<MetalId, number>;

/** Lattice spacing from a ruler laid across a number of fringes, nm. */
export function fringeSpacing(lengthNm: number, fringes = TEM.fringesToMeasure.value): number {
  return lengthNm / fringes;
}

/** The metal whose d111 is closest to a measured spacing. */
export function closestD111(spacing: number): MetalId {
  return METAL_IDS.reduce((best, m) => (Math.abs(D111_NM[m] - spacing) < Math.abs(D111_NM[best] - spacing) ? m : best));
}

// ---------------------------------------------------------------------------
// CSV

/** One row per measured particle. */
export function diametersCsv(ds: readonly number[], method: 'auto' | 'manual'): string {
  return ['index,diameter_nm,method', ...ds.map((d, i) => `${i + 1},${d.toFixed(2)},${method}`)].join('\n') + '\n';
}
