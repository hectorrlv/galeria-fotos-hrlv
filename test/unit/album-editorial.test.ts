import assert from 'node:assert/strict';
import test from 'node:test';
import {
  albumCollection,
  albumPhotoRuns,
  editorialAlbum,
  sectionsError,
} from '../../src/models/album-editorial.js';
import {
  createDraftAlbum,
  DEFAULT_CREDIT,
  type Album,
  type GalleryPhoto,
} from '../../src/models/gallery.js';
import { publicAlbum } from '../../src/firebase/publication.js';
import { albumValues } from '../../src/firebase/album-data.js';
import {
  saveSharedAlbum,
  sharedPhoto,
  type GalleryDatabase,
} from '../../src/firebase/shared-photos.js';

const fixture = (): Album => {
  const album = {
    ...createDraftAlbum(1),
    id: 'mexico',
    slug: 'mexico',
    country: 'México',
    collection: 'cdmx' as const,
  };
  const photo = (id: string, visible = true): GalleryPhoto => ({
    id,
    albumId: album.id,
    fileName: id + '.jpg',
    visible,
    width: 1200,
    height: 800,
    caption: '',
    location: '',
    takenAt: '',
    altText: id,
    originalPath: 'originals/' + id,
    publicPaths: [],
    urls: { thumbnail: '', grid: '', viewer: '' },
    credit: DEFAULT_CREDIT,
  });
  album.photoOrder = ['intro', 'a-hidden', 'a1', 'a2', 'b-hidden', 'c1', 'c2'];
  album.photos = Object.fromEntries(
    album.photoOrder.map(id => [id, photo(id, !id.endsWith('hidden'))]),
  );
  return {
    ...album,
    sections: {
      c: { title: 'Tercero', startPhotoId: 'c1', description: 'Relato' },
      a: { title: 'Primero', startPhotoId: 'a-hidden' },
      b: {
        title: 'No publicar',
        startPhotoId: 'b-hidden',
        description: 'Privado',
      },
    },
  };
};

test('normalizes only explicit Mexico collections and stays compatible with old albums', () => {
  assert.equal(albumCollection('Mexico', 'cdmx'), 'cdmx');
  assert.equal(albumCollection('MÉXICO', 'mexico-viajes'), 'mexico-viajes');
  assert.equal(albumCollection('Canadá', 'cdmx'), undefined);
  assert.equal(albumCollection('México', null), undefined);
  const old = createDraftAlbum(1);
  assert.deepEqual(editorialAlbum(old), old);
  const [loaded] = albumValues({
    old: { ...old, collection: null, sections: null },
  });
  assert.deepEqual(loaded, old);
});

test('sections follow photoOrder, hide empty places, retain ungrouped photos and reanchor visible runs', () => {
  const album = fixture();
  assert.deepEqual(
    albumPhotoRuns(album).map(run => [run.id, run.photos.map(p => p.id)]),
    [
      ['', ['intro']],
      ['a', ['a1', 'a2']],
      ['c', ['c1', 'c2']],
    ],
  );
  const published = publicAlbum(album);
  assert.equal(published.sections?.a?.startPhotoId, 'a1');
  assert.equal(published.sections?.b, undefined);
  assert.equal(published.sections?.c?.description, 'Relato');
  assert.equal(published.photos['a-hidden'], undefined);
  assert.equal(published.photos.a1?.originalPath, undefined);
  assert.equal(published.collection, 'cdmx');
  assert.deepEqual(
    albumPhotoRuns(published).flatMap(run => run.photos.map(p => p.id)),
    published.photoOrder,
  );
  assert.equal(album.sections?.a?.startPhotoId, 'a-hidden');
  assert.equal(album.sections?.b?.description, 'Privado');
});

test('rejects duplicate and missing anchors or blank titles on save', () => {
  const album = fixture();
  const initial = structuredClone(album);
  assert.equal(sectionsError(album), undefined);
  album.sections!.d = { title: 'Repetido', startPhotoId: 'c1' };
  assert.match(sectionsError(album)!, /misma fotografía/);
  album.sections!.d.startPhotoId = 'nonexistent';
  assert.match(sectionsError(album)!, /nueva fotografía/);
  album.sections!.d.title = '   ';
  assert.match(sectionsError(album)!, /título/);
  const source: GalleryDatabase = {
    private: {
      schemaVersion: 2,
      photos: Object.fromEntries(
        Object.entries(initial.photos).map(([id, p]) => [id, sharedPhoto(p)]),
      ),
    },
  };
  assert.throws(() => saveSharedAlbum(source, album, [], false), /título/);
  assert.equal(source.private?.albums, undefined);
});

test('draft and public organization are isolated; editing shared photos never changes other sections or likes', () => {
  const album = fixture();
  const seed: GalleryDatabase = {
    private: {
      schemaVersion: 2,
      photos: Object.fromEntries(
        Object.entries(album.photos).map(([id, p]) => [id, sharedPhoto(p)]),
      ),
    },
    photoLikes: { a1: { count: 4 } },
  };
  const published = saveSharedAlbum(seed, album, [], true, 10);
  const other = {
    ...album,
    id: 'otra',
    slug: 'otra',
    country: 'Canadá',
    sections: { other: { title: 'Otra sección', startPhotoId: 'a1' } },
  };
  const both = saveSharedAlbum(published, other, [], true, 11);
  const draft = structuredClone(album);
  draft.sections!.a!.title = 'Pendiente';
  const saved = saveSharedAlbum(both, draft, [], false, 12);
  assert.equal(saved.private?.albums?.mexico?.sections?.a?.title, 'Pendiente');
  assert.equal(saved.public?.albums?.mexico?.sections?.a?.title, 'Primero');
  assert.equal(
    saved.public?.albums?.otra?.sections?.other?.title,
    'Otra sección',
  );
  assert.equal(saved.public?.albums?.otra?.collection, undefined);
  assert.deepEqual(saved.photoLikes, seed.photoLikes);
  assert.equal(saved.public?.albums?.mexico?.photos.a1?.id, 'a1');
});

test('malformed legacy section records are ignored, unknown fields are dropped', () => {
  const album = fixture();
  const [loaded] = albumValues({
    album: {
      ...album,
      sections: {
        valid: {
          title: ' Lugar ',
          startPhotoId: 'a1',
          description: ' Historia ',
          privatePath: 'secret',
        },
        duplicate: { title: 'Otro', startPhotoId: 'a1' },
        missing: { title: 'No', startPhotoId: 'bad' },
        invalid: null,
      },
    },
  });
  assert.deepEqual(loaded?.sections, {
    valid: { title: 'Lugar', startPhotoId: 'a1', description: 'Historia' },
  });
});
