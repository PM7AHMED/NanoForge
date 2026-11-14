export type RenderMode = '3d' | '2d';

export interface RenderSupport {
  mode: RenderMode;
  /** Why the 2D view is used (Arabic), when it is. */
  reasonAr?: string;
}

const SOFTWARE_RENDERERS = /swiftshader|llvmpipe|software|basic render driver|microsoft basic/i;

/**
 * Decides between the 3D scene and the 2D drawing: no WebGL2, a software
 * renderer, or a device with at most 2 CPU threads or 2 GB of memory gets the
 * 2D view. `?view=2d` forces it (for checking the fallback).
 */
export function detectRenderSupport(search = typeof window === 'undefined' ? '' : window.location.search): RenderSupport {
  if (new URLSearchParams(search).get('view') === '2d') {
    return { mode: '2d', reasonAr: 'اخترت العرض ثنائي الأبعاد.' };
  }
  if (typeof document === 'undefined') return { mode: '2d', reasonAr: 'لا يدعم المتصفح WebGL2.' };
  const gl = ((): WebGL2RenderingContext | null => {
    try {
      return document.createElement('canvas').getContext('webgl2');
    } catch {
      return null;
    }
  })();
  if (!gl) return { mode: '2d', reasonAr: 'لا يدعم هذا المتصفح أو الجهاز WebGL2، فيُعرض المفاعل رسماً ثنائي الأبعاد.' };

  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (SOFTWARE_RENDERERS.test(renderer)) {
    return { mode: '2d', reasonAr: 'يعمل الرسم ثلاثي الأبعاد هنا بالمعالج دون بطاقة رسوميات، فيُعرض المفاعل رسماً ثنائي الأبعاد.' };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2) {
    return { mode: '2d', reasonAr: 'الجهاز محدود الموارد، فيُعرض المفاعل رسماً ثنائي الأبعاد.' };
  }
  return { mode: '3d' };
}
