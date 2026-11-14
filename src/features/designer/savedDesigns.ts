import { sanitizeDesign, type Design } from '../../store/design';

/** A design the student saved in this browser. */
export interface SavedDesign {
  id: string;
  name: string;
  /** Milliseconds since the epoch. */
  savedAt: number;
  design: Design;
}

const KEY = 'nanoforge.designer.saved.v1';

/**
 * Saved designs from localStorage. Storage can be missing, blocked or hold
 * anything, so every access is guarded and every entry is re-validated.
 */
export function loadSavedDesigns(): SavedDesign[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const out: SavedDesign[] = [];
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const design = sanitizeDesign(r.design);
      if (!design || typeof r.id !== 'string' || typeof r.name !== 'string') continue;
      out.push({ id: r.id, name: r.name, savedAt: typeof r.savedAt === 'number' ? r.savedAt : 0, design });
    }
    return out;
  } catch {
    return [];
  }
}

/** Writes the list; returns false when the browser refuses (private mode, quota, blocked). */
export function storeSavedDesigns(list: SavedDesign[]): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function newSavedDesign(name: string, design: Design): SavedDesign {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return { id, name, savedAt: Date.now(), design };
}
