import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, type BufferGeometry, type Group } from 'three';
import monoFont from '../../../assets/fonts/jetbrains-mono-latin-500-normal.woff?url';
import type { ErlenmeyerSpec } from '../../../data/apparatus';
import { formatNumber, toDisplay } from '../../../lib/units';
import { flaskShape, heightForVolume, radiusAt, type FlaskShape } from '../flaskGeometry';
import {
  flaskShellGeometry,
  liquidBodyGeometry,
  liquidSurfaceRadius,
  polarDiscGeometry,
  shapeVortex,
} from './geometry';
import { M_TO_SCENE, SCENE_COLORS, STIR_VISUAL_REV_PER_S, VORTEX_DEPTH_SHARE } from './layout';

const S = M_TO_SCENE;

/** Borosilicate glass: physically based transmission, low roughness, ior 1.5. */
export function GlassMaterial({ thickness = 0.35 }: { thickness?: number }) {
  return (
    <meshPhysicalMaterial
      color="#f4f8fc"
      // A little less than full transmission keeps the glass visible against the dark room.
      transmission={0.9}
      roughness={0.06}
      metalness={0}
      ior={1.5}
      thickness={thickness}
      clearcoat={1}
      clearcoatRoughness={0.04}
      specularIntensity={1}
      envMapIntensity={1.4}
      // The liquid is drawn after the glass and must not be hidden behind it.
      depthWrite={false}
    />
  );
}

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
  hex: string;
  opacity: number;
  stirring: boolean;
}

const RINGS = 10;
const SEGMENTS = 48;

/** The solution: a body following the flask's inner wall and a top surface that dips into a vortex while stirring. */
function Liquid({ shape, volumeL, hex, opacity, stirring }: LiquidProps) {
  const h = heightForVolume(shape, volumeL);
  const body = useMemo(() => (h > 0 ? liquidBodyGeometry(shape, h) : null), [shape, h]);
  const radius = liquidSurfaceRadius(shape, h);
  const surface = useMemo(() => polarDiscGeometry(radius, RINGS, SEGMENTS), [radius]);
  useEffect(() => () => body?.dispose(), [body]);
  useEffect(() => () => surface.dispose(), [surface]);

  const color = useMemo(() => new Color(hex), [hex]);
  const depth = useRef(0);
  const phase = useRef(0);
  // Never deeper than half the liquid, so a shallow layer does not expose the base.
  const targetDepth = stirring ? Math.min(radius * VORTEX_DEPTH_SHARE, h * S * 0.5) : 0;

  useFrame((state, dt) => {
    const d = depth.current;
    const next = d + (targetDepth - d) * (1 - Math.exp(-dt * 3));
    const moving = Math.abs(next - d) > 1e-4 || stirring;
    if (!moving) return;
    depth.current = Math.abs(next - targetDepth) < 1e-4 ? targetDepth : next;
    phase.current += dt * 6;
    shapeVortex(surface as BufferGeometry, RINGS, SEGMENTS, depth.current, phase.current);
    if (depth.current !== targetDepth) state.invalidate();
  });

  if (!body) return null;
  const common = {
    color,
    emissive: color,
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0,
    transparent: true,
    opacity,
    depthWrite: false,
  } as const;
  return (
    <group>
      <mesh geometry={body} renderOrder={1}>
        <meshPhysicalMaterial {...common} />
      </mesh>
      <mesh geometry={surface} position={[0, h * S, 0]} renderOrder={2}>
        <meshPhysicalMaterial {...common} side={DoubleSide} clearcoat={1} clearcoatRoughness={0.1} />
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
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[radius, length - radius * 2, 4, 12]} />
        <meshStandardMaterial color={SCENE_COLORS.ptfe} roughness={0.45} />
      </mesh>
    </group>
  );
}

export interface FlaskProps {
  spec: ErlenmeyerSpec;
  volumeL: number;
  liquidHex: string;
  liquidOpacity: number;
  stirring: boolean;
}

/** The flask with its graduations, the solution and the stir bar. Origin: centre of the outer base. */
export function Flask({ spec, volumeL, liquidHex, liquidOpacity, stirring }: FlaskProps) {
  const shape = useMemo(() => flaskShape(spec), [spec]);
  const shell = useMemo(() => flaskShellGeometry(shape), [shape]);
  useEffect(() => () => shell.dispose(), [shell]);
  return (
    <group>
      {/* Inner base sits one wall thickness above the outer base. */}
      <group position={[0, shape.wall * S, 0]}>
        <StirBar shape={shape} stirring={stirring} />
        <Liquid shape={shape} volumeL={volumeL} hex={liquidHex} opacity={liquidOpacity} stirring={stirring} />
        <Graduations shape={shape} spec={spec} />
        <mesh geometry={shell} renderOrder={3}>
          <GlassMaterial />
        </mesh>
      </group>
    </group>
  );
}
