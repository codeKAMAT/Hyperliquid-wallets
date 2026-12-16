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

test.describe('trade, copy, learn and earn', () => {
  test.beforeEach(async ({ page }) => {
    await signInAsDemo(page);
  });

  test('a paper market order fills against the live book', async ({ page }) => {
    await page.goto('/app/trade/ETH');
    await page.getByLabel('Margin (USDC)').fill('100');
    await page.getByRole('button', { name: /^Long ETH \d+×$/ }).click();
    await expect(page.getByText(/Margin \$100\.00 · position \$/)).toBeVisible();
  });

  test('copying a leaderboard trader starts from their link', async ({ page }) => {
    await page.goto('/app/copy?leader=0x218a65e21eddeece7a9df38c6bbdd89f692b7da2');
    await page.getByLabel('Allocation (USDC)').fill('500');
    await page.getByRole('button', { name: 'Start copying' }).click();
    await expect(page.getByText('Mirrored positions are in your Portfolio.')).toBeVisible();
  });

  test('a lesson quiz explains the answer and completing moves on', async ({ page }) => {
    await page.goto('/app/learn/liquidation');
    await page.getByRole('radio', { name: /20× long/ }).click();
    await expect(page.getByText('Correct', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Complete and continue/ }).click();
    await expect(page).toHaveURL(/\/app\/learn\/sizing-and-stops$/);
    await page.goto('/app/learn');
    await expect(page.getByText(/1 of 14 lessons/)).toBeVisible();
  });

  test('a custom invite code is validated, then changes the link', async ({ page }) => {
    await page.goto('/app/rewards');
    await page.getByRole('button', { name: /Change code/ }).click();
    const code = page.getByLabel('Invite code');
    await code.fill('ab');
    await page.getByRole('button', { name: /Save code/ }).click();
    await expect(page.getByText('Use at least 3 characters.')).toBeVisible();
    await code.fill('desk-7');
    await page.getByRole('button', { name: /Save code/ }).click();
    await expect(page.getByRole('alert').getByText('Invite code updated')).toBeVisible();
    // The link card shows the new code (the toast repeats it, so pick the card's copy).
    await expect(page.getByText(/\/r\/desk-7$/).first()).toBeVisible();
    await expect(page.getByText('Custom code')).toBeVisible();
  });
});
