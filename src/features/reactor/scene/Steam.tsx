import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, type Points } from 'three';

const COUNT = 60;
const RISE = 9; // cm above the mouth
const LIFE = 3.2; // s

function puffTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

/**
 * Light steam rising from the flask mouth while the solution boils: soft
 * additive puffs that drift up, spread and fade. Origin: centre of the mouth.
 */
export function Steam({ mouthRadius }: { mouthRadius: number }) {
  const points = useRef<Points>(null);
  const texture = useMemo(puffTexture, []);
  const seeds = useMemo(
    () => Array.from({ length: COUNT }, (_, i) => ({ age: (i / COUNT) * LIFE, a: Math.random() * Math.PI * 2, r: Math.random() })),
    [],
  );
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );

  useFrame((_, dt) => {
    const pos = geometry.getAttribute('position') as BufferAttribute;
    const col = geometry.getAttribute('color') as BufferAttribute;
    const step = Math.min(dt, 0.1);
    seeds.forEach((s, i) => {
      s.age += step;
      if (s.age > LIFE) {
        s.age -= LIFE;
        s.a = Math.random() * Math.PI * 2;
        s.r = Math.random();
      }
      const u = s.age / LIFE;
      const spread = mouthRadius * (0.5 + 1.8 * u) * s.r;
      pos.setXYZ(i, Math.cos(s.a) * spread + Math.sin(u * 6 + i) * 0.3, u * RISE, Math.sin(s.a) * spread);
      // Fade in quickly, out slowly.
      const b = Math.min(1, u * 5) * (1 - u) * (1 - u) * 0.22;
      col.setXYZ(i, b, b, b);
    });
    pos.needsUpdate = true;
    col.needsUpdate = true;
  });

  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={texture}
        size={4.5}
        sizeAttenuation
        vertexColors
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}
