import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { DoubleSide, type BufferGeometry, type Group, type MeshPhysicalMaterial } from 'three';
import monoFont from '../../../assets/fonts/jetbrains-mono-latin-500-normal.woff?url';
import type { ErlenmeyerSpec } from '../../../data/apparatus';
import { formatNumber, toDisplay } from '../../../lib/units';
import { flaskShape, heightForVolume, radiusAt, type FlaskShape } from '../flaskGeometry';
import { clockTime } from '../../../store/simClock';
import {
  flaskShellGeometry,
  liquidBodyGeometry,
  liquidSurfaceRadius,
  polarDiscGeometry,
  shapeVortex,
} from './geometry';
import { Glass } from './Glass';
import { M_TO_SCENE, MENISCUS_CM, SCENE_COLORS, STIR_VISUAL_REV_PER_S, VORTEX_DEPTH_SHARE } from './layout';

const S = M_TO_SCENE;

/** Enamel graduation marks: a short arc and the volume, on the side facing the default camera. */
function Graduations({ shape, spec }: { shape: FlaskShape; spec: ErlenmeyerSpec }) {
  const azimuth = 0.55; // radians from +z towards +x: the side the default camera sees
  const marks = spec.graduations.value;
  const slope = Math.atan((shape.bodyRadius - shape.neckRadius) / (shape.shoulderHeight - shape.heelRadius));
  return (
    <group rotation={[0, azimuth, 0]}>
      {marks.map((v, i) => {
        const y = heightForVolume(shape, v);
        const r = (radiusAt(shape, y) + shape.wall) * S + 0.012;
        const last = i === marks.length - 1;
        const label = `${formatNumber(toDisplay(v, 'mL'), 0)}${last ? ' mL' : ''}`;
        return (
          <group key={v} position={[0, y * S, 0]}>
            {/* The arc runs from the label (+z, rotated by azimuth) towards −x. */}
            <mesh rotation={[Math.PI / 2, 0, Math.PI / 2]}>
              <torusGeometry args={[r, 0.035, 3, 20, 0.44]} />
              <meshBasicMaterial color={SCENE_COLORS.graduation} transparent opacity={0.85} />
            </mesh>
            <Text
              font={monoFont}
              position={[0.25, 0.02, r + 0.01]}
              rotation={[-slope, 0, 0]}
              fontSize={Math.max(0.42, r * 0.11)}
              anchorX="left"
              anchorY="middle"
              color={SCENE_COLORS.graduation}
              fillOpacity={0.85}
            >
              {label}
            </Text>
          </group>
        );
      })}
    </group>
  );
}

interface LiquidProps {
  shape: FlaskShape;
  volumeL: number;
  /** Colour of the solution at simulated time t (the flask view, "#rrggbb"). */
  hexAt: (t: number) => string;
  stirring: boolean;
}

const RINGS = 10;
const SEGMENTS = 48;

/**
 * The solution: a body following the flask's inner wall and a top surface
 * with a small meniscus that dips into a vortex while stirring. The engine's
 * flask colour already holds the Beer–Lambert depth of the flask path, so
 * the attenuation distance is that path: light crossing the body leaves with
 * exactly that colour. It follows the clock in useFrame (no React render).
 */
function Liquid({ shape, volumeL, hexAt, stirring }: LiquidProps) {
  const h = heightForVolume(shape, volumeL);
  // Shallow layers get a smaller meniscus so it never reaches the base.
  const meniscus = Math.min(MENISCUS_CM, h * S * 0.2);
  const body = useMemo(() => (h > 0 ? liquidBodyGeometry(shape, h + meniscus / S) : null), [shape, h, meniscus]);
  const radius = liquidSurfaceRadius(shape, h);
  const surface = useMemo(() => {
    const g = polarDiscGeometry(radius, RINGS, SEGMENTS);
    shapeVortex(g, RINGS, SEGMENTS, 0, 0, meniscus);
    return g;
  }, [radius, meniscus]);
  useEffect(() => () => body?.dispose(), [body]);
  useEffect(() => () => surface.dispose(), [surface]);

  const depth = useRef(0);
  const phase = useRef(0);
  const bodyMat = useRef<MeshPhysicalMaterial>(null);
  const topMat = useRef<MeshPhysicalMaterial>(null);
  const shownHex = useRef('');
  // Never deeper than half the liquid, so a shallow layer does not expose the base.
  const targetDepth = stirring ? Math.min(radius * VORTEX_DEPTH_SHARE, h * S * 0.5) : 0;

  useFrame((state, dt) => {
    const hex = hexAt(clockTime());
    if (hex !== shownHex.current && bodyMat.current && topMat.current) {
      shownHex.current = hex;
      bodyMat.current.attenuationColor.set(hex);
      topMat.current.attenuationColor.set(hex);
    }
    const d = depth.current;
    const next = d + (targetDepth - d) * (1 - Math.exp(-dt * 3));
    const moving = Math.abs(next - d) > 1e-4 || stirring;
    if (!moving) return;
    depth.current = Math.abs(next - targetDepth) < 1e-4 ? targetDepth : next;
    phase.current += dt * 6;
    shapeVortex(surface as BufferGeometry, RINGS, SEGMENTS, depth.current, phase.current, meniscus);
    if (depth.current !== targetDepth) state.invalidate();
  });

  if (!body) return null;
  // Light crosses the body of the flask: its inner diameter is the path.
  const path = shape.bodyRadius * 2 * S;
  const common = {
    color: '#ffffff',
    transmission: 1,
    thickness: path,
    attenuationColor: hexAt(clockTime()),
    attenuationDistance: path,
    roughness: 0.04,
    ior: 1.333,
    metalness: 0,
    envMapIntensity: 1,
  } as const;
  return (
    <group>
      {/* Double-sided: three then draws its back faces into the buffer the glass refracts. */}
      <mesh geometry={body} renderOrder={1}>
        <meshPhysicalMaterial ref={bodyMat} {...common} side={DoubleSide} />
      </mesh>
      <mesh geometry={surface} position={[0, h * S, 0]} renderOrder={2}>
        <meshPhysicalMaterial ref={topMat} {...common} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** PTFE-coated stir bar lying on the base; spins while stirring. */
function StirBar({ shape, stirring }: { shape: FlaskShape; stirring: boolean }) {
  const ref = useRef<Group>(null);
  // About a third of the base diameter, a typical bar for the flask size.
  const length = (shape.bodyRadius - shape.heelRadius) * 2 * S * 0.62;
  const radius = Math.max(0.22, length * 0.14);
  useFrame((_, dt) => {
    if (stirring && ref.current) ref.current.rotation.y += dt * Math.PI * 2 * STIR_VISUAL_REV_PER_S;
  });
  return (
    <group ref={ref} position={[0, radius + 0.02, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[radius, length - radius * 2, 6, 16]} />
        <meshPhysicalMaterial color={SCENE_COLORS.ptfe} roughness={0.5} sheen={0.3} />
      </mesh>
    </group>
  );
}

export interface FlaskProps {
  spec: ErlenmeyerSpec;
  volumeL: number;
  hexAt: (t: number) => string;
  stirring: boolean;
  /** Drawn inside, from the centre of the inner base (sediment, laser beam). */
  children?: ReactNode;
}

/** The flask with its graduations, the solution and the stir bar. Origin: centre of the outer base. */
export function Flask({ spec, volumeL, hexAt, stirring, children }: FlaskProps) {
  const shape = useMemo(() => flaskShape(spec), [spec]);
  const shell = useMemo(() => flaskShellGeometry(shape), [shape]);
  useEffect(() => () => shell.dispose(), [shell]);
  return (
    <group>
      {/* Inner base sits one wall thickness above the outer base. */}
      <group position={[0, shape.wall * S, 0]}>
        <StirBar shape={shape} stirring={stirring} />
        <Liquid shape={shape} volumeL={volumeL} hexAt={hexAt} stirring={stirring} />
        {children}
        <Graduations shape={shape} spec={spec} />
        {/* Drawn after the liquid; glass casts no dark shadow. */}
        <mesh geometry={shell} renderOrder={3}>
          <Glass kind="hero" thickness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
