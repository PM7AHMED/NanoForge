import { useEffect, useState } from 'react';
import { TEM } from '../../data/tem';
import type { TemSpecimen, TemView } from '../../engine/analysis';
import { mieWorker } from '../../workers/mieClient';

export interface TemImage {
  key: string;
  size: number;
  pixels: Uint8ClampedArray;
  /** The view and mode the pixels show (the ruler and scale bar follow these, not the requested view). */
  view: TemView;
  hrtem: boolean;
}

/** The specimen cut to the particles that reach into the view (renderTem skips the rest anyway). */
function inView(specimen: TemSpecimen, view: TemView): TemSpecimen {
  const x0 = view.cx - view.fov / 2;
  const y0 = view.cy - view.fov / 2;
  const particles = specimen.particles.filter(
    (p) => p.x + p.d / 2 >= x0 && p.x - p.d / 2 <= x0 + view.fov && p.y + p.d / 2 >= y0 && p.y - p.d / 2 <= y0 + view.fov,
  );
  return { ...specimen, particles };
}

/**
 * Renders the view in the worker; only the particles in the view are sent. The previous image stays on screen while
 * the next one is on its way.
 */
export function useTemImage(specimen: TemSpecimen | null, view: TemView | null, hrtem: boolean) {
  const size = TEM.imageSize.value;
  const key = specimen && view ? JSON.stringify([specimen.id, specimen.particles.length, view, hrtem]) : null;
  const [image, setImage] = useState<TemImage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key || !specimen || !view) return;
    let cancelled = false;
    mieWorker()
      .renderTem(inView(specimen, view), view, { size, hrtem })
      .then((pixels) => {
        if (cancelled) return;
        setImage({ key, size, pixels, view, hrtem });
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError(key);
      });
    return () => {
      cancelled = true;
    };
    // The key covers the specimen, the view and the mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { image, pending: key !== null && image?.key !== key, error: key !== null && error === key };
}
