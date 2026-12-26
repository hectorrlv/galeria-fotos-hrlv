import type { SharedPhoto, PhotoVariantUrls } from './gallery.js';

type Variant = keyof PhotoVariantUrls;
const limits: Record<Variant, number> = {
  thumbnail: 640,
  grid: 1600,
  viewer: 2560,
};

/** The processor preserves aspect ratio and never upscales an original.
 * Expose accurate width descriptors so the browser can choose by layout and DPR.
 * Grid/cards can never select a viewer variant. */
export const photoSources = (
  photo: SharedPhoto | undefined,
  use: 'card' | 'hero' = 'card',
): { src: string; srcset?: string } => {
  const urls = photo?.urls;
  if (!photo || !urls) return { src: '' };
  const variants: Variant[] =
    use === 'hero' ? ['thumbnail', 'grid', 'viewer'] : ['thumbnail', 'grid'];
  const src =
    urls.grid || urls.thumbnail || (use === 'hero' ? urls.viewer : '');
  if (
    !src ||
    !Number.isFinite(photo.width) ||
    !Number.isFinite(photo.height) ||
    photo.width <= 0 ||
    photo.height <= 0
  )
    return { src };
  const candidates = new Map<number, string>();
  for (const variant of variants) {
    const url = urls[variant];
    if (!url) continue;
    const width = Math.max(
      1,
      Math.round(
        photo.width *
          Math.min(1, limits[variant] / Math.max(photo.width, photo.height)),
      ),
    );
    // For small originals the variants may have identical dimensions.
    // Keep the smallest encoding for that width.
    if (!candidates.has(width)) candidates.set(width, url);
  }
  return {
    src,
    srcset:
      [...candidates].map(([width, url]) => `${url} ${width}w`).join(', ') ||
      undefined,
  };
};
