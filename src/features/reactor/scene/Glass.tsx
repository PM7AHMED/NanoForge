import { useTier } from './quality';

/**
 * Where the glass is used:
 * - hero: the flask, with dispersion (chromatic aberration) in the high tier;
 * - tool: burette and pipette tubes, a little dispersion;
 * - cheap: vials and small parts, plain transmission.
 *
 * All glass uses three.js physical transmission. drei's MeshTransmissionMaterial
 * (drei 9) renders this glass almost black with three r187 and, in its
 * shared-sampler mode, hides the liquid behind the glass, so it is not used.
 * The native pass also sees the liquid: three draws the back faces of
 * double-sided transmissive objects (the liquid) into the buffer the glass
 * refracts.
 */
export type GlassKind = 'hero' | 'tool' | 'cheap';

const DISPERSION: Record<GlassKind, number> = { hero: 0.35, tool: 0.12, cheap: 0 };

/** Borosilicate glass: ior 1.5, low roughness, real wall thickness. */
export function Glass({ kind, thickness = 0.4 }: { kind: GlassKind; thickness?: number }) {
  const high = useTier() === 'high';
  return (
    <meshPhysicalMaterial
      color="#ffffff"
      transmission={1}
      roughness={0.05}
      metalness={0}
      ior={1.5}
      thickness={thickness}
      dispersion={high ? DISPERSION[kind] : 0}
      clearcoat={1}
      clearcoatRoughness={0.03}
      specularIntensity={1}
      envMapIntensity={1.3}
    />
  );
}
