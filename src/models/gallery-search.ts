import {
  albumCollection,
  albumPhotoRuns,
  MEXICO_COLLECTIONS,
  type AlbumPhotoRun,
} from './album-editorial.js';
import { albumCover, type Album, type GalleryPhoto } from './gallery.js';

export const searchText = (value: string | null | undefined): string =>
  (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('es')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

interface SearchFields {
  searchTitle: string;
  primary: string;
  context: string;
}
type AlbumHit = { kind: 'album'; album: Album };
type PlaceHit = {
  kind: 'place';
  album: Album;
  sectionId: string;
  title: string;
  cover: GalleryPhoto;
  count: number;
};
type PhotoHit = {
  kind: 'photo';
  album: Album;
  photo: GalleryPhoto;
  index: number;
  sectionTitle?: string;
};
export type GalleryHit = (AlbumHit | PlaceHit | PhotoHit) & SearchFields;
export type GallerySearchIndex = readonly GalleryHit[];
export interface GallerySearchResults {
  albums: AlbumHit[];
  places: PlaceHit[];
  photos: PhotoHit[];
}

const albumContext = (album: Album) => {
  const collection = albumCollection(album.country, album.collection);
  return [
    album.title,
    album.country,
    album.location,
    album.category,
    album.startDate?.slice(0, 4),
    album.endDate?.slice(0, 4),
    collection ? MEXICO_COLLECTIONS[collection] : '',
    collection === 'cdmx' ? 'CDMX' : '',
  ]
    .filter(Boolean)
    .join(' ');
};

const placeSearchHit = (
  album: Album,
  run: AlbumPhotoRun,
  context: string,
): GalleryHit | undefined => {
  const { section, photos } = run;
  if (!section || !photos[0]) return;
  return {
    kind: 'place',
    album,
    sectionId: run.id,
    title: section.title,
    searchTitle: searchText(section.title),
    primary: searchText(
      [section.title, section.description].filter(Boolean).join(' '),
    ),
    context,
    cover: photos[0],
    count: photos.length,
  };
};

const photoSearchHit = (
  album: Album,
  photo: GalleryPhoto,
  photoIndex: number,
  context: string,
  sectionTitle?: string,
): GalleryHit | undefined => {
  // Do not index generated filenames, original paths, private EXIF,
  // credit, or other bookkeeping. Only explicitly public content.
  const primary = searchText(
    [photo.caption, photo.location, photo.takenAt?.slice(0, 4)]
      .filter(Boolean)
      .join(' '),
  );
  if (!primary) return;
  return {
    kind: 'photo',
    album,
    photo,
    index: photoIndex,
    searchTitle: searchText(photo.caption || photo.location),
    primary,
    context: searchText(context + ' ' + (sectionTitle ?? '')),
    ...(sectionTitle === undefined ? {} : { sectionTitle }),
  };
};

const albumSearchHits = (album: Album): GalleryHit[] => {
  const context = searchText(albumContext(album));
  const index: GalleryHit[] = [
    {
      kind: 'album',
      album,
      searchTitle: searchText(album.title),
      primary: searchText(context + ' ' + (album.description ?? '')),
      context: '',
    },
  ];
  const seen = new Set<string>();
  let position = 0;
  for (const run of albumPhotoRuns(album)) {
    const place = placeSearchHit(album, run, context);
    if (place) index.push(place);
    for (const photo of run.photos) {
      const photoIndex = position++;
      if (!photo.visible || seen.has(photo.id)) continue;
      seen.add(photo.id);
      const hit = photoSearchHit(
        album,
        photo,
        photoIndex,
        context,
        run.section?.title,
      );
      if (hit) index.push(hit);
    }
  }
  return index;
};

export const buildGallerySearchIndex = (
  albums: readonly Album[],
): GallerySearchIndex => {
  const index: GalleryHit[] = [];
  const seenAlbums = new Set<string>();
  for (const album of albums) {
    if (album.status !== 'published' || seenAlbums.has(album.id)) continue;
    seenAlbums.add(album.id);
    for (const hit of albumSearchHits(album)) index.push(hit);
  }
  return index;
};

export const gallerySearch = (
  index: GallerySearchIndex,
  rawQuery: string,
  filteredAlbums: readonly Album[],
): GallerySearchResults => {
  const query = searchText(rawQuery);
  const result: GallerySearchResults = { albums: [], places: [], photos: [] };
  if (!query) return result;
  const tokens = [...new Set(query.split(' '))];
  const ranks = new Map(filteredAlbums.map((album, rank) => [album.id, rank]));
  const matches = index.flatMap(hit => {
    const rank = ranks.get(hit.album.id);
    if (rank === undefined) return [];
    const primary = tokens.filter(token => hit.primary.includes(token));
    // A context term can refine an actual match, not make every photo in
    // an album match an album name on its own.
    if (
      !primary.length ||
      !tokens.every(
        token => hit.primary.includes(token) || hit.context.includes(token),
      )
    )
      return [];
    const score =
      (hit.searchTitle === query
        ? 1000
        : hit.searchTitle.startsWith(query)
          ? 300
          : hit.searchTitle.includes(query)
            ? 180
            : hit.primary.includes(query)
              ? 90
              : 0) +
      primary.length * 10;
    return [{ hit, score, rank }];
  });
  matches.sort((a, b) => b.score - a.score || a.rank - b.rank);
  for (const { hit } of matches) {
    if (hit.kind === 'album') result.albums.push(hit);
    else if (hit.kind === 'place') result.places.push(hit);
    else result.photos.push(hit);
  }
  return result;
};

const places = (album: Album) =>
  new Set(
    [
      ...(album.location ?? '').split(/[;,·]/),
      ...albumPhotoRuns(album).flatMap(run => [
        run.section?.title,
        ...run.photos.map(photo => photo.location?.split(',')[0]),
      ]),
    ]
      .map(searchText)
      .filter(value => value.length > 2 && value !== searchText(album.country)),
  );

export const relatedAlbums = (
  current: Album,
  albums: readonly Album[],
  limit = 3,
): Album[] => {
  const currentCountry = searchText(current.country);
  const currentCollection = albumCollection(
    current.country,
    current.collection,
  );
  const currentPlaces = places(current);
  const currentDate = Date.parse(current.startDate);
  const seen = new Set<string>();
  return albums
    .flatMap(album => {
      if (
        album.id === current.id ||
        album.status !== 'published' ||
        seen.has(album.id)
      )
        return [];
      seen.add(album.id);
      const sameCountry = Boolean(
        currentCountry && currentCountry === searchText(album.country),
      );
      const sameCollection = Boolean(
        currentCollection &&
        currentCollection === albumCollection(album.country, album.collection),
      );
      const overlap = [...places(album)].filter(place =>
        currentPlaces.has(place),
      ).length;
      // Year or category alone are not a meaningful relationship.
      if (!sameCountry && !sameCollection && !overlap) return [];
      const sameCategory = Boolean(
        current.category &&
        searchText(current.category) === searchText(album.category),
      );
      const distance = Math.abs(Date.parse(album.startDate) - currentDate);
      return [
        {
          album,
          score:
            Number(sameCollection) * 100 +
            Number(sameCountry) * 40 +
            Math.min(overlap, 10) * 12 +
            Number(sameCategory) * 5,
          distance: Number.isFinite(distance) ? distance : Infinity,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.distance - b.distance ||
        a.album.title.localeCompare(b.album.title, 'es') ||
        a.album.id.localeCompare(b.album.id),
    )
    .slice(0, limit)
    .map(item => item.album);
};

export interface FeaturedDestination {
  country: string;
  label: string;
  collection?: 'cdmx';
  cover?: GalleryPhoto;
  count: number;
}

export const featuredDestinations = (
  albums: readonly Album[],
  limit = 4,
): FeaturedDestination[] => {
  const ordered = [...albums]
    .filter(album => album.status === 'published')
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        (b.startDate ?? '').localeCompare(a.startDate ?? '') ||
        a.id.localeCompare(b.id),
    );
  const groups = new Map<string, FeaturedDestination>();
  const seen = new Set<string>();
  const add = (
    album: Album,
    key: string,
    label: string,
    collection?: 'cdmx',
  ) => {
    const group = groups.get(key);
    const cover = albumCover(album);
    if (group) {
      group.count++;
      group.cover ??= cover;
      return;
    }
    groups.set(key, {
      country: album.country,
      label,
      ...(collection ? { collection } : {}),
      cover,
      count: 1,
    });
  };
  for (const album of ordered) {
    const country = album.country;
    if (!searchText(country) || seen.has(album.id)) continue;
    seen.add(album.id);
    // Exact country values correspond to the existing URL filter. CDMX is
    // an additional shortcut; its parent Mexico card includes all Mexico albums.
    if (albumCollection(country, album.collection) === 'cdmx')
      add(album, country + ':cdmx', 'Ciudad de México', 'cdmx');
    add(album, country, country.trim());
  }
  return [...groups.values()].slice(0, limit);
};
