import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cx } from '../../lib/cx';
import { bidi } from './bidiNode';

interface TooltipProps {
  /** Text shown in the bubble. */
  content: ReactNode;
  children: ReactNode;
  placement?: 'top' | 'bottom';
  /**
   * Makes the wrapper itself reachable by keyboard and touch. Leave on for
   * plain text or badges; turn off when the child is already a button or link.
   */
  focusable?: boolean;
  className?: string;
}

/** Gap kept between the bubble and the edge of the screen, px. */
const EDGE_MARGIN = 8;

/** Small explanatory bubble on hover, focus or tap. */
export function Tooltip({
  content,
  children,
  placement = 'top',
  focusable = true,
  className,
}: TooltipProps) {
  const id = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // Horizontal correction that keeps the bubble inside the viewport, px.
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    if (!open || !wrapperRef.current || !bubbleRef.current) return;
    const anchor = wrapperRef.current.getBoundingClientRect();
    const width = bubbleRef.current.offsetWidth;
    const viewport = document.documentElement.clientWidth;
    const centred = anchor.left + anchor.width / 2 - width / 2;
    const clamped = Math.min(
      Math.max(centred, EDGE_MARGIN),
      Math.max(EDGE_MARGIN, viewport - width - EDGE_MARGIN),
    );
    setShift(clamped - centred);
  }, [open, content]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setOpen(false);
  };

  return (
    <span
      ref={wrapperRef}
      className={cx('relative inline-flex', focusable && 'cursor-help rounded', className)}
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={open ? id : undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={onKeyDown}
    >
      {children}
      <span
        ref={bubbleRef}
        id={id}
        role="tooltip"
        hidden={!open}
        style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
        className={cx(
          'pointer-events-none absolute left-1/2 z-50 w-max max-w-[min(16rem,calc(100vw-1rem))]',
          'whitespace-normal rounded-control border border-line bg-bg-raised px-3 py-2 text-start',
          'text-xs font-normal leading-relaxed text-ink shadow-panel',
          placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
        )}
      >
        {bidi(content)}
      </span>
    </span>
  );
}
