export function resolveImageUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return '';
  }

  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith('/uploads/') || parsed.pathname.startsWith('/src/assets/')) {
        return parsed.pathname;
      }
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

export function isSameOriginMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return true;
  }
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).origin === window.location.origin;
    } catch {
      return false;
    }
  }
  return trimmed.startsWith('/');
}

const preloadedImageCache = new Map<string, HTMLImageElement>();

export function preloadImageAsset(rawUrl: string | null | undefined, useCors = true): Promise<boolean> {
  const url = resolveImageUrl(rawUrl);
  if (!url || typeof window === 'undefined') return Promise.resolve(false);

  const cacheKey = `${useCors ? 'cors' : 'nocors'}:${url}`;
  const cached = preloadedImageCache.get(cacheKey);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    const done = (ok: boolean) => {
      if (ok) {
        if (preloadedImageCache.size >= 16) {
          const oldestKey = preloadedImageCache.keys().next().value;
          if (oldestKey) preloadedImageCache.delete(oldestKey);
        }
        preloadedImageCache.set(cacheKey, img);
      }
      resolve(ok);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => done(true));
      } else {
        done(true);
      }
    };
    img.onerror = () => done(false);
    img.src = url;
  });
}

export async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  // Keep AVIF, GIF, or compact files (< 700KB) untouched
  if (file.type === 'image/avif' || file.type === 'image/gif' || file.size <= 700 * 1024) {
    return file;
  }

  try {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = imgUrl;
      });

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      const outExt = outType === 'image/webp' ? '.webp' : '.jpg';
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outType, 0.86)
      );
      if (!blob || blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, '');
      return new File([blob], `${baseName}${outExt}`, {
        type: outType,
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  } catch {
    return file;
  }
}
