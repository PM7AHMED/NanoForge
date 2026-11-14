import { useMemo } from 'react';
import { CylinderGeometry, Vector3 } from 'three';
import { GlassMaterial } from './Flask';
import { RACK, SCENE_COLORS, STAND } from './layout';

/** Retort stand: base plate and rod. */
export function Stand() {
  return (
    <group position={[STAND.x, 0, STAND.z]}>
      <mesh position={[0, 0.5, 4]} castShadow>
        <boxGeometry args={[12, 1, 18]} />
        <meshStandardMaterial color="#2b3443" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, STAND.rodHeight / 2, 0]} castShadow>
        <cylinderGeometry args={[STAND.rodRadius, STAND.rodRadius, STAND.rodHeight, 12]} />
        <meshStandardMaterial color={SCENE_COLORS.metal} roughness={0.3} metalness={0.8} />
      </mesh>
    </group>
  );
}

/** A clamp from the stand rod to the tool at (x, y, z), holding it by a short jaw. */
export function Clamp({ to }: { to: [number, number, number] }) {
  const [x, y, z] = to;
  const from = new Vector3(STAND.x, y, STAND.z);
  const end = new Vector3(x, y, z);
  const mid = from.clone().add(end).multiplyScalar(0.5);
  const len = from.distanceTo(end);
  const angle = Math.atan2(end.z - from.z, end.x - from.x);
  return (
    <group>
      <mesh position={[STAND.x, y, STAND.z]}>
        <boxGeometry args={[1.6, 1.6, 1.6]} />
        <meshStandardMaterial color="#39424f" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={mid} rotation={[0, -angle, Math.PI / 2]}>
        <cylinderGeometry args={[0.28, 0.28, len, 8]} />
        <meshStandardMaterial color={SCENE_COLORS.metal} roughness={0.3} metalness={0.8} />
      </mesh>
      <mesh position={[x, y, z]}>
        <boxGeometry args={[1.9, 1.1, 1.9]} />
        <meshStandardMaterial color="#c9472f" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Graduation ticks on a vertical tube: thin dark rings every `every` cm. */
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
      <meshStandardMaterial color="#cfe3ff" transparent opacity={0.28} depthWrite={false} roughness={0.1} />
    </mesh>
  );
}

const BURETTE = { radius: 0.62, length: 46, fill: 0.88 } as const;

/** Burette for NaBH₄: graduated tube, PTFE stopcock and a drawn tip. Origin: the tip. */
export function Burette() {
  const tip = useMemo(() => new CylinderGeometry(0.62 * 0.45, 0.08, 3, 12), []);
  const tubeBottom = 4.2;
  const tubeTop = tubeBottom + BURETTE.length;
  return (
    <group>
      <mesh geometry={tip} position={[0, 1.5, 0]}>
        <GlassMaterial thickness={0.2} />
      </mesh>
      {/* Stopcock: barrel, PTFE key and handle */}
      <mesh position={[0, 3.4, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 1.8, 12]} />
        <GlassMaterial thickness={0.3} />
      </mesh>
      <mesh position={[0, 3.4, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.32, 0.26, 2.6, 12]} />
        <meshStandardMaterial color={SCENE_COLORS.ptfe} roughness={0.5} />
      </mesh>
      <mesh position={[1.6, 3.4, 0]}>
        <boxGeometry args={[0.5, 1.6, 0.35]} />
        <meshStandardMaterial color={SCENE_COLORS.ptfe} roughness={0.5} />
      </mesh>
      <Column radius={BURETTE.radius * 0.82} from={tubeBottom} to={tubeBottom + BURETTE.length * BURETTE.fill} />
      <mesh position={[0, (tubeBottom + tubeTop) / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[BURETTE.radius, BURETTE.radius, BURETTE.length, 20, 1, true]} />
        <GlassMaterial thickness={0.2} />
      </mesh>
      <Ticks radius={BURETTE.radius} from={tubeBottom + 3} to={tubeTop - 3} every={1} />
    </group>
  );
}

const PIPETTE = { radius: 0.42, length: 30 } as const;

/** Graduated pipette for the citrate, with a rubber bulb on top. Origin: the tip. */
export function Pipette() {
  const tipLen = 4;
  const top = tipLen + PIPETTE.length;
  return (
    <group>
      <mesh position={[0, tipLen / 2, 0]}>
        <cylinderGeometry args={[PIPETTE.radius, 0.07, tipLen, 12]} />
        <GlassMaterial thickness={0.2} />
      </mesh>
      <Column radius={PIPETTE.radius * 0.75} from={tipLen} to={tipLen + 10} />
      <mesh position={[0, tipLen + PIPETTE.length / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[PIPETTE.radius, PIPETTE.radius, PIPETTE.length, 16, 1, true]} />
        <GlassMaterial thickness={0.2} />
      </mesh>
      <Ticks radius={PIPETTE.radius} from={tipLen + 1} to={top - 6} every={1} />
      {/* Pipette bulb */}
      <mesh position={[0, top + 1.2, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 2.4, 12]} />
        <meshStandardMaterial color={SCENE_COLORS.bulb} roughness={0.7} />
      </mesh>
      <mesh position={[0, top + 4.2, 0]} castShadow>
        <sphereGeometry args={[2.1, 18, 14]} />
        <meshStandardMaterial color={SCENE_COLORS.bulb} roughness={0.7} />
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
    <group position={[RACK.x, 0, RACK.z]}>
      <mesh position={[0, RACK.height / 2, 0]} castShadow>
        <boxGeometry args={[RACK.width, RACK.height, RACK.depth]} />
        <meshStandardMaterial color="#e7eaee" roughness={0.6} />
      </mesh>
      {Array.from({ length: n }, (_, i) => {
        const x = -RACK.width / 2 + 1 + pitch * (i + 0.5);
        return (
          <group key={i} position={[x, RACK.height - 1.6, 0]}>
            <mesh position={[0, 2.6, 0]} renderOrder={3}>
              <cylinderGeometry args={[vialR, vialR, 5.2, 16, 1, true]} />
              <GlassMaterial thickness={0.15} />
            </mesh>
            <mesh position={[0, 5.5, 0]}>
              <cylinderGeometry args={[vialR * 1.05, vialR * 1.05, 0.9, 16]} />
              <meshStandardMaterial color="#2f3a4a" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
