import { Fragment, useMemo } from 'react';
import { segmentBidi, type BidiSegment } from '../../lib/bidi';
import { Ltr } from './Ltr';

interface BidiTextProps {
  /** Arabic text that may contain Latin terms, formulas, units or numbers. */
  children: string;
  className?: string;
}

function render(segments: BidiSegment[]) {
  return segments.map((segment, i) => {
    if (segment.kind === 'text') return <Fragment key={i}>{segment.text}</Fragment>;
    if (segment.kind === 'ltr') return <Ltr key={i}>{segment.text}</Ltr>;
    return (
      <span key={i} className="whitespace-nowrap">
        {render(segment.segments)}
      </span>
    );
  });
}

/**
 * Renders an Arabic string with every Latin run isolated left to right, and
 * keeps short parentheticals such as "(نمط Creighton)" on one line.
 * Use it for every user-facing string that comes from the data files.
 *
 * Always renders ONE inline span, so inside a flex or grid container the
 * text stays a single item instead of each run becoming its own item.
 */
export function BidiText({ children, className }: BidiTextProps) {
  const content = useMemo(() => render(segmentBidi(children)), [children]);
  return <span className={className}>{content}</span>;
}
