import type { SharedPhoto } from './gallery.js';

/** Respect manually written descriptions; replace camera filenames with known context. */
export const photoAlt = (photo: SharedPhoto): string => {
  const supplied = photo.altText?.trim() ?? '';
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  const filename = normalize(photo.fileName ?? '');
  const automatic =
    !supplied ||
    normalize(supplied) === filename ||
    /^(?:img|dscn?|sdc|pxl|dji|mg|photo|image)[\s_-]*\d[\d\s_-]*(?:original)?$/i.test(
      supplied,
    );
  return automatic
    ? [photo.caption?.trim() ?? '', photo.location?.trim() ?? '']
        .filter(Boolean)
        .filter((part, index, parts) => parts.indexOf(part) === index)
        .join(' · ') ||
        supplied ||
        'Fotografía'
    : supplied;
};
