import { test as base, expect, type Page } from '@playwright/test';

/** Network noise that is not an app defect: rate limits and aborted requests on live data. */
const IGNORED = [/Failed to load resource/, /net::ERR_/, /status of 429/];

/**
 * Every test fails if the page throws or logs `console.error`, so a journey that "works" while
 * spewing errors does not pass. Vercel's analytics script only exists on Vercel, so it is stubbed.
 */
export const test = base.extend<{ runtimeErrors: string[] }>({
  runtimeErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      await page.route('**/_vercel/**', (route) => route.fulfill({ status: 204, body: '' }));
      page.on('pageerror', (e) => {
        if (!IGNORED.some((r) => r.test(e.message))) errors.push(`pageerror: ${e.message}`);
      });
      page.on('console', (m) => {
        if (m.type() === 'error' && !IGNORED.some((r) => r.test(m.text()))) errors.push(`console.error: ${m.text()}`);
      });
      await use(errors);
      expect(errors, 'uncaught errors or console.error during the test').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Signs in with the first demo profile, which is already onboarded. */
export async function signInAsDemo(page: Page, path = '/sign-in') {
  await page.goto(path);
  await page.getByRole('button', { name: /^Continue as/ }).first().click();
  await expect(page).toHaveURL(/\/app(\/|$|\?)/);
}

/** Opens the command palette the way a user would, on any OS. */
export async function openPalette(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  const search = page.getByRole('textbox', { name: 'Search', exact: true });
  await expect(search).toBeFocused();
  return search;
}
