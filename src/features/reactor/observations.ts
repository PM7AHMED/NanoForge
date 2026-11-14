import type { SimEvent } from '../../engine/synthesis';
import { formatNumber, toDisplay } from '../../lib/units';
import type { ObservationEntry } from '../../store/runStore';
import { fmtClock, type LiveFrame } from './runModel';

/** CIELAB lightness, chroma and hue angle (degrees). */
export interface LabLch {
  L: number;
  C: number;
  h: number;
}

/**
 * Arabic name of a colour from a simple hue/lightness table on CIELAB L*, C*
 * and h_ab. The bands are display choices tuned to the colours of the three
 * syntheses (clear, yellow to dark orange-brown, pink to wine red, purple,
 * grey, blue after salt).
 */
export function colourNameAr({ L, C, h }: LabLch): string {
  if (L < 6) return 'أسود تقريباً';
  if (C < 6) {
    if (L >= 93) return 'شفاف عديم اللون';
    if (L >= 65) return 'رمادي فاتح';
    if (L >= 35) return 'رمادي';
    return 'رمادي داكن';
  }
  if (C < 12 && L >= 88) return 'شبه عديم اللون';
  const hue = ((h % 360) + 360) % 360;
  // Yellow: pale to dark; low chroma at mid lightness reads as brown.
  if (hue >= 65 && hue < 105) {
    if (C < 30 && L >= 75) return 'أصفر باهت';
    if (C < 45 && L < 75) return L >= 55 ? 'بني فاتح' : 'بني';
    if (L >= 80) return 'أصفر فاتح';
    if (L >= 63) return 'أصفر';
    if (L >= 42) return 'أصفر غامق';
    return 'بني';
  }
  // Orange to brown.
  if (hue >= 42 && hue < 65) {
    if (L >= 65) return 'برتقالي فاتح';
    if (L >= 45) return 'برتقالي';
    if (L >= 22) return 'بني محمرّ';
    return 'بني داكن';
  }
  // Red and pink.
  if (hue >= 345 || hue < 42) {
    if (L >= 75) return 'وردي فاتح';
    if (L >= 55) return 'وردي';
    if (L >= 35) return 'أحمر';
    if (L >= 18) return 'أحمر غامق';
    return 'أحمر خمري داكن';
  }
  // Purple and violet.
  if (hue >= 290) {
    if (L >= 75) return 'بنفسجي فاتح';
    if (C < 15) return 'رمادي مائل إلى البنفسجي';
    if (L >= 30) return 'بنفسجي';
    return 'بنفسجي داكن';
  }
  // Blue.
  if (hue >= 200) {
    if (L >= 70) return 'أزرق فاتح';
    if (L >= 30) return 'أزرق';
    return 'أزرق داكن';
  }
  return L >= 50 ? 'أخضر مصفرّ' : 'أخضر داكن';
}

/**
 * A colour change is noticeable when, against the last logged colour, the
 * lightness moves by LOG_DELTA.L, the chroma by LOG_DELTA.C, or (for clearly
 * coloured samples) the hue by LOG_DELTA.h degrees. It is logged when the
 * colour's name changes too, or without a new name once the lightness has
 * moved by LOG_DELTA.sameNameL. Display choices.
 */
export const LOG_DELTA = { L: 8, C: 15, h: 20, minChromaForHue: 12, sameNameL: 15 } as const;

function hueDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function noticeableChange(from: LabLch, to: LabLch): boolean {
  if (Math.abs(to.L - from.L) >= LOG_DELTA.L) return true;
  if (Math.abs(to.C - from.C) >= LOG_DELTA.C) return true;
  return (
    Math.min(from.C, to.C) >= LOG_DELTA.minChromaForHue && hueDiff(from.h, to.h) >= LOG_DELTA.h
  );
}

export interface LogContext {
  /** Short name of the reductant ("NaBH₄", "السترات"). */
  reductantAr: string;
  events: readonly SimEvent[];
}

/**
 * The observation log of a run, read from its precomputed samples: the
 * starting colour, every noticeable colour change, salt additions and the
 * first sign of a precipitate. Entries are in time order; the panel shows
 * those up to the current time.
 */
export function observationLog(frames: readonly LiveFrame[], ctx: LogContext): ObservationEntry[] {
  const out: ObservationEntry[] = [];
  const first = frames[0];
  if (!first) return out;
  out.push({ t: first.t, text: `بدأت إضافة ${ctx.reductantAr}، والمحلول ${colourNameAr(first.lab)}` });
  let last = first.lab;
  let lastName = colourNameAr(last);
  let precipitated = first.state.status === 'precipitated';
  for (const f of frames.slice(1)) {
    const name = colourNameAr(f.lab);
    const renamed = name !== lastName;
    if (noticeableChange(last, f.lab) && (renamed || Math.abs(f.lab.L - last.L) >= LOG_DELTA.sameNameL)) {
      const text = renamed
        ? `تغيّر اللون إلى ${name}`
        : f.lab.L < last.L
          ? `صار اللون أغمق (${name})`
          : `صار اللون أفتح (${name})`;
      out.push({ t: f.t, text });
      last = f.lab;
      lastName = name;
    }
    if (!precipitated && f.state.status === 'precipitated') {
      precipitated = true;
      out.push({ t: f.t, text: 'ظهر راسب في قاع الدورق' });
    }
  }
  let total = 0;
  for (const e of ctx.events) {
    total += e.concentration;
    out.push({ t: e.t, text: `أُضيف NaCl حتى ${formatNumber(toDisplay(total, 'mM'), 1)} mM` });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** One log line as plain text: "t = 0:45 — تغيّر اللون إلى أصفر غامق". */
export function logLine(e: ObservationEntry): string {
  return `t = ${fmtClock(e.t)} — ${e.text}`;
}
