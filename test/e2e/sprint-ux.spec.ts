import { expect, test, type Page } from '@playwright/test';
import {
  createDraftAlbum,
  DEFAULT_CREDIT,
  type Album,
  type GalleryPhoto,
} from '../../src/models/gallery.js';

const image = (width: number, height: number, fill = '#9cb9b3') =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/></svg>`,
  );

const album = (slug: string, title: string, country: string): Album => {
  const photos: GalleryPhoto[] = Array.from({ length: 20 }, (_, index) => {
    const vertical = index % 2 === 1;
    const width = vertical ? 600 : 1200;
    const height = vertical ? 1200 : 600;
    return {
      id: `${slug}-${index}`,
      albumId: slug,
      fileName: `IMG_${index}.jpg`,
      width,
      height,
      caption: 'Monumento',
      location: country,
      takenAt: '2023-04-04',
      altText: `IMG ${index}`,
      visible: true,
      publicPaths: [],
      urls: {
        thumbnail: image(60, 30),
        grid: image(width / 4, height / 4),
        viewer: image(width, height),
      },
      credit: { ...DEFAULT_CREDIT },
    };
  });
  return {
    ...createDraftAlbum(1),
    id: slug,
    slug,
    title,
    country,
    location: country,
    startDate: '2023-04-01',
    endDate: '2023-04-14',
    category: 'Viaje',
    status: 'published',
    photoOrder: photos.map(photo => photo.id),
    photos: Object.fromEntries(photos.map(photo => [photo.id, photo])),
    coverPhotoId: photos[0]!.id,
  };
};

const albums = [
  { ...album('canada', 'Canadá', 'Canadá'), featured: true },
  album('espana', 'España', 'España'),
  ...Array.from({ length: 9 }, (_, index) =>
    album(`trip-${index}`, `Viaje ${index}`, 'España'),
  ),
];

const seed = async (page: Page, component: string) => {
  await page.locator(component).evaluate(async (element, fixtures) => {
    const target = element as HTMLElement &
      Record<string, unknown> & { updateComplete: Promise<unknown> };
    await target.updateComplete;
    target['albums'] = fixtures;
    target['loading'] = false;
    (target['requestUpdate'] as () => void).call(target);
    await target.updateComplete;
  }, albums);
};

test('resets scroll for a new album, restores it on Back, and retains filter URL', async ({
  page,
}) => {
  await page.goto('/album/canada');
  await seed(page, 'album-page');
  const link = page.getByRole('link', { name: '← España' });
  await link.scrollIntoViewIfNeeded();
  const start = await page.evaluate(() => window.scrollY);
  expect(start).toBeGreaterThan(800);
  await link.click();
  await expect(page).toHaveURL(/album\/espana$/);
  await seed(page, 'album-page');
  await expect(
    page.getByRole('heading', { name: 'España', level: 1 }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
  await page.goBack();
  await seed(page, 'album-page');
  await expect
    .poll(() => page.evaluate(y => Math.abs(window.scrollY - y), start))
    .toBeLessThan(5);
  await page.goto('/albumes?year=2023&country=Espa%C3%B1a');
  await seed(page, 'albums-page');
  await expect(page.getByLabel('País')).toHaveValue('España');
  const last = page.locator('album-card h2 a').last();
  await last.scrollIntoViewIfNeeded();
  const catalogScroll = await page.evaluate(() => window.scrollY);
  await last.click();
  await seed(page, 'album-page');
  await page.goBack();
  await seed(page, 'albums-page');
  await expect(page.getByLabel('País')).toHaveValue('España');
  await expect
    .poll(() => page.evaluate(y => Math.abs(window.scrollY - y), catalogScroll))
    .toBeLessThan(5);
  await expect(
    page.getByRole('status').filter({ hasText: '10 álbumes' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(page.getByLabel('País')).toHaveValue('');
  await expect(page.getByLabel('Año')).toHaveValue('');
  await expect(
    page.getByRole('status').filter({ hasText: '11 álbumes' }),
  ).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});

test('shows the featured CTA early and gives the viewer the entire viewport', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await seed(page, 'home-page');
  await expect(
    page.getByRole('link', { name: 'Explorar este viaje' }),
  ).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('sprint-home.png') });
  await page.getByRole('link', { name: 'Explorar este viaje' }).click();
  await seed(page, 'album-page');
  await expect(
    page.getByRole('link', { name: 'Volver a álbumes' }),
  ).toBeVisible();
  await expect(page.getByText('Abril de 2023', { exact: true })).toBeVisible();
  const photo = page.getByRole('button', {
    name: 'Abrir fotografía 1: Monumento · Canadá',
  });
  await photo.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await photo.click();
  const viewer = page.locator('photo-viewer');
  await expect(viewer).toHaveAttribute('open');
  await expect(viewer.locator('img')).toHaveAttribute(
    'src',
    albums[0]!.photos['canada-0']!.urls.viewer,
  );
  const dimensions = await viewer.locator('img').evaluate(el => {
    const { width, height } = el.getBoundingClientRect();
    return {
      width,
      height,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      fit: getComputedStyle(el).objectFit,
    };
  });
  expect(dimensions.width).toBeCloseTo(dimensions.viewportWidth, 0);
  expect(dimensions.height).toBeCloseTo(dimensions.viewportHeight, 0);
  expect(dimensions.fit).toBe('contain');
  await page.screenshot({ path: testInfo.outputPath('sprint-horizontal.png') });
  await viewer.getByRole('button', { name: 'Fotografía siguiente' }).click();
  await expect(viewer).toContainText('2 / 20');
  await expect(viewer.locator('img')).toHaveAttribute(
    'src',
    albums[0]!.photos['canada-1']!.urls.viewer,
  );
  await page.screenshot({ path: testInfo.outputPath('sprint-vertical.png') });
  await viewer.getByRole('button', { name: 'Fotografía anterior' }).click();
  await expect(viewer).toContainText('1 / 20');
  await page.keyboard.press('Escape');
  await expect(viewer).not.toHaveAttribute('open');
  await expect(photo).toBeFocused();
  await expect
    .poll(() => page.evaluate(y => Math.abs(window.scrollY - y), before))
    .toBeLessThan(5);
});
