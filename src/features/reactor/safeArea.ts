import type { SafeArea } from './scene/layout';

/** Space kept between the subject and a panel, CSS px. */
const GAP = 12;
/** A panel shorter than this share of the stage (folded to its title bar) only blocks the top strip. */
const FOLDED_SHARE = 0.25;

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The part of the stage the scene's subject can use, from the rectangles of
 * the floating panels and the timeline (all relative to the stage).
 *
 * Laptop: an open panel blocks its side (left or right of the stage centre);
 * a folded one only blocks its corner (an obstacle, not a side). Phone: panels are
 * bottom sheets, so an open one lowers the bottom edge, like the timeline.
 */
export function safeAreaFrom(stage: { width: number; height: number }, panels: Rect[], timeline: Rect | null, wide: boolean): SafeArea {
  let left = 0;
  let right = stage.width;
  let top = 0;
  let bottom = timeline ? timeline.top - GAP : stage.height;
  const obstacles: Rect[] = [];
  for (const p of panels) {
    if (p.right - p.left <= 0 || p.bottom - p.top <= 0) continue;
    if (!wide) {
      bottom = Math.min(bottom, p.top - GAP);
      continue;
    }
    const box = { left: p.left - GAP, top: p.top - GAP, right: p.right + GAP, bottom: p.bottom + GAP };
    if (p.bottom - p.top < stage.height * FOLDED_SHARE) {
      // Folded to its title bar: only its corner is off limits.
      obstacles.push(box);
      continue;
    }
    if ((p.left + p.right) / 2 < stage.width / 2) left = Math.max(left, p.right + GAP);
    else right = Math.min(right, p.left - GAP);
    obstacles.push(box);
  }
  // Never collapse to nothing.
  if (right - left < stage.width * 0.2) {
    left = 0;
    right = stage.width;
  }
  if (bottom - top < stage.height * 0.2) {
    top = 0;
    bottom = stage.height;
  }
  return { left, top, right, bottom, obstacles };
}

/** Measures the safe area of the reactor stage from its panels and timeline in the DOM. */
export function measureSafeArea(stage: HTMLElement, wide: boolean): SafeArea {
  const s = stage.getBoundingClientRect();
  const rel = (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { left: r.left - s.left, top: r.top - s.top, right: r.right - s.left, bottom: r.bottom - s.top };
  };
  const visible = (el: Element) => (el as HTMLElement).offsetParent !== null;
  const panels = [...stage.querySelectorAll('[data-reactor-panel]')].filter(visible).map(rel);
  const tl = stage.querySelector('[data-reactor-timeline]');
  return safeAreaFrom({ width: s.width, height: s.height }, panels, tl && visible(tl) ? rel(tl) : null, wide);
}
