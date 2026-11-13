import { describe, expect, it } from 'vitest';
import { hasLtrRun, isolateLatin, segmentBidi, type BidiSegment } from '../bidi';

/** Compact form for assertions: text as-is, LTR runs as [..], groups as {..}. */
function show(segments: BidiSegment[]): string {
  return segments
    .map((s) =>
      s.kind === 'text' ? s.text : s.kind === 'ltr' ? `[${s.text}]` : `{${show(s.segments)}}`,
    )
    .join('');
}

describe('segmentBidi', () => {
  it('keeps a parenthetical with a Latin term together', () => {
    expect(show(segmentBidi('الاختزال ببوروهيدريد الصوديوم (نمط Creighton)'))).toBe(
      'الاختزال ببوروهيدريد الصوديوم {(نمط [Creighton])}',
    );
  });

  it('keeps the colon after a parenthetical with it', () => {
    expect(show(segmentBidi('طريقة توركيفيتش (Turkevich): الاختزال بالسترات'))).toBe(
      'طريقة توركيفيتش {([Turkevich]):} الاختزال بالسترات',
    );
  });

  it('isolates chemical formulas, units and hyphenated names', () => {
    expect(show(segmentBidi('يُوزن Na₃C₆H₅O₇·2H₂O بتركيز 38.8 mM'))).toBe(
      'يُوزن [Na₃C₆H₅O₇·2H₂O] بتركيز [38.8 mM]',
    );
    expect(show(segmentBidi('تسمّيها طريقة Lee–Meisel.'))).toBe('تسمّيها طريقة [Lee–Meisel].');
    expect(show(segmentBidi('محلول Ca(OH)₂ مشبع'))).toBe('محلول [Ca(OH)₂] مشبع');
  });

  it('joins runs separated by a free-standing slash or operator', () => {
    expect(show(segmentBidi('افحص (UV-Vis / TEM)'))).toBe('افحص {([UV-Vis / TEM])}');
    expect(show(segmentBidi('أي 10 g/L ÷ 258.07 g/mol، أمّا'))).toBe(
      'أي [10 g/L ÷ 258.07 g/mol]، أمّا',
    );
  });

  it('ignores a slash between Arabic words', () => {
    expect(show(segmentBidi('1% (كتلة/حجم)'))).toBe('[1%] (كتلة/حجم)');
  });

  it('leaves Arabic punctuation and pure Arabic text alone', () => {
    expect(show(segmentBidi('أحمر خمري، ثم بني.'))).toBe('أحمر خمري، ثم بني.');
    expect(hasLtrRun('أحمر خمري')).toBe(false);
    expect(hasLtrRun('أصفر (Yellow)')).toBe(true);
  });

  it('does not group long parentheticals', () => {
    const long = `(${'كلمة '.repeat(10)}Latin)`;
    expect(segmentBidi(long).some((s) => s.kind === 'group')).toBe(false);
  });
});

describe('isolateLatin', () => {
  it('wraps runs in LRI … PDI marks', () => {
    expect(isolateLatin('طريقة (Turkevich)')).toBe('طريقة (⁦Turkevich⁩)');
  });
});
