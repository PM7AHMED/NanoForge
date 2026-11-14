import type { ErlenmeyerSpec } from '../../../data/apparatus';

/**
 * Scene layout. One scene unit = 1 cm; data lengths (m) are multiplied by
 * M_TO_SCENE. Sizes of the bench, hot plate, stand and rack are layout
 * choices for a readable low-poly scene, not data.
 */
export const M_TO_SCENE = 100;

export const HOTPLATE = {
  width: 18,
  depth: 22,
  height: 9,
  /** Ceramic top plate: square, set towards the back. */
  plate: { size: 16, thickness: 0.4, z: -2.5 },
} as const;

/** Height of the hot plate's top surface, where the flask stands. */
export const PLATE_TOP = HOTPLATE.height + HOTPLATE.plate.thickness;
/** Flask axis on the bench (x, z). */
export const FLASK_XZ: [number, number] = [0, HOTPLATE.plate.z];

export const STAND = { x: -15, z: HOTPLATE.plate.z - 6, rodHeight: 78, rodRadius: 0.55 } as const;
/** Height above the tool's tip where the stand's clamp holds it. */
export const CLAMP_HEIGHT = { burette: 40, pipette: 26 } as const;
export const RACK = { x: 19, z: 1, width: 15, height: 3.2, depth: 5.5 } as const;

/** Visual spin of the stir bar, rev/s (true rpm aliases at 60 fps). */
export const STIR_VISUAL_REV_PER_S = 2.2;
/** Depth of the light vortex as a share of the surface radius (visual). */
export const VORTEX_DEPTH_SHARE = 0.14;

export const SCENE_COLORS = {
  background: '#0b1220',
  bench: '#1a2130',
  hotplateBody: '#d9dde3',
  plate: '#eceef0',
  display: '#05080d',
  tempLed: '#ff9b52',
  rpmLed: '#7ab8ff',
  glow: '#ff5a1f',
  metal: '#9aa4b1',
  ptfe: '#f4f5f6',
  bulb: '#c0392b',
  graduation: '#ffffff',
} as const;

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
  if (view === 'flask') {
    const cy = plateTop + flaskHeight * 0.4;
    const d = 12 + flaskHeight * 1.3;
    return { position: [d * 0.5, cy + d * 0.28, d * 0.86], target: [0, cy, -2.5] };
  }
  return { position: [24, 27, 60], target: [2, 14.5, -2] };
}

/** Height of the flask's rim above its outer base, scene units. */
export function flaskTop(spec: ErlenmeyerSpec): number {
  return spec.height.value * M_TO_SCENE;
}
