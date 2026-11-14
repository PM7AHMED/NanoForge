import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { MeshStandardMaterial, PointLight } from 'three';
import monoFont from '../../../assets/fonts/jetbrains-mono-latin-500-normal.woff?url';
import { formatNumber, toDisplay } from '../../../lib/units';
import { HOTPLATE, SCENE_COLORS } from './layout';

/** Dark matte lab bench top. Its surface is y = 0. */
export function Bench() {
  return (
    <mesh position={[0, -2, 14]} receiveShadow>
      <boxGeometry args={[220, 4, 120]} />
      <meshStandardMaterial color={SCENE_COLORS.bench} roughness={0.92} metalness={0} />
    </mesh>
  );
}

interface HotPlateProps {
  temperatureK: number;
  rpm: number;
  /** Heating level 0–1; the plate glows orange in proportion, fading in gradually. */
  heat: number;
}

/** Hot plate stirrer: body, ceramic top that glows when heating, digital display and two knobs. */
export function HotPlate({ temperatureK, rpm, heat }: HotPlateProps) {
  const plateMat = useRef<MeshStandardMaterial>(null);
  const glowLight = useRef<PointLight>(null);
  const level = useRef(0);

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
    if (plateMat.current) plateMat.current.emissiveIntensity = l * 1.3;
    if (glowLight.current) glowLight.current.intensity = l * 60;
  });

  const { width, depth, height, plate } = HOTPLATE;
  const front = depth / 2;
  const tempC = formatNumber(toDisplay(temperatureK, '°C'), 1, 1);
  return (
    <group>
      <mesh position={[0, height / 2, 0]} castShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={SCENE_COLORS.hotplateBody} roughness={0.55} />
      </mesh>
      {/* Ceramic heating plate */}
      <mesh position={[0, height + plate.thickness / 2, plate.z]}>
        <boxGeometry args={[plate.size, plate.thickness, plate.size]} />
        <meshStandardMaterial
          ref={plateMat}
          color={SCENE_COLORS.plate}
          roughness={0.35}
          emissive={SCENE_COLORS.glow}
          emissiveIntensity={0}
        />
      </mesh>
      <pointLight ref={glowLight} color={SCENE_COLORS.glow} position={[0, height + 1.5, plate.z]} intensity={0} distance={22} decay={2} />

      {/* Display */}
      <mesh position={[0, height * 0.62, front + 0.02]}>
        <planeGeometry args={[11, 2.6]} />
        <meshStandardMaterial color={SCENE_COLORS.display} roughness={0.25} />
      </mesh>
      <Text
        font={monoFont}
        position={[-2.7, height * 0.62, front + 0.05]}
        fontSize={0.85}
        color={SCENE_COLORS.tempLed}
        anchorX="center"
        anchorY="middle"
      >
        {`${tempC} °C`}
      </Text>
      <Text
        font={monoFont}
        position={[2.9, height * 0.62, front + 0.05]}
        fontSize={0.85}
        color={SCENE_COLORS.rpmLed}
        anchorX="center"
        anchorY="middle"
      >
        {`${formatNumber(rpm, 0)} rpm`}
      </Text>

      {/* Knobs: heat and stirring */}
      {[-4.6, 4.6].map((x) => (
        <mesh key={x} position={[x, height * 0.25, front + 0.6]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.1, 1.2, 1.2, 20]} />
          <meshStandardMaterial color="#2a3240" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}
