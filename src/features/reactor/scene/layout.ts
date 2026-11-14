import type { ErlenmeyerSpec } from '../../../data/apparatus';

/**
 * Scene layout. One scene unit = 1 cm; data lengths (m) are multiplied by
 * M_TO_SCENE. Sizes of the bench, hot plate, stand and rack follow common
 * lab equipment at real scale; they are layout, not data.
 */
export const M_TO_SCENE = 100;

/** Hot plate stirrer, close to a common 18 × 18 cm top model. */
export const HOTPLATE = {
  width: 20,
  depth: 28,
  /** Body height, standing on rubber feet. */
  height: 10,
  feet: 0.8,
  /** Ceramic top plate: square, set towards the back. */
  plate: { size: 18, thickness: 0.5, z: -3.5 },
} as const;

/** Height of the hot plate's top surface, where the flask stands. */
export const PLATE_TOP = HOTPLATE.feet + HOTPLATE.height + HOTPLATE.plate.thickness;
/** Flask axis on the bench (x, z). */
export const FLASK_XZ: [number, number] = [0, HOTPLATE.plate.z];

/** Bench slab: dark epoxy resin top, its surface is y = 0. */
export const BENCH = { width: 150, depth: 72, thickness: 3, z: -6, bevel: 0.6 } as const;

export const STAND = {
  x: -17,
  z: HOTPLATE.plate.z - 8,
  rodHeight: 75,
  rodRadius: 0.6,
  base: { width: 16, depth: 26, height: 1.2 },
} as const;
/** 50 mL burette: graduated tube length and outer radius. */
export const BURETTE = { radius: 0.65, length: 62, fill: 0.88 } as const;
export const PIPETTE = { radius: 0.42, length: 32 } as const;
/** Height above the tool's tip where the stand's clamp holds it. */
export const CLAMP_HEIGHT = { burette: 38, pipette: 24 } as const;
export const RACK = { x: 22, z: 2, width: 15, height: 3.2, depth: 5.5 } as const;

/** Visual spin of the stir bar, rev/s (true rpm aliases at 60 fps). */
export const STIR_VISUAL_REV_PER_S = 2.2;
/** Depth of the light vortex as a share of the surface radius (visual). */
export const VORTEX_DEPTH_SHARE = 0.14;
/** Height the water surface climbs at the glass wall, cm (visual; water wets glass). */
export const MENISCUS_CM = 0.15;

export const SCENE_COLORS = {
  background: '#0a111d',
  /** Cyclorama gradient, UI navy family: floor, curve, top. */
  cycBottom: '#070c15',
  cycMiddle: '#1a2840',
  cycTop: '#0a111d',
  bench: '#161c25',
  hotplateBody: '#cfd4db',
  plate: '#f3f4f5',
  display: '#04070b',
  tempLed: '#ff9b52',
  rpmLed: '#7ab8ff',
  glow: '#ff5a1f',
  steel: '#c4cad1',
  castIron: '#252d39',
  rubber: '#15181c',
  ptfe: '#f4f5f6',
  bulb: '#c0392b',
  graduation: '#ffffff',
  /** Key light, about 5500 K. */
  key: '#ffece0',
  fill: '#b9cbff',
} as const;

/** Vertical field of view, degrees: a 35 mm lens on a full-frame (24 mm tall) sensor. */
export const CAMERA_FOV = (2 * Math.atan(12 / 35) * 180) / Math.PI;

/**
 * Where the camera's target (the flask) sits in the frame on laptop screens,
 * as fractions of the canvas from the top-left: a rule-of-thirds point.
 */
export const FRAMING = { x: 1 / 3, y: 0.47 } as const;

export type CameraView = 'overview' | 'flask';
export interface CameraCommand {
  view: CameraView;
  /** Changes on every request so the same view can be asked for twice. */
  nonce: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

/** Camera poses: the whole bench, or close to the flask (its height depends on the flask size). */
export function cameraPose(view: CameraView, flaskHeight: number, plateTop: number): CameraPose {
  const cy = plateTop + flaskHeight * 0.45;
  const [fx, fz] = FLASK_XZ;
  if (view === 'flask') {
    const d = 14 + flaskHeight * 1.5;
    return { position: [fx + d * 0.42, cy + d * 0.22, fz + d * 0.9], target: [fx, cy, fz] };
  }
  // Slightly above the flask's rim, looking a little down at it.
  return { position: [fx + 21, cy + 8, fz + 66], target: [fx + 2, cy - 1, fz] };
}

/** Height of the flask's rim above its outer base, scene units. */
export function flaskTop(spec: ErlenmeyerSpec): number {
  return spec.height.value * M_TO_SCENE;
}
