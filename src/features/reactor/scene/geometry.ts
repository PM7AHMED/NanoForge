import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import { innerProfile, radiusAt, type FlaskShape } from '../flaskGeometry';
import { M_TO_SCENE } from './layout';

const S = M_TO_SCENE;

/**
 * Glass shell of the flask: the outer surface from the centre of the base up
 * to the rim, a rounded lip, then the inner surface back down. Scene units.
 */
export function flaskShellGeometry(shape: FlaskShape, segments = 64): LatheGeometry {
  const w = shape.wall;
  const inner = innerProfile(shape, shape.innerHeight, 10);
  const outer = inner.map(([r, y]) => (r === 0 ? [0, y - w] : [r + w, y === 0 ? y - w : y]) as [number, number]);
  // Outer base: the heel starts at the outer corner.
  const pts: Vector2[] = [];
  for (const [r, y] of outer) pts.push(new Vector2(r * S, y * S));
  // Rounded rim lip: a bead of radius ~w around the top of the wall.
  const top = shape.innerHeight;
  const rn = shape.neckRadius;
  const cx = rn + w / 2;
  const b = w * 0.95;
  for (let k = 0; k <= 10; k++) {
    const a = (-35 + (250 * k) / 10) * (Math.PI / 180);
    pts.push(new Vector2((cx + b * Math.cos(a)) * S, (top - b * 0.35 + b * Math.sin(a)) * S));
  }
  for (let i = inner.length - 1; i >= 0; i--) {
    const [r, y] = inner[i] as [number, number];
    pts.push(new Vector2(r * S, y * S));
  }
  return new LatheGeometry(pts, segments);
}

/** Inset of the liquid from the glass so the two surfaces never fight. */
const LIQUID_INSET = 0.994;

/** Side and bottom of the liquid up to height h (m), open at the top. */
export function liquidBodyGeometry(shape: FlaskShape, h: number, segments = 64): LatheGeometry {
  const pts = innerProfile(shape, h, 10).map(([r, y]) => new Vector2(r * S * LIQUID_INSET, Math.max(y, 0.0004) * S));
  return new LatheGeometry(pts, segments);
}

export function liquidSurfaceRadius(shape: FlaskShape, h: number): number {
  return radiusAt(shape, h) * S * LIQUID_INSET;
}

/**
 * Flat disc in the XZ plane built as rings, so its vertices can be lowered
 * towards the centre for the vortex. Vertex 0 is the centre; ring k
 * (1..rings) has `segments` vertices at radius k/rings.
 */
export function polarDiscGeometry(radius: number, rings = 10, segments = 48): BufferGeometry {
  const count = 1 + rings * segments;
  const pos = new Float32Array(count * 3);
  for (let k = 1; k <= rings; k++) {
    const rho = (radius * k) / rings;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const i = 1 + (k - 1) * segments + j;
      pos[i * 3] = rho * Math.cos(a);
      pos[i * 3 + 2] = rho * Math.sin(a);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < segments; j++) {
    const jn = (j + 1) % segments;
    index.push(0, 1 + jn, 1 + j);
  }
  for (let k = 1; k < rings; k++) {
    const a0 = 1 + (k - 1) * segments;
    const b0 = 1 + k * segments;
    for (let j = 0; j < segments; j++) {
      const jn = (j + 1) % segments;
      index.push(a0 + j, a0 + jn, b0 + j, a0 + jn, b0 + jn, b0 + j);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Lowers the disc into a paraboloid dip of `depth` at the centre (the free
 * surface of a forced vortex), with a small travelling ripple of phase
 * `phase`. Rim vertices stay at y = 0 so the surface meets the glass.
 */
export function shapeVortex(
  g: BufferGeometry,
  rings: number,
  segments: number,
  depth: number,
  phase: number,
  meniscus = 0,
): void {
  const pos = g.getAttribute('position') as BufferAttribute;
  pos.setY(0, -depth);
  for (let k = 1; k <= rings; k++) {
    const u = k / rings;
    const base = -depth * (1 - u * u);
    // Meniscus: water wets glass, so the surface climbs the wall in the last ring.
    const climb = k === rings ? meniscus : k === rings - 1 ? meniscus * 0.18 : 0;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const ripple = depth * 0.08 * Math.sin(3 * a + phase) * u * (1 - u) * 4;
      pos.setY(1 + (k - 1) * segments + j, (k === rings ? 0 : base + ripple) + climb);
    }
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}

/**
 * Seamless studio backdrop (cyclorama): a floor that sweeps up through a
 * quarter circle into a wall. Built along x; the profile runs from the front
 * of the floor (z = floorFront) back and up. Vertex colours carry a vertical
 * gradient from `bottom` through `middle` (the curve) to `top`.
 */
export function cycloramaGeometry(opts: {
  width: number;
  floorY: number;
  floorFront: number;
  curveStart: number;
  radius: number;
  wallHeight: number;
  bottom: string;
  middle: string;
  top: string;
}): BufferGeometry {
  const { width, floorY, floorFront, curveStart, radius, wallHeight } = opts;
  const profile: [number, number][] = [];
  for (let k = 0; k <= 6; k++) profile.push([floorFront + ((curveStart - floorFront) * k) / 6, floorY]);
  for (let k = 1; k <= 16; k++) {
    const a = (k / 16) * (Math.PI / 2);
    profile.push([curveStart - radius * Math.sin(a), floorY + radius * (1 - Math.cos(a))]);
  }
  const wallZ = curveStart - radius;
  for (let k = 1; k <= 8; k++) profile.push([wallZ, floorY + radius + ((wallHeight - radius) * k) / 8]);

  // Arc length along the profile, 0 at the front of the floor, 1 at the top.
  const lens = [0];
  for (let i = 1; i < profile.length; i++) {
    const [z0, y0] = profile[i - 1] as [number, number];
    const [z1, y1] = profile[i] as [number, number];
    lens.push((lens[i - 1] as number) + Math.hypot(z1 - z0, y1 - y0));
  }
  const total = lens[lens.length - 1] as number;
  const curveMid = ((curveStart - floorFront) * -1 + (radius * Math.PI) / 4) / total;
  const cb = new Color(opts.bottom);
  const cm = new Color(opts.middle);
  const ct = new Color(opts.top);
  const xs = [-width / 2, width / 2];
  const pos: number[] = [];
  const col: number[] = [];
  profile.forEach(([z, y], i) => {
    const u = (lens[i] as number) / total;
    const c = u < curveMid ? cb.clone().lerp(cm, u / curveMid) : cm.clone().lerp(ct, (u - curveMid) / (1 - curveMid));
    for (const x of xs) {
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b);
    }
  });
  const index: number[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A knob with a knurled (finely ridged) grip; axis along y. */
export function knurledKnobGeometry(radius: number, height: number, ridges = 40): CylinderGeometry {
  const g = new CylinderGeometry(radius, radius * 1.04, height, ridges * 2, 1);
  const pos = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const rho = Math.hypot(x, z);
    if (rho < radius * 0.9) continue;
    const a = Math.atan2(z, x);
    const k = 1 + 0.04 * Math.cos(a * ridges);
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
