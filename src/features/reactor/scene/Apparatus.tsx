import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import { Vector3 } from 'three';
import { Glass } from './Glass';
import { BURETTE, PIPETTE, RACK, SCENE_COLORS, STAND } from './layout';

/** Brushed stainless steel. */
function Steel() {
  return <meshPhysicalMaterial color={SCENE_COLORS.steel} metalness={1} roughness={0.3} anisotropy={0.6} />;
}

/** Retort stand: painted cast-iron base and a brushed steel rod. */
export function Stand() {
  const { base } = STAND;
  return (
    <group position={[STAND.x, 0, STAND.z]}>
      <RoundedBox
        args={[base.width, base.height, base.depth]}
        radius={0.35}
        smoothness={3}
        position={[0, base.height / 2, base.depth / 2 - base.behind]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={SCENE_COLORS.castIron} roughness={0.55} metalness={0.3} clearcoat={0.2} />
      </RoundedBox>
      <mesh position={[0, STAND.rodHeight / 2, 0]} castShadow>
        <cylinderGeometry args={[STAND.rodRadius, STAND.rodRadius, STAND.rodHeight, 24]} />
        <Steel />
      </mesh>
    </group>
  );
}

/** A clamp from the stand rod to the tool at (x, y, z): boss head, steel arm and rubber-lined jaw. */
export function Clamp({ to }: { to: [number, number, number] }) {
  const [x, y, z] = to;
  const from = new Vector3(STAND.x, y, STAND.z);
  const end = new Vector3(x, y, z);
  const mid = from.clone().add(end).multiplyScalar(0.5);
  const len = from.distanceTo(end);
  const angle = Math.atan2(end.z - from.z, end.x - from.x);
  return (
    <group>
      <RoundedBox args={[2.2, 2.2, 2.2]} radius={0.3} smoothness={3} position={[STAND.x, y, STAND.z]} castShadow>
        <meshPhysicalMaterial color="#39424f" roughness={0.45} metalness={0.6} />
      </RoundedBox>
      <mesh position={[STAND.x, y, STAND.z + 1.6]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 1.4, 12]} />
        <Steel />
      </mesh>
      <mesh position={mid} rotation={[0, -angle, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, len, 16]} />
        <Steel />
      </mesh>
      <RoundedBox args={[2.2, 1.3, 2.2]} radius={0.25} smoothness={3} position={[x, y, z]} castShadow>
        <meshPhysicalMaterial color="#b8412b" roughness={0.65} />
      </RoundedBox>
    </group>
  );
}

/** Graduation ticks on a vertical tube: thin enamel rings every `every` cm. */
function Ticks({ radius, from, to, every }: { radius: number; from: number; to: number; every: number }) {
  const ys = useMemo(() => {
    const out: number[] = [];
    for (let y = from; y <= to + 1e-6; y += every) out.push(y);
    return out;
  }, [from, to, every]);
  return (
    <group>
      {ys.map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <torusGeometry args={[radius + 0.01, 0.018, 3, 12, i % 5 === 0 ? 1.6 : 0.8]} />
          <meshBasicMaterial color="#dfe8f5" transparent opacity={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** Thin column of solution inside a tube. */
function Column({ radius, from, to }: { radius: number; from: number; to: number }) {
  return (
    <mesh position={[0, (from + to) / 2, 0]} renderOrder={1}>
      <cylinderGeometry args={[radius, radius, to - from, 16]} />
      <meshPhysicalMaterial color="#ffffff" transmission={1} roughness={0.05} ior={1.333} thickness={radius * 2} attenuationColor="#e6f0ff" attenuationDistance={20} />
    </mesh>
  );
}

/** 50 mL burette for NaBH₄: graduated tube, PTFE stopcock and a drawn tip. Origin: the tip. */
export function Burette() {
  const tubeBottom = 4.2;
  const tubeTop = tubeBottom + BURETTE.length;
  return (
    <group>
      <mesh position={[0, 1.5, 0]}>
        <cylinderGeometry args={[BURETTE.radius * 0.45, 0.08, 3, 16]} />
        <Glass kind="cheap" thickness={0.2} />
      </mesh>
      {/* Stopcock: barrel, PTFE key and handle */}
      <mesh position={[0, 3.4, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 1.8, 16]} />
        <Glass kind="cheap" thickness={0.3} />
      </mesh>
      <mesh position={[0, 3.4, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.32, 0.26, 2.6, 16]} />
        <meshPhysicalMaterial color={SCENE_COLORS.ptfe} roughness={0.5} />
      </mesh>
      <RoundedBox args={[0.5, 1.6, 0.35]} radius={0.12} smoothness={2} position={[1.6, 3.4, 0]}>
        <meshPhysicalMaterial color={SCENE_COLORS.ptfe} roughness={0.5} />
      </RoundedBox>
      <Column radius={BURETTE.radius * 0.8} from={tubeBottom} to={tubeBottom + BURETTE.length * BURETTE.fill} />
      <mesh position={[0, (tubeBottom + tubeTop) / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[BURETTE.radius, BURETTE.radius, BURETTE.length, 24, 1, true]} />
        <Glass kind="tool" thickness={0.2} />
      </mesh>
      <Ticks radius={BURETTE.radius} from={tubeBottom + 4} to={tubeTop - 6} every={1} />
    </group>
  );
}

/** Graduated pipette for the citrate, with a rubber bulb on top. Origin: the tip. */
export function Pipette() {
  const tipLen = 4;
  const top = tipLen + PIPETTE.length;
  return (
    <group>
      <mesh position={[0, tipLen / 2, 0]}>
        <cylinderGeometry args={[PIPETTE.radius, 0.07, tipLen, 16]} />
        <Glass kind="cheap" thickness={0.2} />
      </mesh>
      <Column radius={PIPETTE.radius * 0.72} from={tipLen} to={tipLen + 10} />
      <mesh position={[0, tipLen + PIPETTE.length / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[PIPETTE.radius, PIPETTE.radius, PIPETTE.length, 20, 1, true]} />
        <Glass kind="tool" thickness={0.2} />
      </mesh>
      <Ticks radius={PIPETTE.radius} from={tipLen + 1} to={top - 6} every={1} />
      {/* Pipette bulb */}
      <mesh position={[0, top + 1.2, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 2.4, 16]} />
        <meshPhysicalMaterial color={SCENE_COLORS.bulb} roughness={0.55} sheen={0.4} />
      </mesh>
      <mesh position={[0, top + 4.2, 0]} castShadow>
        <sphereGeometry args={[2.1, 24, 18]} />
        <meshPhysicalMaterial color={SCENE_COLORS.bulb} roughness={0.55} sheen={0.4} />
      </mesh>
    </group>
  );
}

/** Rack with empty sample vials, one per aliquot. Aliquots fill them in a later step. */
export function VialRack({ count }: { count: number }) {
  const n = Math.max(1, count);
  const pitch = (RACK.width - 2) / n;
  const vialR = Math.min(0.95, pitch * 0.38);
  return (
    <group position={[RACK.x, 0, RACK.z]} rotation={[0, RACK.rotationY, 0]}>
      <RoundedBox args={[RACK.width, RACK.height, RACK.depth]} radius={0.3} smoothness={3} position={[0, RACK.height / 2, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#e7eaee" roughness={0.6} />
      </RoundedBox>
      {Array.from({ length: n }, (_, i) => {
        const x = -RACK.width / 2 + 1 + pitch * (i + 0.5);
        return (
          <group key={i} position={[x, RACK.height - 1.6, 0]}>
            <mesh position={[0, 2.6, 0]} renderOrder={3}>
              <cylinderGeometry args={[vialR, vialR, 5.2, 20, 1, true]} />
              <Glass kind="cheap" thickness={0.15} />
            </mesh>
            <mesh position={[0, 5.5, 0]} castShadow>
              <cylinderGeometry args={[vialR * 1.05, vialR * 1.05, 0.9, 20]} />
              <meshPhysicalMaterial color="#2f3a4a" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
