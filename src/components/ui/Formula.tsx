import katex from 'katex';
import { useMemo } from 'react';
import { cx } from '../../lib/cx';

interface FormulaProps {
  /** LaTeX source. */
  tex: string;
  /** Render as a centred display equation instead of inline. */
  block?: boolean;
  className?: string;
}

/** A KaTeX equation, always left to right and bidi-isolated. */
export function Formula({ tex, block = false, className }: FormulaProps) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: block, throwOnError: false }),
    [tex, block],
  );
  const Tag = block ? 'div' : 'span';
  return (
    <Tag
      dir="ltr"
      className={cx(block ? 'my-3 overflow-x-auto text-center' : 'ltr-isolate', className)}
      style={{ unicodeBidi: 'isolate' }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
