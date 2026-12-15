import { expect, test } from './fixtures';

test.describe('sign-up to first dashboard', () => {
  test('validates inline, verifies email and onboards into a configured workspace', async ({ page }) => {
    await page.goto('/sign-up');

    // Empty submit: every problem is listed next to its field and nothing navigates.
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Tell us your name.')).toBeVisible();
    await expect(page.getByText('Please accept to continue.')).toBeVisible();
    await expect(page).toHaveURL(/\/sign-up$/);

    // A weak password is flagged when the field loses focus, not on every keystroke.
    const password = page.getByLabel('Password', { exact: true });
    await password.fill('abc');
    await password.blur();
    await expect(page.getByText(/Use at least 10 characters/)).toBeVisible();

    await page.getByLabel('Full name').fill('Ada Lovelace');
    await page.getByLabel('Work email').fill('ada@example.com');
    await page.getByLabel('Workspace name').fill('Analytical Engines');
    await password.fill('correct-horse-battery-9');
    await page.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();

    // Email loop: the address is echoed back and resend is rate limited.
    await expect(page).toHaveURL(/\/check-email\?/);
    await expect(page.getByText('ada@example.com')).toBeVisible();
    await expect(page.getByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Open verification link (demo)' }).click();

    await expect(page.getByText('Email verified')).toBeVisible();
    await page.getByRole('button', { name: 'Set up my workspace' }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    // Step 1: a workspace needs a name before Continue is enabled.
    const name = page.getByLabel('Workspace name');
    const next = page.getByRole('button', { name: 'Continue', exact: true });
    await name.fill('');
    await expect(next).toBeDisabled();
    await name.fill('Analytical Engines');
    await next.click();

    // Step 2: the live desk is preselected, so the user can keep going.
    await expect(page.getByText(/\d+ selected/)).toBeVisible();
    await next.click();
    await next.click();
    await page.getByRole('button', { name: 'Finish setup' }).click();

    await expect(page).toHaveURL(/\/app$/);
    await page.goto('/app/settings/workspace');
    await expect(page.getByLabel('Workspace name')).toHaveValue('Analytical Engines');
  });
});
