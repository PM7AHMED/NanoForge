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
