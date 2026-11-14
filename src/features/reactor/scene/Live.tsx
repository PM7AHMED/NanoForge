import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Color, type Mesh, type MeshBasicMaterial } from 'three';
import { GLASSWARE } from '../../../data/apparatus';
import type { MetalId } from '../../../data/metals';
import { clockTime, useSimClock } from '../../../store/simClock';
import { radiusAt, type FlaskShape } from '../flaskGeometry';
import { beamRemaining, beamVisibility, dropsBetween, frameAt, type LiveFrame } from '../runModel';
import { M_TO_SCENE, SCENE_COLORS, VORTEX_DEPTH_SHARE } from './layout';

const S = M_TO_SCENE;

/** Redraws the demand-driven canvas whenever the clock moves (scrubbing while paused). */
export function ClockInvalidator() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => useSimClock.subscribe(() => invalidate()), [invalidate]);
  return null;
}

// ---------------------------------------------------------------------------
// Drops and colour patches

/** Radius of one burette drop, cm (sphere of GLASSWARE.buretteDrop). */
const DROP_R = Math.cbrt((3 * GLASSWARE.buretteDrop.value * 1e3) / (4 * Math.PI));
/** g in scene cm/s². */
const G = 981;
/** Drops of a one-shot addition (the pipette emptying), released this far apart, real s. */
const POUR_GAP = 0.06;
const POUR_DROPS = 8;
/** A patch spreads and fades over this long, real s (display). */
const PATCH_LIFE = 2.4;
/** Product colour a patch shows: the flask this far after the drop lands, s (display). */
const PATCH_LOOKAHEAD = 30;
const POOL = 16;

interface Drop {
  /** Real time it left the tip, s. */
  born: number;
  /** Simulated time of the drop, for the patch colour. */
  simT: number;
}
interface Patch {
  born: number;
  angle: number;
  hex: string;
}

/** A soft round spot, opaque in the middle and fading to the edge. */
function spotTexture(): CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(c);
}

interface DropsProps {
  /** Simulated drop times (burette), or [0] for a one-shot pour. */
  times: readonly number[];
  /** Tip of the tool, scene y (world). */
  tipY: number;
  /** Liquid surface at the axis, scene y (world). */
  surfaceY: number;
  /** Radius of the liquid surface, scene units. */
  surfaceR: number;
  frames: readonly LiveFrame[];
  running: boolean;
}

/**
 * Drops falling from the tip as the clock passes each drop time (free fall,
 * real time), and where each lands a patch of the product's colour that the
 * vortex carries outward while it spreads and fades. Drawn only while
 * playing; scrubbing releases none.
 */
export function Drops({ times, tipY, surfaceY, surfaceR, frames, running }: DropsProps) {
  const dropRefs = useRef<(Mesh | null)[]>([]);
  const patchRefs = useRef<(Mesh | null)[]>([]);
  const drops = useRef<Drop[]>([]);
  const patches = useRef<Patch[]>([]);
  const queue = useRef<Drop[]>([]);
  const lastT = useRef(clockTime());
  const spot = useMemo(() => spotTexture(), []);
  useEffect(() => () => spot.dispose(), [spot]);
  const fall = Math.max(0.05, tipY - surfaceY);
  const fallTime = Math.sqrt((2 * fall) / G);
  const oneShot = times.length === 1 && times[0] === 0;
  const color = useMemo(() => new Color(), []);

  useFrame((state) => {
    const now = state.clock.elapsedTime;
    const t = clockTime();
    const prev = lastT.current;
    lastT.current = t;
    // Only a forward step of the playing clock releases drops (not a jump from the timeline).
    if (running && t > prev && t - prev < 30) {
      for (const dt of dropsBetween(times, prev, t)) {
        if (oneShot) {
          for (let i = 0; i < POUR_DROPS; i++) queue.current.push({ born: now + i * POUR_GAP, simT: dt });
        } else {
          queue.current.push({ born: now, simT: dt });
        }
      }
    }
    while (queue.current.length && (queue.current[0] as Drop).born <= now) {
      drops.current.push(queue.current.shift() as Drop);
      if (drops.current.length > POOL) drops.current.shift();
    }
    // Falling drops; a landed drop becomes a patch.
    drops.current = drops.current.filter((d) => {
      if (now - d.born < fallTime) return true;
      const f = frameAt(frames, d.simT + PATCH_LOOKAHEAD);
      patches.current.push({ born: now, angle: Math.random() * Math.PI * 2, hex: f?.flaskHex ?? '#ffffff' });
      if (patches.current.length > POOL) patches.current.shift();
      return false;
    });
    patches.current = patches.current.filter((p) => now - p.born < PATCH_LIFE);

    dropRefs.current.forEach((m, i) => {
      if (!m) return;
      const d = drops.current[i];
      m.visible = d !== undefined;
      if (!d) return;
      const tau = now - d.born;
      m.position.y = tipY - DROP_R - 0.5 * G * tau * tau;
      // Slightly stretched while falling fast.
      m.scale.set(1, 1 + Math.min(0.6, tau * 3), 1);
    });
    const depth = surfaceR * VORTEX_DEPTH_SHARE;
    patchRefs.current.forEach((m, i) => {
      if (!m) return;
      const p = patches.current[i];
      m.visible = p !== undefined;
      if (!p) return;
      const age = (now - p.born) / PATCH_LIFE;
      // Carried outward along a spiral by the vortex while it spreads.
      const r = surfaceR * 0.55 * Math.sqrt(age);
      const a = p.angle + age * 5;
      const u = r / surfaceR;
      m.position.set(Math.cos(a) * r, surfaceY - depth * (1 - u * u) + 0.03, Math.sin(a) * r);
      const size = DROP_R * 2 + surfaceR * 0.5 * age;
      m.scale.set(size, size * 0.7, 1);
      m.rotation.set(-Math.PI / 2, 0, -a);
      const mat = m.material as MeshBasicMaterial;
      mat.color.copy(color.set(p.hex));
      mat.opacity = 0.85 * (1 - age) * (1 - age);
    });
    if (drops.current.length || patches.current.length || queue.current.length) state.invalidate();
  });

  return (
    <group>
      {Array.from({ length: POOL }, (_, i) => (
        <mesh key={`d${i}`} ref={(m) => (dropRefs.current[i] = m)} visible={false} castShadow={false}>
          <sphereGeometry args={[DROP_R, 12, 10]} />
          <meshPhysicalMaterial color="#e8f1fb" roughness={0.05} transmission={0.6} thickness={DROP_R} ior={1.333} />
        </mesh>
      ))}
      {Array.from({ length: POOL }, (_, i) => (
        <mesh key={`p${i}`} ref={(m) => (patchRefs.current[i] = m)} visible={false} renderOrder={4}>
          <circleGeometry args={[1, 24]} />
          <meshBasicMaterial transparent depthWrite={false} depthTest={false} alphaMap={spot} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Sediment

/** Thickness of the sediment once all the metal has settled, cm (display). */
const SEDIMENT_MAX_CM = 0.6;

/** A dark layer on the flask's base, visible once the status is "precipitated"; thickens with the settled share. */
export function Sediment({ shape, frames, metal }: { shape: FlaskShape; frames: readonly LiveFrame[]; metal: MetalId }) {
  const ref = useRef<Mesh>(null);
  const r = (shape.bodyRadius - shape.heelRadius * 0.4) * S;
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const f = frameAt(frames, clockTime());
    const on = f !== null && f.state.status === 'precipitated';
    m.visible = on;
    if (!on || !f) return;
    const h = Math.max(0.02, SEDIMENT_MAX_CM * f.state.settledFraction);
    m.scale.set(1, h, 1);
    m.position.y = h / 2;
  });
  return (
    <mesh ref={ref} visible={false} receiveShadow>
      <cylinderGeometry args={[r, r, 1, 40]} />
      <meshStandardMaterial color={SCENE_COLORS.sediment[metal]} roughness={0.95} />
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Green laser pointer (Tyndall effect)

const BEAM_SEGMENTS = 24;
const POINTER = { length: 10, radius: 0.55, gap: 2 } as const;
/** Peak opacity of the beam's core and halo (display). */
const BEAM_CORE = 0.95;
const BEAM_HALO = 0.32;

interface LaserProps {
  shape: FlaskShape;
  /** Liquid height above the inner base, m. */
  liquidH: number;
  frames: readonly LiveFrame[];
  /** Height of the inner base above the bench, scene units. */
  baseY: number;
}

/**
 * A 532 nm pointer on a small lab jack to the right of the flask, aimed
 * through the liquid along −x. Inside the liquid the beam's brightness
 * follows N·C_sca(532) (beamVisibility) and fades with depth by the
 * extinction at 532 nm (Beer–Lambert). Invisible in air, as in the lab.
 * Origin: centre of the flask's inner base.
 */
export function Laser({ shape, liquidH, frames, baseY }: LaserProps) {
  const core = useRef<(Mesh | null)[]>([]);
  const halo = useRef<(Mesh | null)[]>([]);
  // Low in the liquid, where the flask is widest, but clear of the heel and the stir bar.
  const yM = Math.min(liquidH * 0.8, Math.max(shape.heelRadius, liquidH * 0.4));
  const y = yM * S;
  const r = Math.max(0.1, radiusAt(shape, yM) * S);
  const seg = (2 * r) / BEAM_SEGMENTS;
  const outer = (radiusAt(shape, yM) + shape.wall) * S;
  const pointerX = outer + POINTER.gap + POINTER.length / 2;
  const green = useMemo(() => new Color(SCENE_COLORS.laser).multiplyScalar(2), []);

  useFrame(() => {
    const f = frameAt(frames, clockTime());
    const vis = f ? beamVisibility(f.scattering.mu) : 0;
    const a = f?.scattering.absorbancePerCm ?? 0;
    for (let i = 0; i < BEAM_SEGMENTS; i++) {
      // Depth from where the beam enters (the +x wall), cm.
      const depth = (i + 0.5) * seg;
      const o = vis * beamRemaining(a, depth);
      const c = core.current[i];
      const h = halo.current[i];
      if (c) (c.material as MeshBasicMaterial).opacity = BEAM_CORE * o;
      if (h) (h.material as MeshBasicMaterial).opacity = BEAM_HALO * o;
    }
  });

  if (liquidH <= 0) return null;
  return (
    <group position={[0, y, 0]}>
      {Array.from({ length: BEAM_SEGMENTS }, (_, i) => {
        const x = r - (i + 0.5) * seg;
        return (
          <group key={i} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh ref={(m) => (core.current[i] = m)} renderOrder={5}>
              <cylinderGeometry args={[0.05, 0.05, seg, 6, 1, true]} />
              <meshBasicMaterial color={green} transparent opacity={0} depthWrite={false} depthTest={false} blending={AdditiveBlending} toneMapped={false} />
            </mesh>
            <mesh ref={(m) => (halo.current[i] = m)} renderOrder={5}>
              <cylinderGeometry args={[0.22, 0.22, seg, 10, 1, true]} />
              <meshBasicMaterial color={green} transparent opacity={0} depthWrite={false} depthTest={false} blending={AdditiveBlending} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      <LaserPointer x={pointerX} y={y} baseY={baseY} />
    </group>
  );
}

/** Pointer body on a lab jack standing on the bench. `y` is the beam height and `baseY` the inner base's height above the bench. */
function LaserPointer({ x, y, baseY }: { x: number; y: number; baseY: number }) {
  const aperture = useMemo(() => new Color(SCENE_COLORS.laser).multiplyScalar(3), []);
  const top = -POINTER.radius;
  const bottom = -(y + baseY);
  return (
    <group position={[x, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[POINTER.radius, POINTER.radius, POINTER.length, 24]} />
        <meshPhysicalMaterial color="#1d2330" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[-POINTER.length / 2 - 0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.18, 0.18, 0.06, 16]} />
        <meshBasicMaterial color={aperture} toneMapped={false} />
      </mesh>
      <mesh position={[0, (top + bottom) / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[4, top - bottom, 4]} />
        <meshPhysicalMaterial color="#59616e" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}
