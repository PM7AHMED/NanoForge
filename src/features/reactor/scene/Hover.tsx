import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';
import { BidiText } from '../../../components/ui';
import type { ToolInfo } from '../tools';

interface HoverToolProps {
  info: ToolInfo;
  /** Where the card sits, in the group's local space. */
  anchor: [number, number, number];
  children: ReactNode;
}

/** Shows a small card with the tool's Arabic name and purpose while the pointer is over it. */
export function HoverTool({ info, anchor, children }: HoverToolProps) {
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'help';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
  };
  return (
    <group onPointerOver={over} onPointerOut={() => setHovered(false)}>
      {children}
      {hovered ? (
        <Html position={anchor} center zIndexRange={[30, 20]} style={{ pointerEvents: 'none' }}>
          <div
            dir="rtl"
            className="w-60 rounded-control border border-line bg-bg-raised/95 px-3 py-2 text-start shadow-panel backdrop-blur-glass"
          >
            <p className="text-sm font-semibold text-ink">
              <BidiText>{info.name}</BidiText>
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
              <BidiText>{info.purpose}</BidiText>
            </p>
          </div>
        </Html>
      ) : null}
    </group>
  );
}
