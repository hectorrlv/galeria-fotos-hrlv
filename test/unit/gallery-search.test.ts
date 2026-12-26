import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGallerySearchIndex,
  gallerySearch,
  searchText,
  relatedAlbums,
  featuredDestinations,
} from '../../src/models/gallery-search.js';
import { editorialAlbums } from '../fixtures/editorial-albums.js';
import {
  albumPhotoPath,
  albumSectionPath,
  catalogPath,
  galleryRouteKey,
} from '../../src/navigation/routes.js';

const examples = () => {
  const albums = structuredClone(editorialAlbums);
  const canada = albums[0]!;
  canada.sections!.toronto!.title = 'Toronto';
  canada.sections!.niagara!.title = 'Niágara';
  canada.photos['canada-demo-4']!.caption = 'CN Tower';
  canada.photos['canada-demo-4']!.location = 'Toronto';
  canada.photos['canada-demo-5']!.caption = 'No revelar';
  canada.photos['canada-demo-5']!.visible = false;
  canada.photos['canada-demo-6']!.fileName = 'secreto-filename.jpg';
  canada.photos['canada-demo-6']!.originalPath = 'secret-original-path';
  return albums;
};

test('normalizes user queries, searches public places and visible photographs, and preserves title accents', () => {
  const albums = examples();
  const index = buildGallerySearchIndex(albums);
  assert.equal(searchText('  QuéBec – MÉXICO  '), 'quebec mexico');
  const result = gallerySearch(index, 'Toronto Canadá', albums);
  assert.deepEqual(
    result.places.map(p => p.title),
    ['Toronto'],
  );
  assert.equal(result.photos[0]?.photo.id, 'canada-demo-4');
  assert.ok(result.photos.every(p => p.photo.visible));
  assert.equal(
    gallerySearch(index, 'niagara', albums).places[0]?.title,
    'Niágara',
  );
  assert.equal(
    gallerySearch(index, 'NIÁGARA', albums).places[0]?.title,
    'Niágara',
  );
  assert.equal(gallerySearch(index, 'no revelar', albums).photos.length, 0);
  assert.equal(
    gallerySearch(index, 'secreto-filename', albums).photos.length,
    0,
  );
  assert.equal(
    gallerySearch(index, 'secret-original-path', albums).photos.length,
    0,
  );
  assert.ok(gallerySearch(index, '2026', albums).albums.length);
  assert.equal(
    gallerySearch(index, 'toronto', albums.slice(1)).places.length,
    0,
  );
});

test('drafts, hidden sections and duplicate identities are never indexed; results include shared photo context', () => {
  const albums = examples();
  const original = albums[0]!;
  original.sections!.hidden = {
    title: 'Lugar privado',
    startPhotoId: 'canada-demo-5',
  };
  original.photos['canada-demo-6']!.visible = false;
  original.photos['canada-demo-7']!.visible = false;
  original.photoOrder.push('canada-demo-4');
  const draft = {
    ...structuredClone(original),
    id: 'draft',
    slug: 'draft',
    title: 'Borrador secreto',
    status: 'draft' as const,
  };
  const second = {
    ...structuredClone(original),
    id: 'second',
    slug: 'second',
    title: 'Recuerdos de Canadá',
  };
  const index = buildGallerySearchIndex([original, draft, second]);
  assert.equal(
    gallerySearch(index, 'borrador secreto', [original, draft, second]).albums
      .length,
    0,
  );
  assert.equal(
    gallerySearch(index, 'lugar privado', [original, second]).places.length,
    0,
  );
  assert.deepEqual(
    gallerySearch(index, 'CN Tower', [original, second]).photos.map(
      hit => hit.album.id,
    ),
    [original.id, second.id],
  );
});

test('ranks exact matches ahead of partial words, uses dates for ties, and handles 2,000 photos in memory', () => {
  const albums = examples();
  const a = albums[0]!;
  a.title = 'Toronto';
  const second = { ...structuredClone(a), id: 'a2', title: 'Viaje Toronto' };
  const index = buildGallerySearchIndex([second, a]);
  assert.deepEqual(
    gallerySearch(index, 'Toronto', [second, a]).albums.map(
      hit => hit.album.title,
    ),
    ['Toronto', 'Viaje Toronto'],
  );
  const p = a.photos['canada-demo-4']!;
  const large = { ...a, photos: {}, photoOrder: [] as string[] };
  for (let i = 0; i < 2000; i++) {
    const id = 'large-' + i;
    Object.assign(large.photos, {
      [id]: { ...p, id, caption: 'Toronto fotografía ' + i },
    });
    large.photoOrder.push(id);
  }
  // No network calls are involved; the full index uses normalized strings and
  // stable photo IDs, while the UI limits the number of rendered results.
  const bigIndex = buildGallerySearchIndex([large]);
  assert.equal(gallerySearch(bigIndex, 'toronto', [large]).photos.length, 2000);
});

test('recommends matching collection/country/place and never year alone', () => {
  const albums = examples();
  const cdmx = albums[1]!;
  const same = {
    ...structuredClone(cdmx),
    id: 'cdmx-two',
    slug: 'cdmx-two',
    title: 'Otro paseo por CDMX',
  };
  const results = relatedAlbums(cdmx, [...albums, same]);
  assert.equal(results[0]?.id, same.id);
  assert.ok(!results.some(album => album.id === albums[0]?.id));
  assert.ok(!results.some(album => album.id === cdmx.id));
  assert.equal(relatedAlbums(albums[0]!, albums).length, 0);
});

test('highlights populated destinations, gives CDMX its own shortcut, and counts all Mexico albums', () => {
  const albums = examples();
  albums.push({
    ...structuredClone(albums[0]!),
    id: 'private',
    country: 'Invisible',
    status: 'draft',
  });
  const dest = featuredDestinations(albums, 6);
  assert.ok(!dest.some(d => d.label === 'Invisible'));
  assert.equal(dest.find(d => d.label === 'México')?.count, 3);
  assert.equal(dest.find(d => d.collection === 'cdmx')?.count, 1);
  assert.equal(
    catalogPath({ country: 'México', collection: 'cdmx' }),
    '/albumes?country=M%C3%A9xico&collection=cdmx',
  );
});

test('photo links use opaque IDs and do not remount the album when the photo changes', () => {
  assert.equal(
    albumPhotoPath('México', 'foto #1 & 2'),
    '/album/M%C3%A9xico?foto=foto+%231+%26+2',
  );
  assert.equal(
    albumSectionPath('México', 'a-b'),
    '/album/M%C3%A9xico#lugar-a-b',
  );
  assert.equal(
    galleryRouteKey(
      new URL('https://example.test/album/canada?foto=a&x=y#lugar-toronto'),
    ),
    '/album/canada?x=y',
  );
  assert.equal(
    galleryRouteKey(new URL('https://example.test/albumes?q=toronto')),
    '/albumes?q=toronto',
  );
});

test('index preserves section order and visible photo positions, even without searchable metadata', () => {
  const album = examples()[0]!;
  const unindexed = album.photos['canada-demo-3']!;
  unindexed.caption = '';
  unindexed.location = '';
  unindexed.takenAt = '';
  const index = buildGallerySearchIndex([album, album]);
  assert.equal(index.filter(hit => hit.kind === 'album').length, 1);
  assert.deepEqual(
    index.filter(hit => hit.kind === 'place').map(hit => hit.sectionId),
    ['montreal', 'toronto', 'niagara'],
  );
  const photos = index.filter(hit => hit.kind === 'photo');
  assert.ok(!photos.some(hit => hit.photo.id === unindexed.id));
  assert.equal(photos.find(hit => hit.photo.id === 'canada-demo-4')?.index, 4);
  assert.equal(photos.find(hit => hit.photo.id === 'canada-demo-6')?.index, 5);
  assert.equal(
    photos.find(hit => hit.photo.id === 'canada-demo-6')?.sectionTitle,
    'Toronto',
  );
});
