import assert from 'node:assert/strict';
import test from 'node:test';
import { formatAlbumDates } from '../../src/models/date-range.js';
import { photoAlt } from '../../src/models/photo-alt.js';
import type { SharedPhoto } from '../../src/models/gallery.js';

test('collapses album dates that fall in the same month and preserves real ranges', () => {
  assert.equal(formatAlbumDates('2025-10-01', '2025-10-22'), 'Octubre de 2025');
  assert.equal(
    formatAlbumDates('2026-05-31', '2026-06-09'),
    'Mayo de 2026 – junio de 2026',
  );
  assert.equal(formatAlbumDates('2025-10-01', ''), 'Octubre de 2025');
  assert.equal(formatAlbumDates('', ''), '');
});

test('uses photo context when generated alt text is a filename; preserves manual text', () => {
  const photo = {
    fileName: 'IMG_1234_Original.jpg',
    altText: 'IMG 1234 Original',
    caption: 'Torre Eiffel',
    location: 'París',
  } as SharedPhoto;
  assert.equal(photoAlt(photo), 'Torre Eiffel · París');
  assert.equal(photoAlt({ ...photo, caption: '', location: 'París' }), 'París');
  assert.equal(
    photoAlt({ ...photo, altText: 'La torre vista desde el río' }),
    'La torre vista desde el río',
  );
  assert.equal(
    photoAlt({ ...photo, caption: 'París', location: 'París' }),
    'París',
  );
});
