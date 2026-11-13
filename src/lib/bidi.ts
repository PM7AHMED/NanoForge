/**
 * Splits Arabic text into runs so that Latin terms, chemical formulas, units
 * and numbers can be rendered left to right and isolated from the
 * surrounding right-to-left text.
 *
 * Pure string logic, no React: the BidiText component renders the segments.
 */

export type BidiSegment =
  | { kind: 'text'; text: string }
  | { kind: 'ltr'; text: string }
  /** A short parenthetical that contains a Latin run, kept on one line. */
  | { kind: 'group'; segments: BidiSegment[] };

/** Characters that may appear inside a left-to-right token. */
const CH =
  "A-Za-z0-9\\u00C0-\\u024F\\u0370-\\u03FF\\u00B5\\u2070-\\u209F\\u00B0\\u00B2\\u00B3%·.,\\-–+/×=<>≈±~'^_";

/** One token: starts with a token character, may contain inner (…) as in Ca(OH)₂. */
const TOKEN = `[${CH}]+(?:\\([${CH}]+\\)[${CH}]*)*`;

/**
 * Tokens joined by spaces, optionally with a free-standing separator or
 * operator between them, so "10 g/L ÷ 258.07 g/mol" stays one run and keeps
 * its left-to-right order.
 */
const RUN = new RegExp(
  `${TOKEN}(?:[ \\u00A0]+(?:[/–—&÷×=≈+−<>→][ \\u00A0]+)?${TOKEN})*`,
  'g',
);

/** A run is only left to right if it holds a Latin or Greek letter or a digit. */
const HAS_LTR_CONTENT = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF\u00B5]/;

/** Sentence punctuation that belongs to the Arabic text, not to the run. */
const TRAILING_PUNCT = /[.,:;'\-–]+$/;

/**
 * A short parenthetical, with the punctuation that follows it. It must not
 * touch a preceding token, so the brackets of a formula like Ca(OH)₂ stay put.
 */
const GROUP = new RegExp(`(?<![${CH}])\\([^()\\n]{1,40}\\)[:،؛.,]?`, 'g');

function splitRuns(text: string): BidiSegment[] {
  const out: BidiSegment[] = [];
  let last = 0;
  const pushText = (t: string) => {
    if (!t) return;
    const prev = out[out.length - 1];
    if (prev?.kind === 'text') prev.text += t;
    else out.push({ kind: 'text', text: t });
  };

  for (const match of text.matchAll(RUN)) {
    const start = match.index;
    let run = match[0];
    const trailing = run.match(TRAILING_PUNCT)?.[0] ?? '';
    run = run.slice(0, run.length - trailing.length);

    if (!HAS_LTR_CONTENT.test(run)) continue;

    pushText(text.slice(last, start));
    out.push({ kind: 'ltr', text: run });
    last = start + run.length;
  }
  pushText(text.slice(last));
  return out;
}

export function segmentBidi(text: string): BidiSegment[] {
  const out: BidiSegment[] = [];
  let last = 0;

  for (const match of text.matchAll(GROUP)) {
    const inner = splitRuns(match[0]);
    if (!inner.some((s) => s.kind === 'ltr')) continue;
    out.push(...splitRuns(text.slice(last, match.index)));
    out.push({ kind: 'group', segments: inner });
    last = match.index + match[0].length;
  }
  out.push(...splitRuns(text.slice(last)));
  return out;
}

/** True when the text has anything that needs isolating. */
export function hasLtrRun(text: string): boolean {
  return segmentBidi(text).some((s) => s.kind !== 'text');
}

const LRI = '\u2066';
const PDI = '\u2069';

/**
 * Plain-string version for places that cannot hold markup (<option>,
 * document.title, aria-label): wraps each run in Unicode isolate marks
 * (LEFT-TO-RIGHT ISOLATE … POP DIRECTIONAL ISOLATE).
 */
export function isolateLatin(text: string): string {
  const render = (segments: BidiSegment[]): string =>
    segments
      .map((s) =>
        s.kind === 'text' ? s.text : s.kind === 'ltr' ? `${LRI}${s.text}${PDI}` : render(s.segments),
      )
      .join('');
  return render(segmentBidi(text));
}
