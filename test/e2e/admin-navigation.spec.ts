import { expect, test } from '@playwright/test';

test('loads a separate document across the admin boundary', async ({
  page,
}) => {
  await page.goto('/admin');
  await expect(page.locator('admin-page')).toBeVisible();

  const markDocument = () =>
    page.evaluate(() => {
      document.body.dataset.navigationMarker = 'previous-document';
    });
  const expectNewDocument = () =>
    expect(page.locator('body')).not.toHaveAttribute(
      'data-navigation-marker',
      'previous-document',
    );

  await markDocument();
  await page.getByRole('link', { name: 'Galería HRLV' }).click();
  await expect(page.locator('home-page')).toBeVisible();
  await expectNewDocument();

  await markDocument();
  await page.evaluate(() => {
    const link = document.createElement('a');
    link.href = '/admin';
    link.textContent = 'Abrir estudio';
    document.body.append(link);
  });
  await page.getByRole('link', { name: 'Abrir estudio' }).click();
  await expect(page.locator('admin-page')).toBeVisible();
  await expectNewDocument();

  await page.goBack();
  await expect(page.locator('home-page')).toBeVisible();
  await page.goForward();
  await expect(page.locator('admin-page')).toBeVisible();
});
