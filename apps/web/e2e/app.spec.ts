import { expect, openPalette, signInAsDemo, test } from './fixtures';

test.describe('signed-in app', () => {
  test.beforeEach(async ({ page }) => {
    await signInAsDemo(page);
  });

  test('⌘K finds a page and Enter opens it', async ({ page }) => {
    const search = await openPalette(page);
    await search.fill('markets');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/app\/markets$/);
    await expect(search).toBeHidden();
  });

  test('Escape closes the palette without navigating', async ({ page }) => {
    const search = await openPalette(page);
    await page.keyboard.press('Escape');
    await expect(search).toBeHidden();
    await expect(page).toHaveURL(/\/app$/);
  });

  test('the alert builder validates the threshold and saves a rule', async ({ page }) => {
    await page.goto('/app/alerts/new');
    const next = page.getByRole('button', { name: 'Continue', exact: true });
    await next.click();
    await next.click();

    const amount = page.getByLabel('Minimum trade size (USD)');
    await amount.fill('abc');
    await amount.blur();
    await expect(page.getByText('Use digits only, e.g. 10000 or 2500.50.')).toBeVisible();
    await expect(next).toBeDisabled();

    await amount.fill('250000');
    await expect(page.getByText('Looks good')).toBeVisible();
    await next.click();
    await page.getByRole('button', { name: 'Create rule' }).click();
    await expect(page.getByText(/Rule saved for \d+ wallets?/)).toBeVisible();
  });

  test('settings sections are reachable from the settings nav', async ({ page }) => {
    await page.goto('/app/settings');
    await expect(page).toHaveURL(/\/app\/settings\/profile$/);
    for (const section of ['Security', 'Billing', 'API keys', 'Audit log']) {
      await page.getByRole('link', { name: section, exact: true }).click();
      await expect(page.getByRole('heading', { name: section, exact: true }).first()).toBeVisible();
    }
  });

  test('an unknown in-app route renders the branded 404', async ({ page }) => {
    await page.goto('/app/definitely-not-a-page');
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible();
    // Rendered inside the shell: the sidebar stays, and the actions point back into the app.
    await expect(page.getByRole('link', { name: 'Markets', exact: true }).first()).toBeVisible();
    await page.getByRole('link', { name: 'Go to dashboard' }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test('signing out returns to sign-in and gates the app again', async ({ page }) => {
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto('/app/alerts');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Falerts/);
  });

  test('telemetry modal opens from the topbar Live pill', async ({ page }) => {
    await page.getByRole('button', { name: /stream telemetry/ }).click();
    await expect(page.getByRole('dialog', { name: 'Stream & API telemetry' })).toBeVisible();
    await expect(page.getByText('Shared REST rate limiter')).toBeVisible();
  });

  test('market alert CTA pre-fills the market scope in the rule builder', async ({ page }) => {
    await page.goto('/app/markets/BTC');
    await page.getByRole('link', { name: 'Alert on this market' }).click();
    await expect(page).toHaveURL(/\/app\/alerts\/new\?coin=BTC/);
    await expect(page.getByText(/single BTC trade/)).toBeVisible();
  });
});
