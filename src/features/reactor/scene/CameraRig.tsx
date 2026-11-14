import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { cameraPose, FRAMING, type CameraCommand } from './layout';

/**
 * Shifts the image so the camera's target (the flask) sits on a
 * rule-of-thirds point instead of the centre, without moving the orbit
 * pivot. Phones keep the flask centred.
 */
function Framing() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const { width: w, height: h } = size;
    if (w >= 768) camera.setViewOffset(w, h, (0.5 - FRAMING.x) * w, (0.5 - FRAMING.y) * h, w, h);
    else camera.clearViewOffset();
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

interface CameraRigProps {
  command: CameraCommand | null;
  flaskHeight: number;
  plateTop: number;
}

/**
 * OrbitControls kept to sensible angles (never under the bench, never behind
 * the stand) and distances, plus smooth moves to the two preset views.
 */
export function CameraRig({ command, flaskHeight, plateTop }: CameraRigProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const goal = useRef<{ position: Vector3; target: Vector3 } | null>(null);

  useEffect(() => {
    if (!command) return;
    const pose = cameraPose(command.view, flaskHeight, plateTop);
    goal.current = { position: new Vector3(...pose.position), target: new Vector3(...pose.target) };
    invalidate();
  }, [command, flaskHeight, plateTop, invalidate]);

  useFrame((_, dt) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 5);
    camera.position.lerp(g.position, k);
    c.target.lerp(g.target, k);
    c.update();
    if (camera.position.distanceTo(g.position) < 0.05 && c.target.distanceTo(g.target) < 0.05) {
      camera.position.copy(g.position);
      c.target.copy(g.target);
      c.update();
      goal.current = null;
    }
    invalidate();
  });

  const initial = cameraPose('overview', flaskHeight, plateTop);
  return (
    <>
      <Framing />
      <OrbitControls
      ref={controls}
      makeDefault
      target={initial.target}
      enableDamping
      dampingFactor={0.12}
      enablePan={false}
      // Lowers the resolution while the camera moves (AdaptiveDpr).
      regress
      minDistance={12}
      maxDistance={140}
      minPolarAngle={0.25}
      maxPolarAngle={1.42}
      minAzimuthAngle={-1.25}
      maxAzimuthAngle={1.25}
      // A drag by the user cancels a move in progress.
      onStart={() => {
        goal.current = null;
      }}
      />
    </>
  );
}
