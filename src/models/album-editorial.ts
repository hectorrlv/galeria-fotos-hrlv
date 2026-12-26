import {
  orderedPhotos,
  type Album,
  type AlbumCollection,
  type AlbumSection,
  type GalleryPhoto,
} from './gallery.js';

export const MEXICO_COLLECTIONS: Readonly<Record<AlbumCollection, string>> = {
  cdmx: 'Ciudad de México',
  'mexico-viajes': 'Viajes por México',
};

export const isMexico = (country: string | null | undefined): boolean =>
  (country ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase() === 'mexico';

export const albumCollection = (
  country: string | null | undefined,
  value: unknown,
): AlbumCollection | undefined =>
  isMexico(country) && (value === 'cdmx' || value === 'mexico-viajes')
    ? value
    : undefined;

const validSectionId = (id: string) =>
  /^[a-zA-Z0-9_-]{1,100}$/.test(id) &&
  !['__proto__', 'constructor', 'prototype'].includes(id);

const safeSection = (value: unknown): AlbumSection | undefined => {
  if (!value || typeof value !== 'object') return;
  const section = value as Partial<AlbumSection>;
  if (
    typeof section.title !== 'string' ||
    !section.title.trim() ||
    typeof section.startPhotoId !== 'string' ||
    !section.startPhotoId
  )
    return;
  const description =
    typeof section.description === 'string' ? section.description.trim() : '';
  return {
    title: section.title.trim(),
    startPhotoId: section.startPhotoId,
    ...(description ? { description } : {}),
  };
};

// Read old or malformed snapshots defensively; fields not used by the feature
// are never copied into a section. No new schema version or migration is needed.
export const normalizedSections = (
  album: Pick<Album, 'photoOrder' | 'photos'>,
  raw: unknown,
): Record<string, AlbumSection> => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const starts = new Set<string>();
  const order = new Set(album.photoOrder);
  return Object.fromEntries(
    Object.entries(raw).flatMap(([id, value]) => {
      const section = safeSection(value);
      if (
        !validSectionId(id) ||
        !section ||
        !order.has(section.startPhotoId) ||
        !album.photos[section.startPhotoId] ||
        starts.has(section.startPhotoId)
      )
        return [];
      starts.add(section.startPhotoId);
      return [[id, section]];
    }),
  );
};

export const editorialAlbum = (album: Album): Album => {
  const { collection, sections, ...fields } = album;
  const safeCollection = albumCollection(album.country, collection);
  const safeSections = normalizedSections(album, sections);
  return {
    ...fields,
    ...(safeCollection ? { collection: safeCollection } : {}),
    ...(Object.keys(safeSections).length ? { sections: safeSections } : {}),
  };
};

export const sectionsError = (album: Album): string | undefined => {
  if (!album.sections) return;
  const starts = new Set<string>();
  for (const [id, value] of Object.entries(album.sections)) {
    const section = safeSection(value);
    if (!validSectionId(id) || !section)
      return 'Cada sección necesita un título y una fotografía de inicio.';
    if (
      !album.photoOrder.includes(section.startPhotoId) ||
      !album.photos[section.startPhotoId]
    )
      return 'Elige una nueva fotografía de inicio antes de quitar la que pertenece a una sección.';
    if (starts.has(section.startPhotoId))
      return 'Dos secciones no pueden comenzar en la misma fotografía.';
    starts.add(section.startPhotoId);
  }
};

export interface AlbumPhotoRun {
  id: string;
  section?: AlbumSection;
  photos: GalleryPhoto[];
}

// Split the full (including hidden) order first. Visibility is applied within
// each run, so hiding a boundary never makes the next place absorb a prior run.
export const albumPhotoRuns = (
  album: Album,
  visibleOnly = true,
): AlbumPhotoRun[] => {
  const sections = normalizedSections(album, album.sections);
  const starts = new Map(
    Object.entries(sections).map(([id, section]) => [
      section.startPhotoId,
      { id, section },
    ]),
  );
  const runs: AlbumPhotoRun[] = [];
  let run: AlbumPhotoRun = { id: '', photos: [] };
  for (const photo of orderedPhotos(album)) {
    const start = starts.get(photo.id);
    if (start) {
      if (run.photos.length) runs.push(run);
      run = { ...start, photos: [] };
    }
    if (!visibleOnly || photo.visible) run.photos.push(photo);
  }
  if (run.photos.length) runs.push(run);
  return runs;
};

/** Public anchors may only point to a photo actually present in the snapshot. */
export const publicSections = (album: Album): Record<string, AlbumSection> =>
  Object.fromEntries(
    albumPhotoRuns(album).flatMap(run =>
      run.section && run.photos[0]
        ? [[run.id, { ...run.section, startPhotoId: run.photos[0].id }]]
        : [],
    ),
  );
