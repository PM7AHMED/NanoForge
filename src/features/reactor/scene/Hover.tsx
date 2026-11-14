import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';
import { BidiText } from '../../../components/ui';
import type { ToolInfo } from '../tools';

interface HoverToolProps {
  info: ToolInfo;
  /** The card's near edge, in the group's local space: beside the object, away from the flask. */
  anchor: [number, number, number];
  /** Which way the card extends from the anchor on screen. */
  side: 'left' | 'right';
  children: ReactNode;
}

/** Shows a small card with the tool's Arabic name and purpose beside it while the pointer is over it. */
export function HoverTool({ info, anchor, side, children }: HoverToolProps) {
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
        <Html
          position={anchor}
          zIndexRange={[30, 20]}
          style={{
            pointerEvents: 'none',
            // The page is RTL: without an explicit left edge the box would hang leftwards from the anchor.
            left: 0,
            top: 0,
            // Anchored by its near edge so the card grows away from the object it describes.
            transform: side === 'right' ? 'translate(14px, -50%)' : 'translate(calc(-100% - 14px), -50%)',
          }}
        >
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
