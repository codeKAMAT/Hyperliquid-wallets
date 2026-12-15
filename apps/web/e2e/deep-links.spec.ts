import { expect, signInAsDemo, test } from './fixtures';

const WALLET = '0xecb63caa47c7c4e77f60f1ce858cf28dc2b82b00';

test.describe('deep links survive sign-in', () => {
  for (const target of ['/markets/ETH', '/settings/billing', `/wallets/${WALLET}`]) {
    test(`a signed-out visit to ${target} returns there after sign-in`, async ({ page }) => {
      await page.goto(`/app${target}`);
      await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(target)}$`));
      await page.getByRole('button', { name: /^Continue as/ }).first().click();
      await expect(page).toHaveURL(new RegExp(`/app${target}$`));
    });
  }

  test('wallet addresses are canonicalised to lowercase', async ({ page }) => {
    await page.goto(`/app/wallets/${WALLET.replace(/[a-f]/g, (c) => c.toUpperCase()).replace('0X', '0x')}`);
    await page.getByRole('button', { name: /^Continue as/ }).first().click();
    await expect(page).toHaveURL(new RegExp(`/app/wallets/${WALLET}$`));
  });
});

test.describe('redirect safety', () => {
  for (const next of ['https://evil.example', '//evil.example/app', '/x/../../evil', '/sign-in']) {
    test(`next=${next} never leaves the app`, async ({ page, baseURL }) => {
      await signInAsDemo(page, `/sign-in?next=${encodeURIComponent(next)}`);
      const url = new URL(page.url());
      expect(url.origin).toBe(new URL(baseURL!).origin);
      expect(url.pathname).toBe('/app');
    });
  }
});
