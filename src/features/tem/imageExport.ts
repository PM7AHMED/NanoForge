import type { TemLevel } from '../../data/tem';
import { scaleBar } from '../../engine/analysis';
import { formatNumber } from '../../lib/units';
import { magnificationLabel } from './temModel';

export const SIM_CAPTION = 'صورة محاكاة — ليست صورة TEM حقيقية';

export const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The image canvas with the simulation caption added under it, as a PNG blob. */
export async function imagePngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const size = canvas.width;
  const band = Math.round(size * 0.06);
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size + band;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.drawImage(canvas, 0, 0);
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, size, size, band);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(band * 0.42)}px ${cssVar('--nf-font-sans') || 'sans-serif'}`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(SIM_CAPTION, size / 2, size + band / 2);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('canvas export failed');
  return blob;
}

/** Scale bar (bottom left) and magnification (top left), drawn into the image so they export with it. */
export function drawAnnotations(ctx: CanvasRenderingContext2D, size: number, level: TemLevel, hrtem: boolean) {
  const bar = scaleBar(level);
  const len = bar.fraction * size;
  const m = size * 0.04;
  const h = Math.max(4, size * 0.011);
  const font = Math.round(size * 0.027);
  const mono = cssVar('--nf-font-mono') || 'monospace';
  ctx.save();
  ctx.font = `500 ${font}px ${mono}`;
  ctx.textBaseline = 'alphabetic';

  // Scale bar on a dark plate.
  const label = `${formatNumber(bar.nm, 0)} nm`;
  const plateW = Math.max(len, ctx.measureText(label).width) + 2 * font * 0.6;
  const plateH = h + font * 1.9;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
  ctx.fillRect(m - font * 0.6, size - m - plateH + font * 0.45, plateW, plateH);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(m, size - m - h, len, h);
  ctx.textAlign = 'center';
  ctx.fillText(label, m + len / 2, size - m - h - font * 0.45);

  // Magnification and mode.
  const mag = `${magnificationLabel(level)}${hrtem ? '  HRTEM' : ''}`;
  ctx.textAlign = 'left';
  const w = ctx.measureText(mag).width;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
  ctx.fillRect(m - font * 0.6, m - font * 0.5, w + font * 1.2, font * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(mag, m, m + font * 0.75);
  ctx.restore();
}
