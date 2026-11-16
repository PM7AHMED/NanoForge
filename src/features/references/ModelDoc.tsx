import { Fragment, useMemo } from 'react';
import { BidiText, Formula, Ltr } from '../../components/ui';
import modelMd from '../../../docs/model.md?raw';
import { parseMarkdown, type Block, type Inline } from './markdown';

function InlineView({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === 'text') return <BidiText key={i}>{p.text}</BidiText>;
        if (p.kind === 'math') return <Formula key={i} tex={p.tex} />;
        if (p.kind === 'code')
          return (
            <Ltr key={i} mono className="rounded bg-glass-strong px-1 text-[0.85em]">
              {p.text}
            </Ltr>
          );
        return (
          <strong key={i} className="font-semibold text-ink">
            <InlineView parts={p.children} />
          </strong>
        );
      })}
    </>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading': {
      const cls = block.level === 1 ? 'text-xl font-semibold' : block.level === 2 ? 'mt-4 text-xl font-semibold' : 'mt-2 text-base font-semibold';
      const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h3' : 'h4';
      return (
        <Tag id={block.id} className={cls}>
          <BidiText>{block.text}</BidiText>
        </Tag>
      );
    }
    case 'para':
      return (
        <p className="max-w-[65ch] text-ink-muted">
          <InlineView parts={block.inline} />
        </p>
      );
    case 'quote':
      return (
        <blockquote className="max-w-[65ch] border-s-2 border-warn/60 ps-4 text-ink-muted">
          <InlineView parts={block.inline} />
        </blockquote>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag className={`max-w-[65ch] space-y-1 ps-5 text-ink-muted ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((it, i) => (
            <li key={i} className={it.nested ? 'ms-5 list-[circle]' : undefined}>
              <InlineView parts={it.inline} />
            </li>
          ))}
        </Tag>
      );
    }
    case 'table':
      return (
        <div className="nf-hscroll max-w-full">
          <table className="nf-table text-sm">
            <thead>
              <tr>
                {block.header.map((c, i) => (
                  <th key={i} scope="col">
                    <InlineView parts={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>
                      <InlineView parts={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'math':
      return <Formula block tex={block.tex} className="nf-hscroll" />;
    case 'rule':
      return <hr className="border-line" />;
  }
}

/** docs/model.md rendered in the page (the file is the single source of the model's description). */
export function ModelDoc() {
  const blocks = useMemo(() => parseMarkdown(modelMd), []);
  return (
    <div className="nf-wrap-ltr flex min-w-0 flex-col gap-3 leading-[1.7]">
      {blocks.map((b, i) => (
        <Fragment key={i}>
          <BlockView block={b} />
        </Fragment>
      ))}
    </div>
  );
}
