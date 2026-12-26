import { expect, test, type Page } from '@playwright/test';
import { editorialAlbums } from '../fixtures/editorial-albums.js';
import { publicAlbum } from '../../src/firebase/publication.js';
import type { Album } from '../../src/models/gallery.js';

const fixtures = () => {
  const albums = structuredClone(editorialAlbums);
  const a = albums[0]!;
  for (const [id, photo] of Object.entries(a.photos)) {
    photo.location = 'Toronto, Canadá';
    photo.caption = 'Vista de Toronto';
    if (id.endsWith('-4')) photo.caption = 'CN Tower';
  }
  a.photos['canada-demo-5']!.caption = 'Secreto';
  a.photos['canada-demo-5']!.visible = false;
  // Include a second Toronto run and enough photos to test pagination.
  a.sections!.niagara!.title = 'Toronto · regreso';
  const b = structuredClone(a);
  b.id = 'otro-canada';
  b.slug = 'otro-canada';
  b.title = 'Otro Canadá';
  b.featured = false;
  for (const photo of Object.values(b.photos)) photo.albumId = b.id;
  albums.push(b);
  return albums;
};

const seed = async (
  page: Page,
  component: string,
  albums: Album[] = fixtures(),
) => {
  await page.locator(component).evaluate(async (element, albums) => {
    const target = element as HTMLElement &
      Record<string, unknown> & { updateComplete: Promise<unknown> };
    await target.updateComplete;
    target['albums'] = albums;
    target['loading'] = false;
    (target['requestUpdate'] as () => void).call(target);
    await target.updateComplete;
  }, albums.map(publicAlbum));
};

test('searches accent-insensitively, preserves place links and catalog state, paginates and clears', async ({
  page,
}, testInfo) => {
  await page.goto('/albumes');
  await seed(page, 'albums-page');
  const input = page.getByRole('searchbox', { name: 'Buscar en la galería' });
  await input.fill('tóronto');
  await expect(page).toHaveURL(/q=t%C3%B3ronto/);
  const places = page.getByRole('region', { name: 'Lugares encontrados' });
  await expect(places.getByRole('link', { name: /Toronto/ })).toHaveCount(4);
  const photos = page.getByRole('region', { name: 'Fotografías encontradas' });
  await expect(photos.getByRole('link')).toHaveCount(12);
  await photos.getByRole('button', { name: /Ver más fotografías/ }).click();
  await expect(photos.getByRole('link')).toHaveCount(22);
  const selectedLink = places.getByRole('link', {
    name: /Toronto · regreso.*Canadá · Demostración/,
  });
  const href = await selectedLink.getAttribute('href');
  await selectedLink.click();
  await seed(page, 'album-page');
  await expect(page).toHaveURL(new RegExp('#lugar-niagara$'));
  await expect(page.locator('album-page #lugar-niagara')).toBeFocused();
  await page.goBack();
  await seed(page, 'albums-page');
  await expect(input).toHaveValue('tóronto');
  await expect(photos.getByRole('link')).toHaveCount(22);
  await expect(places.locator('a[href="' + href + '"]')).toBeFocused();
  await page.getByLabel('País', { exact: true }).selectOption('México');
  await expect(page.getByText('No encontramos coincidencias')).toBeVisible();
  await input.fill('México');
  await expect(
    page.getByRole('region', { name: 'Álbumes encontrados' }).getByRole('link'),
  ).toHaveCount(3);
  await page.getByRole('button', { name: 'Ciudad de México' }).click();
  await expect(
    page.getByRole('region', { name: 'Álbumes encontrados' }).getByRole('link'),
  ).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('busqueda-mexico.png') });
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(input).toHaveValue('');
  await expect(page.locator('albums-page album-card')).toHaveCount(6);
  expect(new URL(page.url()).search).toBe('');
  await input.fill('Secreto');
  await expect(page.getByText('No encontramos coincidencias')).toBeVisible();
});

test('photo URL opens the stable ID, copies current photo, and closes without leaving the album', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          Object.assign(window, { testCopiedLink: text });
        },
      },
    });
  });
  await page.goto('/album/canada-demo?foto=canada-demo-4#lugar-toronto');
  await seed(page, 'album-page');
  const viewer = page.locator('photo-viewer');
  await expect(viewer).toHaveAttribute('open');
  await expect(viewer).toContainText('5 / 11');
  await viewer.getByRole('button', { name: 'Fotografía siguiente' }).click();
  await expect(page).toHaveURL(/foto=canada-demo-6/);
  await viewer
    .getByRole('button', { name: 'Copiar enlace a esta fotografía' })
    .click();
  await expect(viewer.getByText('Enlace copiado.')).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, string>)['testCopiedLink'],
    ),
  ).toContain('/album/canada-demo?foto=canada-demo-6');
  await page.screenshot({ path: testInfo.outputPath('enlace-copiado.png') });
  await page.reload();
  const albums = fixtures();
  const album = albums[0]!;
  // Reorder physical ID, preserving the link.
  album.photoOrder = album.photoOrder.filter(id => id !== 'canada-demo-6');
  album.photoOrder.unshift('canada-demo-6');
  await seed(page, 'album-page', albums);
  await expect(viewer).toContainText('1 / 11');
  await expect(viewer.locator('photo-like')).toHaveJSProperty(
    'photoId',
    'canada-demo-6',
  );
  await viewer.getByRole('button', { name: 'Cerrar visor' }).click();
  await expect(viewer).not.toHaveAttribute('open');
  await expect(page).toHaveURL(/album\/canada-demo#lugar-toronto$/);
  await expect(page.locator('[data-photo-id="canada-demo-6"]')).toBeFocused();
});

test('browser back closes a locally opened viewer, forward reopens the same photo, invalid IDs are rejected', async ({
  page,
}) => {
  await page.goto('/albumes?q=toronto');
  await seed(page, 'albums-page');
  await page
    .getByRole('region', { name: 'Fotografías encontradas' })
    .getByRole('link')
    .first()
    .click();
  await seed(page, 'album-page');
  const viewer = page.locator('photo-viewer');
  await expect(viewer).toHaveAttribute('open');
  // Deep link selected from catalog closes locally.
  await viewer.getByRole('button', { name: 'Cerrar visor' }).click();
  await expect(viewer).not.toHaveAttribute('open');
  await expect(page).not.toHaveURL(/foto=/);
  const photo = page.locator('[data-photo-id="canada-demo-4"]');
  await photo.scrollIntoViewIfNeeded();
  await photo.click();
  await expect(viewer).toHaveAttribute('open');
  await viewer.getByRole('button', { name: 'Fotografía siguiente' }).click();
  await expect(page).toHaveURL(/foto=canada-demo-6/);
  await page.goBack();
  await expect(viewer).not.toHaveAttribute('open');
  await expect(page.locator('[data-photo-id="canada-demo-6"]')).toBeFocused();
  await page.goForward();
  await expect(viewer).toHaveAttribute('open');
  await expect(viewer.locator('photo-like')).toHaveJSProperty(
    'photoId',
    'canada-demo-6',
  );
  await viewer.getByRole('button', { name: 'Cerrar visor' }).click();
  await expect(viewer).not.toHaveAttribute('open');
  await expect(page).not.toHaveURL(/foto=/);
  await page.goBack();
  await seed(page, 'albums-page');
  await expect(page.getByRole('searchbox')).toHaveValue('toronto');
  await page.goto('/album/canada-demo?foto=canada-demo-5');
  await seed(page, 'album-page');
  await expect(viewer).not.toHaveAttribute('open');
  await expect(
    page.getByText(
      'Esta fotografía ya no está disponible. Puedes seguir explorando el álbum.',
    ),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/foto=/);
});

test('clipboard denied exposes an accessible selectable URL; destinations and related links use meaningful matching', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('denied');
        },
      },
    });
  });
  await page.goto('/');
  await seed(page, 'home-page');
  const destinations = page.getByRole('region', {
    name: 'Destinos destacados',
  });
  await expect(destinations.getByRole('link', { name: /Canadá/ })).toHaveCount(
    1,
  );
  await destinations.getByRole('link', { name: /Canadá/ }).click();
  await seed(page, 'albums-page');
  await expect(page.getByLabel('País', { exact: true })).toHaveValue('Canadá');
  await expect(page.locator('albums-page album-card')).toHaveCount(2);
  await page
    .getByRole('link', { name: 'Canadá · Demostración', exact: true })
    .first()
    .click();
  await seed(page, 'album-page');
  const related = page
    .locator('album-page')
    .getByText('Viajes relacionados', { exact: true });
  await expect(related).toBeVisible();
  await expect(page.locator('album-page album-card h2')).toHaveText(
    'Otro Canadá',
  );
  await page.locator('[data-photo-id="canada-demo-4"]').click();
  const viewer = page.locator('photo-viewer');
  await viewer
    .getByRole('button', { name: 'Copiar enlace a esta fotografía' })
    .click();
  const link = viewer.getByRole('textbox', { name: 'Enlace a la fotografía' });
  await expect(link).toBeFocused();
  await expect(link).toHaveValue(/foto=canada-demo-4/);
  await page.screenshot({ path: testInfo.outputPath('enlace-manual.png') });
});
