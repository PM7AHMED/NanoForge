import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  framePose,
  safeAreaOffset,
  type CameraCommand,
  type CameraView,
  type Frame,
  type SafeArea,
  type SetGeometry,
} from './layout';

/** Damping rate of camera moves and of the view offset: ~95 % of the way in 0.4 s. */
const RATE = 1 / 0.133;

interface CameraRigProps {
  command: CameraCommand | null;
  geometry: SetGeometry;
  /** Part of the canvas not under a panel or the timeline (null: the whole canvas). */
  safe: SafeArea | null;
}

/**
 * Frames the set inside the safe area. The target is centred there with
 * camera.setViewOffset (an off-axis projection, not a sideways move), and the
 * camera distance is the closest that keeps the content inside it. Both
 * follow the safe area smoothly when a panel collapses or the window resizes,
 * until the user orbits; "إعادة الكاميرا" / "اقترب من الدورق" resume it.
 */
export function CameraRig({ command, geometry, safe }: CameraRigProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const frame: Frame = useMemo(
    () => ({
      width: size.width,
      height: size.height,
      safe: safe ?? { left: 0, top: 0, right: size.width, bottom: size.height },
    }),
    [size.width, size.height, safe],
  );

  const view = useRef<CameraView>('overview');
  const follow = useRef(true);
  const placed = useRef(false);
  const goal = useRef<{ position: Vector3; target: Vector3 } | null>(null);
  const offset = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    if (command) {
      view.current = command.view;
      follow.current = true;
    }
  }, [command]);

  useEffect(() => {
    if (!follow.current) return;
    const pose = framePose(view.current, geometry, frame);
    const next = { position: new Vector3(...pose.position), target: new Vector3(...pose.target) };
    const c = controls.current;
    if (!placed.current && c) {
      // First framing: no animation.
      camera.position.copy(next.position);
      c.target.copy(next.target);
      c.update();
      placed.current = true;
      goal.current = null;
    } else {
      goal.current = next;
    }
    invalidate();
  }, [command, geometry, frame, camera, invalidate]);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * RATE);
    let moving = false;

    // View offset: centre of the safe area.
    const [tx, ty] = safeAreaOffset(frame);
    const o = offset.current;
    const resized = !o || o.w !== frame.width || o.h !== frame.height;
    const x = o && !resized ? o.x + (tx - o.x) * k : tx;
    const y = o && !resized ? o.y + (ty - o.y) * k : ty;
    const settled = Math.abs(tx - x) < 0.25 && Math.abs(ty - y) < 0.25;
    const nx = settled ? tx : x;
    const ny = settled ? ty : y;
    if (resized || !o || nx !== o.x || ny !== o.y) {
      camera.setViewOffset(frame.width, frame.height, nx, ny, frame.width, frame.height);
      offset.current = { x: nx, y: ny, w: frame.width, h: frame.height };
    }
    if (!settled) moving = true;

    // Camera position and orbit target.
    const g = goal.current;
    const c = controls.current;
    if (g && c) {
      camera.position.lerp(g.position, k);
      c.target.lerp(g.target, k);
      c.update();
      if (camera.position.distanceTo(g.position) < 0.03 && c.target.distanceTo(g.target) < 0.03) {
        camera.position.copy(g.position);
        c.target.copy(g.target);
        c.update();
        goal.current = null;
      } else {
        moving = true;
      }
    }
    if (moving) invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      enablePan={false}
      // Lowers the resolution while the camera moves (AdaptiveDpr).
      regress
      minDistance={15}
      maxDistance={170}
      // From almost overhead down to a few degrees above the bench.
      minPolarAngle={0.3}
      maxPolarAngle={1.5}
      minAzimuthAngle={-1.2}
      maxAzimuthAngle={1.2}
      // A drag by the user stops the camera following the safe area until a preset is chosen.
      onStart={() => {
        goal.current = null;
        follow.current = false;
      }}
    />
  );
}
