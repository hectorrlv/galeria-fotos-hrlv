import { expect, test, type Page } from '@playwright/test';
import { editorialAlbums } from '../fixtures/editorial-albums.js';
import { publicAlbum } from '../../src/firebase/publication.js';
import type { Album } from '../../src/models/gallery.js';

const seedPublic = async (
  page: Page,
  component: string,
  albums = editorialAlbums.map(publicAlbum),
) => {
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

test('shows only populated Mexico collections, combines filters and restores the catalog', async ({
  page,
}, testInfo) => {
  await page.goto('/albumes');
  await seedPublic(page, 'albums-page');
  const component = page.locator('albums-page');
  const group = component.getByRole('group', { name: 'Colecciones de México' });
  await expect(group).toHaveCount(0);
  await component.getByLabel('País').selectOption('México');
  await expect(group).toBeVisible();
  await expect(component.locator('album-card')).toHaveCount(3);
  await group.getByRole('button', { name: 'Ciudad de México' }).click();
  await expect(
    group.getByRole('button', { name: 'Ciudad de México' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(component.locator('album-card h2')).toHaveText(
    'Paseo por CDMX · Demostración',
  );
  await expect(page).toHaveURL(/collection=cdmx/);
  await page.screenshot({
    path: testInfo.outputPath('colecciones-mexico.png'),
  });
  await component
    .getByRole('link', { name: 'Paseo por CDMX · Demostración' })
    .first()
    .click();
  await seedPublic(page, 'album-page');
  await page.goBack();
  await seedPublic(page, 'albums-page');
  await expect(
    group.getByRole('button', { name: 'Ciudad de México' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await seedPublic(page, 'albums-page');
  await expect(component.locator('album-card')).toHaveCount(1);
  await group.getByRole('button', { name: 'Viajes por México' }).click();
  await expect(component.locator('album-card h2')).toHaveText(
    'Puebla · Demostración',
  );
  await component.getByLabel('Tipo de paseo').selectOption('Paseo urbano');
  await expect(
    component.getByText('No hay álbumes para estos filtros'),
  ).toBeVisible();
  await component.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(group).toHaveCount(0);
  await expect(component.locator('album-card')).toHaveCount(5);
  expect(new URL(page.url()).search).toBe('');
  await seedPublic(
    page,
    'albums-page',
    editorialAlbums
      .filter(a => a.collection !== 'mexico-viajes')
      .map(publicAlbum),
  );
  await component.getByLabel('País').selectOption('México');
  await expect(
    group.getByRole('button', { name: 'Viajes por México' }),
  ).toHaveCount(0);
});

test('jumps to public places and keeps the full viewer order, photo identity and return focus', async ({
  page,
}, testInfo) => {
  await page.goto('/album/canada-demo');
  const album = structuredClone(editorialAlbums[0]!);
  album.photos['canada-demo-4']!.visible = false;
  album.sections!.hidden = {
    title: 'No publicar',
    startPhotoId: 'canada-demo-11',
    description: 'Privado',
  };
  album.photos['canada-demo-11']!.visible = false;
  await seedPublic(page, 'album-page', [publicAlbum(album)]);
  const component = page.locator('album-page');
  const nav = component.getByRole('navigation', { name: 'Lugares del álbum' });
  await expect(nav).toBeVisible();
  await expect(nav.getByText('No publicar')).toHaveCount(0);
  await expect(component.getByText('Privado')).toHaveCount(0);
  await nav.getByRole('link', { name: 'Toronto' }).click();
  const heading = component.locator('#lugar-toronto');
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(heading).toContainText('3 fotografías');
  await expect(page).toHaveURL(/#lugar-toronto$/);
  await page.goto('/album/canada-demo#lugar-montreal');
  await expect(component.locator('#lugar-montreal')).toBeFocused();
  await expect(component.locator('#lugar-montreal')).toBeInViewport();
  await nav.getByRole('link', { name: 'Toronto' }).click();
  await expect(heading).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('seccion-toronto.png') });
  const photo = component.getByRole('button', {
    name: 'Abrir fotografía 5: Escena de ejemplo 6',
  });
  await photo.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await expect(photo.locator('..').locator('photo-like')).toHaveJSProperty(
    'photoId',
    'canada-demo-5',
  );
  await photo.click();
  const viewer = component.locator('photo-viewer');
  await expect(viewer).toContainText('5 / 10');
  await viewer.getByRole('button', { name: 'Fotografía anterior' }).click();
  await expect(viewer).toContainText('4 / 10');
  await expect(viewer.locator('photo-like')).toHaveJSProperty(
    'photoId',
    'canada-demo-3',
  );
  await viewer.getByRole('button', { name: 'Fotografía siguiente' }).click();
  await page.keyboard.press('Escape');
  await expect(photo).toBeFocused();
  await expect
    .poll(() => page.evaluate(previous => Math.abs(scrollY - previous), y))
    .toBeLessThan(5);
  await page.goto('/album/francia-demo');
  await seedPublic(page, 'album-page');
  await expect(
    component.getByRole('navigation', { name: 'Lugares del álbum' }),
  ).toHaveCount(0);
  await expect(component.locator('button.photo')).toHaveCount(3);
});

test('editor can classify, edit section boundaries and descriptions and preview without reshuffling', async ({
  page,
}, testInfo) => {
  await page.goto('/admin');
  const admin = page.locator('admin-page');
  const draft: Album = {
    ...structuredClone(editorialAlbums[1]!),
    status: 'draft',
  };
  await admin.evaluate(async (element, draft) => {
    const target = element as HTMLElement &
      Record<string, unknown> & { updateComplete: Promise<unknown> };
    await target.updateComplete;
    target['draft'] = draft;
    target['albums'] = [draft];
    target['testSaved'] = null;
    target['repository'] = {
      saveAlbum: async (album: Album) => {
        target['testSaved'] = structuredClone(album);
        return structuredClone(album);
      },
    };
    target['render'] = () => [
      (target['renderMessages'] as () => unknown).call(target),
      (target['renderAlbumWorkspace'] as () => unknown).call(target),
    ];
    (target['requestUpdate'] as () => void).call(target);
    await target.updateComplete;
  }, draft);
  await admin.getByLabel('Colección en México').selectOption('mexico-viajes');
  const editor = admin.getByRole('region', { name: 'Secciones del álbum' });
  await editor.getByRole('button', { name: 'Agregar sección' }).click();
  const first = editor.getByRole('group', { name: 'Sección 1' });
  await first.getByLabel('Título de sección').fill('Centro histórico');
  await first
    .getByLabel('Relato de la sección (opcional)')
    .fill('Texto de prueba');
  await editor.getByRole('button', { name: 'Agregar sección' }).click();
  const second = editor.getByRole('group', { name: 'Sección 2' });
  await second.getByLabel('Título de sección').fill('Chapultepec');
  await second
    .getByRole('button', { name: 'Elegir inicio en mosaico' })
    .click();
  await expect(
    admin.getByRole('button', { name: /Elegir inicio en fotografía 1:/ }),
  ).toBeDisabled();
  await admin
    .getByRole('button', { name: /Elegir inicio en fotografía 3:/ })
    .click();
  await expect(second.getByLabel('Fotografía de inicio')).toHaveValue(
    'cdmx-demo-2',
  );
  await expect(editor.locator('.section-preview article')).toHaveCount(2);
  await expect(
    editor.locator('.section-preview article').first(),
  ).toContainText('2 fotos visibles');
  await expect(editor.locator('.section-preview article').last()).toContainText(
    '2 fotos visibles',
  );
  await expect(second.locator('option[value="cdmx-demo-0"]')).toBeDisabled();
  await editor.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('editor-secciones.png') });
  await admin.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(admin.getByText('Borrador guardado.')).toBeVisible();
  const saved = await admin.evaluate(
    el => (el as HTMLElement & Record<string, unknown>)['testSaved'] as Album,
  );
  expect(saved.collection).toBe('mexico-viajes');
  expect(saved.photoOrder).toEqual(draft.photoOrder);
  expect(Object.values(saved.sections!).map(s => s.title)).toEqual([
    'Centro histórico',
    'Chapultepec',
  ]);
  expect(Object.values(saved.sections!)[0]?.description).toBe(
    'Texto de prueba',
  );
  await first.getByRole('button', { name: 'Quitar sección' }).click();
  await expect(editor.locator('.section-editor')).toHaveCount(1);
});
