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

/**
 * Bench slab: dark epoxy resin top, its surface is y = 0. Far wider than any
 * view (its ends sit in the fog) and deep enough that its front edge stays
 * behind the camera.
 */
export const BENCH = { width: 800, depth: 125, thickness: 3, z: 17.5, bevel: 0.6 } as const;

/** Retort stand behind the hot plate, rod to the left of the flask; the base sits fully on the bench. */
export const STAND = {
  x: -14,
  z: -24,
  rodHeight: 75,
  rodRadius: 0.6,
  /** The base runs from 4 cm behind the rod to 8 cm in front of it. */
  base: { width: 14, depth: 12, height: 1.2, behind: 4 },
} as const;
/** 50 mL burette: graduated tube length and outer radius. */
export const BURETTE = {
  radius: 0.65,
  length: 62,
  /** Share of the tube filled before the run. */
  fill: 0.88,
  /** A 50 mL burette's scale spans about 50 cm of the tube: 1 mL per cm (drawing). */
  cmPerMl: 1,
} as const;
export const PIPETTE = { radius: 0.42, length: 32 } as const;
/** Height above the tool's tip where the stand's clamp holds it. */
export const CLAMP_HEIGHT = { burette: 38, pipette: 24 } as const;
/** Gap between the hot plate and the vial rack: about a hand's width, cm. */
export const HAND_GAP = 8;
/** Vial rack to the left of the hot plate, turned so its row of vials runs front to back. */
export const RACK = {
  x: -(HOTPLATE.width / 2 + HAND_GAP + 5.5 / 2),
  z: 1,
  width: 15,
  height: 3.2,
  depth: 5.5,
  rotationY: Math.PI / 2,
} as const;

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
  /** 532 nm laser light. */
  laser: '#3dff5a',
  /** Settled metal on the flask's base: grey-black silver, dark purple-black gold, black platinum. */
  sediment: { Ag: '#2e2f33', Au: '#2a1a33', Pt: '#151618' },
  /** Key light, about 5500 K. */
  key: '#ffece0',
  fill: '#b9cbff',
} as const;

/** Vertical field of view, degrees: a 35 mm lens on a full-frame (24 mm tall) sensor. */
export const CAMERA_FOV = (2 * Math.atan(12 / 35) * 180) / Math.PI;
const TAN_HALF_FOV = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);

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

/**
 * The part of the canvas not covered by the floating panels or the timeline,
 * in CSS px from the canvas's top-left corner.
 */
export interface SafeArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /**
   * Open side panels, same coordinates. Below a panel's bottom edge the stage
   * is free again, so the low, wide part of the set may use that width.
   */
  obstacles?: { left: number; top: number; right: number; bottom: number }[];
}

/** Canvas size and the safe area inside it, CSS px. */
export interface Frame {
  width: number;
  height: number;
  safe: SafeArea;
}

/** What the camera has to show, scene cm. x extents are measured from the flask axis. */
export interface SetGeometry {
  /** Flask axis on the bench. */
  fx: number;
  fz: number;
  plateTop: number;
  flaskHeight: number;
  /** Tip of the burette or pipette. */
  tipY: number;
  /**
   * Points of the set that must stay in view and clear of the panels and
   * the timeline in the default view: the tool tip, the flask rim, the hot
   * plate's front corners, the rack's corners. World coordinates.
   */
  keyPoints: [number, number, number][];
}

/** Composition targets. */
export const COMPOSITION = {
  /** Flask height as a share of the canvas height in the default view. */
  heroShare: 0.38,
  /** Key points stay inside this share of the canvas width (a margin at the canvas edges). */
  maxFill: 0.95,
  /** Downward tilt of the camera, degrees. */
  tiltDeg: 10,
  /** Horizontal angle from the front, towards +x, radians. */
  azimuth: 0.22,
  /** Close-up: flask, tip and liquid fill this share of the safe-area height. */
  closeFill: 0.85,
} as const;

function poseAt(target: [number, number, number], distance: number): CameraPose {
  const t = (COMPOSITION.tiltDeg * Math.PI) / 180;
  const a = COMPOSITION.azimuth;
  return {
    target,
    position: [
      target[0] + distance * Math.cos(t) * Math.sin(a),
      target[1] + distance * Math.sin(t),
      target[2] + distance * Math.cos(t) * Math.cos(a),
    ],
  };
}

/** World height visible at `distance` across the full canvas height. */
export const visibleHeight = (distance: number) => 2 * distance * TAN_HALF_FOV;

/**
 * Screen position (CSS px) of a world point for a pose whose target is drawn
 * at the centre of the safe area (the view offset), or null behind the camera.
 */
export function projectToFrame(p: [number, number, number], pose: CameraPose, frame: Frame): [number, number] | null {
  const [px, py, pz] = pose.position;
  const [tx, ty, tz] = pose.target;
  let fx = tx - px;
  let fy = ty - py;
  let fz = tz - pz;
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // right = forward × up(0,1,0); up' = right × forward
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz);
  rx /= rl;
  rz /= rl;
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const vx = p[0] - px;
  const vy = p[1] - py;
  const vz = p[2] - pz;
  const depth = vx * fx + vy * fy + vz * fz;
  if (depth <= 0) return null;
  const scale = frame.height / (2 * TAN_HALF_FOV);
  const cx = (frame.safe.left + frame.safe.right) / 2;
  const cy = (frame.safe.top + frame.safe.bottom) / 2;
  return [cx + ((vx * rx + vz * rz) / depth) * scale, cy - ((vx * ux + vy * uy + vz * uz) / depth) * scale];
}

/** Whether a screen point is inside the safe area and not under an open side panel. */
function clear([x, y]: [number, number], frame: Frame): boolean {
  const s = frame.safe;
  const mx = frame.width * (1 - COMPOSITION.maxFill) * 0.5;
  if (y < s.top || y > s.bottom || x < mx || x > frame.width - mx) return false;
  const obstacles = s.obstacles ?? [
    { left: 0, top: 0, right: s.left, bottom: frame.height },
    { left: s.right, top: 0, right: frame.width, bottom: frame.height },
  ];
  return !obstacles.some((o) => x >= o.left && x <= o.right && y >= o.top && y <= o.bottom);
}

/**
 * Camera pose for a view. The target is the centre of what must be seen; the
 * view offset (see CameraRig) then puts it at the centre of the safe area.
 *
 * - overview: start where the flask is the hero (heroShare of the canvas
 *   height) and back off only until every key point of the set is in the safe
 *   area and clear of the panels (exact perspective projection).
 * - flask: the flask, the tip and the liquid fill the safe area's height.
 */
export function framePose(view: CameraView, g: SetGeometry, frame: Frame): CameraPose {
  const safeH = Math.max(0.2, (frame.safe.bottom - frame.safe.top) / frame.height);
  const k = 2 * TAN_HALF_FOV;

  if (view === 'flask') {
    const bottom = g.plateTop - 1;
    const top = g.tipY + 1.5;
    const span = top - bottom;
    const d = span / (COMPOSITION.closeFill * safeH * k);
    return poseAt([g.fx, (bottom + top) / 2, g.fz], d);
  }

  const cy = (frame.safe.top + frame.safe.bottom) / 2;
  let d = g.flaskHeight / (COMPOSITION.heroShare * k);
  let pose = poseAt([g.fx, (g.tipY + 2) / 2, g.fz], d);
  for (let i = 0; i < 80; i++) {
    // Centre the content vertically on screen: perspective makes the near
    // hot plate project larger than the far tool tip.
    let ty = (g.tipY + 2) / 2;
    for (let j = 0; j < 4; j++) {
      pose = poseAt([g.fx, ty, g.fz], d);
      const ys = g.keyPoints.map((p) => projectToFrame(p, pose, frame)?.[1] ?? cy);
      const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
      ty -= ((mid - cy) * visibleHeight(d)) / frame.height;
    }
    pose = poseAt([g.fx, ty, g.fz], d);
    const p0 = pose;
    if (g.keyPoints.every((p) => {
      const s = projectToFrame(p, p0, frame);
      return s !== null && clear(s, frame);
    })) return pose;
    d *= 1.03;
  }
  return pose;
}

/**
 * View offset (setViewOffset x, y) that moves the target from the canvas
 * centre to the centre of the safe area, CSS px.
 */
export function safeAreaOffset(frame: Frame): [number, number] {
  const cx = (frame.safe.left + frame.safe.right) / 2;
  const cy = (frame.safe.top + frame.safe.bottom) / 2;
  return [frame.width / 2 - cx, frame.height / 2 - cy];
}

/** Height of the flask's rim above its outer base, scene units. */
export function flaskTop(spec: ErlenmeyerSpec): number {
  return spec.height.value * M_TO_SCENE;
}
