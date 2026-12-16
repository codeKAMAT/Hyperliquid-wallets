import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, signInAsDemo, test } from './fixtures';

/**
 * Automated WCAG 2.2 AA audit (axe-core) of every public page and every app page, in both colour
 * schemes. Automated rules catch roughly a third of real issues; the rest is covered by design
 * (focus rings, reduced motion, colour never the only cue) and by manual screen-reader passes.
 */
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const PUBLIC = [
  '/',
  '/features',
  '/trade',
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
  '/no-such-page',
];

const APP = [
  '',
  '/live',
  '/watchlists',
  '/discover',
  '/markets',
  '/markets/BTC',
  '/markets/xyz%3ANVDA',
  '/trade/BTC',
  '/trade/xyz%3ANVDA',
  '/portfolio',
  '/copy',
  '/learn',
  '/learn/liquidation',
  '/rewards',
  '/compare',
  '/wallets/0xecb63caa47c7c4e77f60f1ce858cf28dc2b82b00',
  '/alerts',
  '/alerts/rules',
  '/alerts/new',
  '/notifications',
  '/reports',
  '/settings/profile',
  '/settings/security',
  '/settings/notifications',
  '/settings/appearance',
  '/settings/workspace',
  '/settings/team',
  '/settings/billing',
  '/settings/plans',
  '/settings/integrations',
  '/settings/audit-log',
  '/settings/api-keys',
  '/settings/webhooks',
  '/settings/danger',
];

async function audit(page: Page) {
  // Live data keeps a socket open; wait for the HTTP fetches that fill the first paint.
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const report = violations.map((v) => `${v.id} [${v.impact}] ×${v.nodes.length}: ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n    ')}`);
  expect(report, 'WCAG 2.2 AA violations').toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`a11y · ${colorScheme}`, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' });

    for (const path of PUBLIC) {
      test(path, async ({ page }) => {
        await page.goto(path);
        await audit(page);
      });
    }

    for (const path of APP) {
      test(`/app${path}`, async ({ page }) => {
        await signInAsDemo(page);
        await page.goto(`/app${path}`);
        await audit(page);
      });
    }
  });
}
