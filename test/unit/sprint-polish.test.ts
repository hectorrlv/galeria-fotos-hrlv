import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDraftAlbum,
  DEFAULT_CREDIT,
  type GalleryPhoto,
} from '../../src/models/gallery.js';
import { photoSources } from '../../src/models/photo-sources.js';
import { photoAlt } from '../../src/models/photo-alt.js';
import {
  pageMetadata,
  SITE_IMAGE,
  SITE_ORIGIN,
} from '../../src/models/site-metadata.js';

const photo: GalleryPhoto = {
  id: 'p',
  albumId: 'a',
  fileName: 'IMG_1234.jpg',
  width: 4000,
  height: 3000,
  caption: '',
  location: '',
  takenAt: '',
  altText: 'IMG_1234.jpg',
  visible: true,
  publicPaths: [],
  urls: {
    thumbnail: 'https://example.test/thumbnail',
    grid: 'https://example.test/grid',
    viewer: 'https://example.test/viewer',
  },
  credit: { ...DEFAULT_CREDIT },
};

test('uses native responsive candidates and never offers the viewer variant for cards', () => {
  const card = photoSources(photo);
  assert.equal(card.src, photo.urls.grid);
  assert.equal(
    card.srcset,
    'https://example.test/thumbnail 640w, https://example.test/grid 1600w',
  );
  assert.match(photoSources(photo, 'hero').srcset!, /viewer 2560w$/);
  assert.equal(
    photoSources({ ...photo, width: 3000, height: 4000 }).srcset,
    'https://example.test/thumbnail 480w, https://example.test/grid 1200w',
  );
  assert.equal(
    photoSources({ ...photo, width: 320, height: 240 }, 'hero').srcset,
    'https://example.test/thumbnail 320w',
  );
  assert.equal(photoSources({ ...photo, width: 0 }).srcset, undefined);
  assert.equal(
    photoSources({ ...photo, urls: { ...photo.urls, thumbnail: '', grid: '' } })
      .src,
    '',
  );
  assert.equal(photoSources(undefined).src, '');
});

test('metadata uses public album and visible cover only, never query, slug or draft content', () => {
  const album = {
    ...createDraftAlbum(1),
    id: 'a',
    slug: 'viaje',
    title: 'Viaje a Canadá',
    description: 'Ruta por Toronto',
    status: 'published' as const,
    photoOrder: ['p'],
    photos: { p: photo },
    coverPhotoId: 'p',
  };
  const metadata = pageMetadata('/album/viaje', album);
  assert.equal(metadata.title, 'Viaje a Canadá | Galería HRLV');
  assert.equal(metadata.description, 'Ruta por Toronto');
  assert.equal(metadata.canonical, SITE_ORIGIN + '/album/viaje');
  assert.equal(metadata.image, photo.urls.grid);
  assert.equal(metadata.indexable, true);
  for (const hidden of [
    { ...album, status: 'draft' as const },
    { ...album, status: 'archived' as const },
  ]) {
    assert.equal(pageMetadata('/album/viaje', hidden).indexable, false);
    assert.doesNotMatch(pageMetadata('/album/viaje', hidden).title, /Canadá/);
  }
  assert.equal(
    pageMetadata('/album/viaje', {
      ...album,
      photos: { p: { ...photo, visible: false } },
    }).image,
    SITE_IMAGE,
  );
  assert.equal(
    pageMetadata('/album/viaje', {
      ...album,
      photos: {
        p: { ...photo, urls: { ...photo.urls, grid: 'javascript:alert(1)' } },
      },
    }).image,
    SITE_IMAGE,
  );
  assert.equal(pageMetadata('/admin').indexable, false);
  assert.equal(pageMetadata('/album/secreto').canonical, undefined);
  assert.equal(
    pageMetadata('/acerca-de').canonical,
    SITE_ORIGIN + '/acerca-de',
  );
  assert.equal(photoAlt(photo), 'Fotografía');
});
