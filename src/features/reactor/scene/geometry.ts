import { BufferAttribute, BufferGeometry, LatheGeometry, Vector2 } from 'three';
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
  // Lip: a small bead at the rim.
  const top = shape.innerHeight;
  const rn = shape.neckRadius;
  pts.push(new Vector2((rn + w * 1.9) * S, (top + w * 0.4) * S));
  pts.push(new Vector2((rn + w * 1.6) * S, (top + w * 1.4) * S));
  pts.push(new Vector2((rn + w * 0.3) * S, (top + w * 1.5) * S));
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
export function shapeVortex(g: BufferGeometry, rings: number, segments: number, depth: number, phase: number): void {
  const pos = g.getAttribute('position') as BufferAttribute;
  pos.setY(0, -depth);
  for (let k = 1; k <= rings; k++) {
    const u = k / rings;
    const base = -depth * (1 - u * u);
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const ripple = depth * 0.08 * Math.sin(3 * a + phase) * u * (1 - u) * 4;
      pos.setY(1 + (k - 1) * segments + j, k === rings ? 0 : base + ripple);
    }
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}
