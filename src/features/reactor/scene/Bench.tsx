import { RoundedBox, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, RepeatWrapping, type MeshPhysicalMaterial, type PointLight } from 'three';
import monoFont from '../../../assets/fonts/jetbrains-mono-latin-500-normal.woff?url';
import { formatNumber, toDisplay } from '../../../lib/units';
import { cycloramaGeometry, knurledKnobGeometry } from './geometry';
import { BENCH, HOTPLATE, SCENE_COLORS } from './layout';

/** Soft blotchy greyscale noise around `mean`, for a subtle roughness variation. */
function noiseTexture(mean: number, spread: number, seed = 7): CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  if (ctx) {
    const g = Math.round(mean * 255);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i++) {
      const v = Math.round((mean + (rand() - 0.5) * 2 * spread) * 255);
      const x = rand() * size;
      const y = rand() * size;
      const r = 6 + rand() * 28;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Lab bench: a dark epoxy-resin slab with thickness and a bevelled edge. Its top is y = 0. */
export function Bench() {
  const roughness = useMemo(() => {
    const t = noiseTexture(0.45, 0.06);
    t.repeat.set(24, 4);
    return t;
  }, []);
  useEffect(() => () => roughness.dispose(), [roughness]);
  return (
    <RoundedBox
      args={[BENCH.width, BENCH.thickness, BENCH.depth]}
      radius={BENCH.bevel}
      smoothness={4}
      position={[0, -BENCH.thickness / 2, BENCH.z]}
      receiveShadow
    >
      <meshPhysicalMaterial
        color={SCENE_COLORS.bench}
        roughness={1}
        roughnessMap={roughness}
        metalness={0}
        clearcoat={0.3}
        clearcoatRoughness={0.35}
        // Dark resin: keep the studio softboxes from washing it out.
        envMapIntensity={0.35}
      />
    </RoundedBox>
  );
}

/** Seamless studio backdrop behind the bench with a soft navy gradient, and faint shelves far back. */
export function Backdrop() {
  const geometry = useMemo(
    () =>
      cycloramaGeometry({
        width: 1100,
        floorY: -BENCH.thickness - 0.02,
        floorFront: 140,
        curveStart: -60,
        radius: 50,
        wallHeight: 260,
        bottom: SCENE_COLORS.cycBottom,
        middle: SCENE_COLORS.cycMiddle,
        top: SCENE_COLORS.cycTop,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const wallZ = -110;
  const shelf = '#131c2c';
  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
      </mesh>
      {/* Shelf silhouettes: low contrast, softened by the fog. */}
      {[
        { x: -70, y: 62 },
        { x: -70, y: 92 },
        { x: 78, y: 70 },
      ].map(({ x, y }) => (
        <group key={`${x}-${y}`} position={[x, y, wallZ + 9]}>
          <mesh>
            <boxGeometry args={[64, 1.6, 18]} />
            <meshStandardMaterial color={shelf} roughness={0.9} />
          </mesh>
          {[-24, -15, -4, 9, 20].map((bx, i) => (
            <mesh key={bx} position={[bx, 0.8 + (6 + (i % 3) * 3) / 2, 0]}>
              <cylinderGeometry args={[2 + (i % 2), 2 + (i % 2), 6 + (i % 3) * 3, 12]} />
              <meshStandardMaterial color={shelf} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

interface HotPlateProps {
  temperatureK: number;
  rpm: number;
  /** Heating level 0–1; the plate glows orange in proportion, fading in gradually. */
  heat: number;
}

/** LED colour pushed above 1 so the bloom pass picks it up. */
const led = (hex: string) => new Color(hex).multiplyScalar(2.2);

/**
 * Hot plate stirrer: matte painted-metal body on rubber feet, glossy white
 * ceramic top that glows when heating, an emissive display and two knurled knobs.
 */
export function HotPlate({ temperatureK, rpm, heat }: HotPlateProps) {
  const plateMat = useRef<MeshPhysicalMaterial>(null);
  const glowLight = useRef<PointLight>(null);
  const level = useRef(0);
  const knob = useMemo(() => knurledKnobGeometry(1.25, 1.4), []);
  useEffect(() => () => knob.dispose(), [knob]);
  const tempColor = useMemo(() => led(SCENE_COLORS.tempLed), []);
  const rpmColor = useMemo(() => led(SCENE_COLORS.rpmLed), []);

  useFrame((state, dt) => {
    const cur = level.current;
    if (Math.abs(heat - cur) < 0.002) {
      if (cur !== heat) level.current = heat;
    } else {
      // Gradual: about 2 s to reach the target, like a ceramic plate warming up.
      level.current = cur + (heat - cur) * (1 - Math.exp(-dt * 1.5));
      state.invalidate();
    }
    const l = level.current;
    if (plateMat.current) plateMat.current.emissiveIntensity = l * 1.6;
    if (glowLight.current) glowLight.current.intensity = l * 80;
  });

  const { width, depth, height, feet, plate } = HOTPLATE;
  const front = depth / 2;
  const bodyMid = feet + height / 2;
  const displayY = feet + height * 0.62;
  const tempC = formatNumber(toDisplay(temperatureK, '°C'), 1, 1);
  return (
    <group>
      {/* Rubber feet */}
      {[
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[(sx as number) * (width / 2 - 2), feet / 2, (sz as number) * (depth / 2 - 2)]}>
          <cylinderGeometry args={[1, 1.1, feet, 16]} />
          <meshStandardMaterial color={SCENE_COLORS.rubber} roughness={0.9} />
        </mesh>
      ))}
      <RoundedBox args={[width, height, depth]} radius={0.9} smoothness={4} position={[0, bodyMid, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color={SCENE_COLORS.hotplateBody} metalness={0.25} roughness={0.55} clearcoat={0.1} />
      </RoundedBox>
      {/* Ceramic heating plate */}
      <RoundedBox
        args={[plate.size, plate.thickness, plate.size]}
        radius={0.2}
        smoothness={3}
        position={[0, feet + height + plate.thickness / 2, plate.z]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          ref={plateMat}
          color={SCENE_COLORS.plate}
          roughness={0.12}
          clearcoat={0.8}
          clearcoatRoughness={0.05}
          emissive={SCENE_COLORS.glow}
          emissiveIntensity={0}
        />
      </RoundedBox>
      <pointLight
        ref={glowLight}
        color={SCENE_COLORS.glow}
        position={[0, feet + height + 2, plate.z]}
        intensity={0}
        distance={26}
        decay={2}
      />

      {/* Display: dark glass window with emissive digits */}
      <mesh position={[0, displayY, front + 0.02]}>
        <planeGeometry args={[11, 2.6]} />
        <meshPhysicalMaterial color={SCENE_COLORS.display} roughness={0.15} clearcoat={1} />
      </mesh>
      <Text font={monoFont} position={[-2.7, displayY, front + 0.05]} fontSize={0.85} anchorX="center" anchorY="middle">
        {`${tempC} °C`}
        <meshBasicMaterial color={tempColor} toneMapped={false} />
      </Text>
      <Text font={monoFont} position={[2.9, displayY, front + 0.05]} fontSize={0.85} anchorX="center" anchorY="middle">
        {`${formatNumber(rpm, 0)} rpm`}
        <meshBasicMaterial color={rpmColor} toneMapped={false} />
      </Text>

      {/* Knurled knobs: heat and stirring */}
      {[-6.5, 6.5].map((x) => (
        <group key={x} position={[x, feet + height * 0.28, front + 0.7]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={knob} castShadow>
            <meshPhysicalMaterial color="#2a3038" roughness={0.38} metalness={0.1} clearcoat={0.4} />
          </mesh>
          <mesh position={[0, 0.72, -0.6]}>
            <boxGeometry args={[0.18, 0.05, 0.7]} />
            <meshBasicMaterial color="#e8eef7" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
