import { expect, test, type Page } from '@playwright/test';
import { editorialAlbums } from '../fixtures/editorial-albums.js';
import { publicAlbum } from '../../src/firebase/publication.js';
import type { Album } from '../../src/models/gallery.js';

const seed = async (
  page: Page,
  component: string,
  albums: Album[] = editorialAlbums,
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

test('catalog controls fit at narrow sizes, results are reachable and accessible', async ({
  page,
}) => {
  await page.goto('/albumes?q=Canad%C3%A1');
  await seed(page, 'albums-page');
  const search = page.getByRole('searchbox', {
    name: 'Buscar en la galería',
    exact: true,
  });
  await expect(search).toHaveValue('Canadá');
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.scrollWidth),
      )
      .toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('heading', { name: /Álbumes \(1\)/ }),
  ).toBeInViewport();
  await page.getByLabel('País', { exact: true }).selectOption('México');
  await expect(page.getByText('No encontramos coincidencias')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(search).toHaveValue('');
  await expect(page.locator('albums-page album-card')).toHaveCount(
    editorialAlbums.length,
  );
});

test('direct photo links preserve canonical metadata, preview noindex and admin privacy', async ({
  page,
}) => {
  await page.goto('/album/canada-demo?foto=canada-demo-4');
  await seed(page, 'album-page');
  await expect(page).toHaveTitle('Canadá · Demostración | Galería HRLV');
  await expect(page.locator('head link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://galeria.hectorrlove.com/album/canada-demo',
  );
  await expect(page.locator('head meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(
    page.getByRole('dialog', { name: 'Visor de fotografías' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Fotografía siguiente' }).click();
  await expect(page.locator('head link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://galeria.hectorrlove.com/album/canada-demo',
  );
  await page.getByRole('button', { name: 'Cerrar visor' }).click();
  await page.getByRole('link', { name: 'Volver a álbumes' }).click();
  await expect(page).toHaveTitle('Álbumes | Galería HRLV');
  await expect(page.locator('head link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://galeria.hectorrlove.com/albumes',
  );
  await page.goto('/admin');
  await expect(page).toHaveTitle('Estudio privado | Galería HRLV');
  await expect(page.locator('head meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(page.locator('head link[rel=canonical]')).toHaveCount(0);
});

test('likes observers are activated near the viewport, late photos remain interactive on scroll', async ({
  page,
}) => {
  const album = structuredClone(editorialAlbums[0]!);
  const sample = album.photos[album.photoOrder[0]!]!;
  album.photoOrder = Array.from({ length: 250 }, (_, i) => 'late-' + i);
  album.photos = Object.fromEntries(
    album.photoOrder.map(id => [id, { ...sample, id }]),
  );
  album.coverPhotoId = album.photoOrder[0]!;
  delete album.sections;
  await page.goto('/album/canada-demo');
  await page.locator('album-page').evaluate(async element => {
    const target = element as HTMLElement &
      Record<string, unknown> & { updateComplete: Promise<unknown> };
    await target.updateComplete;
    const observed: string[] = [];
    Object.assign(window, { testObserved: observed });
    target['likesService'] = {
      observe: (id: string, callback: (state: unknown) => void) => {
        observed.push(id);
        callback({
          count: 0,
          liked: false,
          ready: true,
          pending: false,
          error: '',
        });
        return () => undefined;
      },
      setLiked: async () => undefined,
    };
  });
  await seed(page, 'album-page', [album]);
  const observed = () =>
    page.evaluate(
      () => (window as unknown as { testObserved: string[] }).testObserved,
    );
  const first = page.locator('album-page .photo-card').first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator('photo-like button')).toBeEnabled();
  expect((await observed()).length).toBeLessThan(80);
  const last = page.locator('album-page .photo-card').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('photo-like button')).toBeEnabled();
  expect(await observed()).toContain('late-249');
  await last.locator('button.photo').click();
  await expect(
    page.getByRole('dialog', { name: 'Visor de fotografías' }),
  ).toBeVisible();
  await expect(page.locator('photo-viewer photo-like button')).toBeEnabled();
});

test('raw static metadata has safe fallback and noindex in the test build', async ({
  request,
}) => {
  const root = await (await request.get('/')).text();
  expect(root).toContain('name="robots" content="noindex, nofollow"');
  expect(root).toContain('property="og:title"');
  expect(root).not.toContain('rel="canonical"');
  const catalog = await (await request.get('/albumes.html')).text();
  expect(catalog).toContain('<title>Álbumes | Galería HRLV</title>');
  expect(catalog).toContain('https://galeria.hectorrlove.com/albumes');
  const studio = await (await request.get('/admin.html')).text();
  expect(studio).toContain('noindex, nofollow');
  expect(studio).not.toContain('rel="canonical"');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow:');
  expect(robots).not.toContain('Sitemap:');
});

test('measurement activation refreshes the album without losing canonical metadata or photo links', async ({
  page,
}) => {
  await page.goto('/album/canada-demo?foto=canada-demo-4');
  await seed(page, 'album-page');
  const album = page.locator('album-page');
  const refreshed = await album.evaluate(async element => {
    const target = element as HTMLElement & {
      measuredAlbumSlug?: string;
      requestUpdate(): void;
      updateComplete: Promise<unknown>;
    };
    // Measurement is disabled in this local test. Set an old marker so the
    // combined lifecycle must clear it after the consent event requests an update.
    target.measuredAlbumSlug = 'old-album';
    window.dispatchEvent(new Event('gallery-measurement-enabled'));
    await target.updateComplete;
    return target.measuredAlbumSlug === undefined;
  });
  expect(refreshed).toBe(true);
  await expect(page).toHaveTitle('Canadá · Demostración | Galería HRLV');
  await expect(page.locator('head link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://galeria.hectorrlove.com/album/canada-demo',
  );
  await expect(
    page.getByRole('dialog', { name: 'Visor de fotografías' }),
  ).toBeVisible();
  const removedListener = await album.evaluate(element => {
    const target = element as HTMLElement & { requestUpdate(): void };
    target.remove();
    let didUpdate = false;
    target.requestUpdate = () => {
      didUpdate = true;
    };
    window.dispatchEvent(new Event('gallery-measurement-enabled'));
    return !didUpdate;
  });
  expect(removedListener).toBe(true);
});

test('hero and album cover images retain their content in WebKit and Chromium', async ({
  page,
}) => {
  for (const [path, component, selector] of [
    ['/', 'home-page', '.hero-image'],
    ['/album/canada-demo', 'album-page', '.cover-image'],
  ] as const) {
    await page.goto(path);
    await seed(page, component);
    const image = page.locator(component).locator(selector);
    await expect(image).toBeVisible();
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      )
      .toBeGreaterThan(0);
    // Applying an empty generated content string to an img hides the decoded
    // photo in WebKit; only the parent pseudo-element should generate content.
    await expect(image).toHaveCSS('content', 'normal');
    expect(
      await image.evaluate(
        element => getComputedStyle(element.parentElement!, '::after').content,
      ),
    ).toBe('""');
  }
});
