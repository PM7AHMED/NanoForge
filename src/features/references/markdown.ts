/**
 * A small Markdown reader for docs/model.md, enough for what that file uses:
 * headings, paragraphs, lists (one nesting level), pipe tables, block
 * quotes, rules, display math ($$…$$) and inline `code`, **bold** and $math$.
 * Pure: returns blocks, the page renders them.
 */

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'math'; tex: string }
  | { kind: 'code'; text: string }
  | { kind: 'bold'; children: Inline[] };

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string; id: string }
  | { kind: 'para'; inline: Inline[] }
  | { kind: 'quote'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; items: { inline: Inline[]; nested: boolean }[] }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { kind: 'math'; tex: string }
  | { kind: 'rule' };

const INLINE = /(\*\*(?:[^*]|\*(?!\*))+\*\*|\$[^$\n]+\$|`[^`\n]+`)/;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const part of text.split(INLINE)) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      out.push({ kind: 'bold', children: parseInline(part.slice(2, -2)) });
    } else if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      out.push({ kind: 'math', tex: part.slice(1, -1) });
    } else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      out.push({ kind: 'code', text: part.slice(1, -1) });
    } else {
      out.push({ kind: 'text', text: part });
    }
  }
  return out;
}

/** Splits a table row on pipes that are not inside $math$. */
function cells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const out: string[] = [];
  let cur = '';
  let inMath = false;
  for (const ch of inner) {
    if (ch === '$') inMath = !inMath;
    if (ch === '|' && !inMath) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const LIST_ITEM = /^(\s*)(-|\d+\.)\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  let headingCount = 0;

  while (i < lines.length) {
    const line = lines[i] as string;
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ kind: 'rule' });
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (h) {
      headingCount++;
      blocks.push({ kind: 'heading', level: (h[1] as string).length as 1 | 2 | 3, text: h[2] as string, id: `model-${headingCount}` });
      i++;
      continue;
    }
    if (trimmed.startsWith('$$')) {
      let tex = trimmed.slice(2);
      while (!tex.trimEnd().endsWith('$$') && i + 1 < lines.length) {
        i++;
        tex += '\n' + (lines[i] as string);
      }
      blocks.push({ kind: 'math', tex: tex.trimEnd().replace(/\$\$$/, '').trim() });
      i++;
      continue;
    }
    if (trimmed.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] as string).trim().startsWith('|')) {
        rows.push(cells(lines[i] as string));
        i++;
      }
      const body = rows.filter((r, k) => !(k === 1 && r.every((c) => /^:?-+:?$/.test(c))));
      const [header = [], ...rest] = body;
      blocks.push({ kind: 'table', header: header.map(parseInline), rows: rest.map((r) => r.map(parseInline)) });
      continue;
    }
    if (trimmed.startsWith('>')) {
      const parts: string[] = [];
      while (i < lines.length && (lines[i] as string).trim().startsWith('>')) {
        parts.push((lines[i] as string).trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ kind: 'quote', inline: parseInline(parts.join(' ')) });
      continue;
    }
    const li = LIST_ITEM.exec(line);
    if (li) {
      const ordered = /\d/.test(li[2] as string);
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length) {
        const l = lines[i] as string;
        const m = LIST_ITEM.exec(l);
        if (m) {
          items.push({ text: m[3] as string, nested: (m[1] as string).length >= 2 });
        } else if (l.trim() && /^\s{2,}/.test(l) && items.length) {
          (items[items.length - 1] as { text: string }).text += ' ' + l.trim();
        } else break;
        i++;
      }
      blocks.push({ kind: 'list', ordered, items: items.map((it) => ({ inline: parseInline(it.text), nested: it.nested })) });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length) {
      const l = (lines[i] as string).trim();
      if (!l || /^(#|\||>|\$\$|-{3,}$)/.test(l) || LIST_ITEM.test(lines[i] as string)) break;
      para.push(l);
      i++;
    }
    blocks.push({ kind: 'para', inline: parseInline(para.join(' ')) });
  }
  return blocks;
}
