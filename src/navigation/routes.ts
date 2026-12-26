export const routePaths = {
  home: '/',
  albums: '/albumes',
  about: '/acerca-de',
  admin: '/admin',
} as const;

export interface NavigationItem {
  readonly label: string;
  readonly path: string;
}

export const publicNavigation: readonly NavigationItem[] = [
  { label: 'Inicio', path: routePaths.home },
  { label: 'Álbumes', path: routePaths.albums },
  { label: 'Acerca de', path: routePaths.about },
];

export const albumPath = (slug: string): string =>
  `/album/${encodeURIComponent(slug)}`;

export const albumSectionPath = (slug: string, sectionId: string): string =>
  `${albumPath(slug)}#lugar-${encodeURIComponent(sectionId)}`;

export const albumPhotoPath = (slug: string, photoId: string): string =>
  `${albumPath(slug)}?${new URLSearchParams({ foto: photoId })}`;

export const catalogPath = (
  filters: Record<string, string | undefined> = {},
): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  const query = params.toString();
  return `${routePaths.albums}${query ? '?' + query : ''}`;
};

/** Only changes in the underlying page remount the outlet, not the viewer. */
export const galleryRouteKey = (
  url: Pick<Location, 'pathname' | 'search'>,
): string => {
  if (!url.pathname.startsWith('/album/')) return url.pathname + url.search;
  const params = new URLSearchParams(url.search);
  params.delete('foto');
  return url.pathname + (params.size ? '?' + params.toString() : '');
};

export const viewerEntryKey = 'galleryViewerEntry';
