import { Html, RoundedBox } from '@react-three/drei';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
export function Burette({ drainedMl = 0 }: { drainedMl?: number }) {
  const tubeBottom = 4.2;
  const tubeTop = tubeBottom + BURETTE.length;
  // The column drops as the solution runs out (1 mL per cm of scale).
  const level = Math.max(tubeBottom + 0.5, tubeBottom + BURETTE.length * BURETTE.fill - drainedMl * BURETTE.cmPerMl);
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
      <Column radius={BURETTE.radius * 0.8} from={tubeBottom} to={level} />
      <mesh position={[0, (tubeBottom + tubeTop) / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[BURETTE.radius, BURETTE.radius, BURETTE.length, 24, 1, true]} />
        <Glass kind="tool" thickness={0.2} />
      </mesh>
      <Ticks radius={BURETTE.radius} from={tubeBottom + 4} to={tubeTop - 6} every={1} />
    </group>
  );
}

/** Graduated pipette for the citrate, with a rubber bulb on top; `empty` once it has been delivered. Origin: the tip. */
export function Pipette({ empty = false }: { empty?: boolean }) {
  const tipLen = 4;
  const top = tipLen + PIPETTE.length;
  return (
    <group>
      <mesh position={[0, tipLen / 2, 0]}>
        <cylinderGeometry args={[PIPETTE.radius, 0.07, tipLen, 16]} />
        <Glass kind="cheap" thickness={0.2} />
      </mesh>
      {empty ? null : <Column radius={PIPETTE.radius * 0.72} from={tipLen} to={tipLen + 10} />}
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

export interface RackVial {
  id: string;
  /** Colour of the diluted sample. */
  hex: string;
  /** Time label, "m:ss". */
  label: string;
}

interface VialRackProps {
  /** Places in the rack. */
  slots: number;
  /** Filled vials, in time order, front to back. */
  vials: RackVial[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Drawn above the selected vial (its menu). */
  menu?: ReactNode;
}

/**
 * Rack of sample vials, one place per aliquot. A drawn aliquot is a vial of
 * the diluted solution's colour (1 cm) with its time on a tag; clicking it
 * opens its menu.
 */
export function VialRack({ slots, vials, selected, onSelect, menu }: VialRackProps) {
  const n = Math.max(1, slots);
  const pitch = (RACK.width - 2) / n;
  const vialR = Math.min(0.95, pitch * 0.38);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    if (!hover) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hover]);
  return (
    <group position={[RACK.x, 0, RACK.z]} rotation={[0, RACK.rotationY, 0]}>
      <RoundedBox args={[RACK.width, RACK.height, RACK.depth]} radius={0.3} smoothness={3} position={[0, RACK.height / 2, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#e7eaee" roughness={0.6} />
      </RoundedBox>
      {Array.from({ length: n }, (_, i) => {
        // Turned a quarter turn: local −x is the front, so place 0 is the front one.
        const x = -RACK.width / 2 + 1 + pitch * (i + 0.5);
        const vial = vials[i];
        const active = vial !== undefined && (vial.id === selected || vial.id === hover);
        return (
          <group
            key={i}
            position={[x, RACK.height - 1.6, 0]}
            onClick={
              vial
                ? (e) => {
                    e.stopPropagation();
                    onSelect(vial.id === selected ? null : vial.id);
                  }
                : undefined
            }
            onPointerOver={vial ? (e) => (e.stopPropagation(), setHover(vial.id)) : undefined}
            onPointerOut={vial ? () => setHover((h) => (h === vial.id ? null : h)) : undefined}
          >
            {vial ? (
              <mesh position={[0, 1.75, 0]} renderOrder={2}>
                <cylinderGeometry args={[vialR * 0.86, vialR * 0.86, 3.3, 20]} />
                <meshPhysicalMaterial color={vial.hex} roughness={0.15} transmission={0.35} thickness={vialR} />
              </mesh>
            ) : null}
            <mesh position={[0, 2.6, 0]} renderOrder={3}>
              <cylinderGeometry args={[vialR, vialR, 5.2, 20, 1, true]} />
              <Glass kind="cheap" thickness={0.15} />
            </mesh>
            <mesh position={[0, 5.5, 0]} castShadow>
              <cylinderGeometry args={[vialR * 1.05, vialR * 1.05, 0.9, 20]} />
              <meshPhysicalMaterial color={active ? '#5b8def' : '#2f3a4a'} roughness={0.6} />
            </mesh>
            {vial ? (
              // The rack runs front to back, so the vials stand almost behind one another on screen:
              // each tag is lifted a little more than the one in front, giving a readable column.
              <Html
                position={[0, 5.9, 0]}
                zIndexRange={[25, 15]}
                style={{ left: 0, top: 0, transform: `translate(calc(-100% - 10px), calc(-50% - ${i * 15}px))` }}
              >
                <button
                  type="button"
                  dir="ltr"
                  onClick={() => onSelect(vial.id === selected ? null : vial.id)}
                  onPointerEnter={() => setHover(vial.id)}
                  onPointerLeave={() => setHover((h) => (h === vial.id ? null : h))}
                  aria-pressed={vial.id === selected}
                  aria-label={`عيّنة عند ${vial.label}`}
                  className={
                    'nf-num flex items-center gap-1 whitespace-nowrap rounded px-1 text-[11px] leading-4 shadow ' +
                    (active ? 'bg-accent text-bg' : 'bg-bg/85 text-ink hover:bg-bg')
                  }
                >
                  <span className="h-2 w-2 rounded-sm border border-white/30" style={{ backgroundColor: vial.hex }} aria-hidden="true" />
                  {vial.label}
                </button>
              </Html>
            ) : null}
            {vial && vial.id === selected && menu ? (
              <Html position={[0, 4, 0]} zIndexRange={[40, 35]} style={{ left: 0, top: 0, transform: 'translate(16px, -50%)' }}>
                {menu}
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}
