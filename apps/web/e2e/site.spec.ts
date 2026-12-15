import { expect, test } from './fixtures';

/** Every public page renders a heading and throws nothing, on desktop and on a phone. */
const PAGES = [
  '/',
  '/features',
  '/pricing',
  '/changelog',
  '/blog',
  '/blog/one-socket-five-wallets',
  '/docs',
  '/docs/alerts',
  '/legal/privacy',
  '/about',
  '/careers',
  '/contact',
  '/security',
  '/status',
  '/design-system',
  '/case-study',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
];

test.describe('public pages', () => {
  for (const path of PAGES) {
    test(`${path} renders`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.getByRole('heading').first()).toBeVisible();
      await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toHaveCount(0);
    });
  }

  test('the landing page leads to sign-up', async ({ page, isMobile }) => {
    await page.goto('/');
    const cta = page.getByRole('link', { name: 'Start free', exact: true });
    if (isMobile) {
      // The phone header folds its actions into a menu sheet, rendered last in the document.
      await page.getByRole('button', { name: /menu/i }).click();
      await cta.last().click();
    } else {
      await cta.first().click();
    }
    await expect(page).toHaveURL(/\/sign-up$/);
  });

  test('an unknown public URL renders the branded 404', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Home page' })).toBeVisible();
  });
});
