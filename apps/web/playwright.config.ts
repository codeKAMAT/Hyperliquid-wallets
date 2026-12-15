import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end journeys against the production web build (`npm run build` → `dist/`), served the
 * way Vercel serves it: a static SPA with history fallback. Market and wallet data is live from
 * Hyperliquid, so assertions check structure and behaviour, never specific numbers.
 *
 * Locally the suite drives the installed Chrome (no browser download); CI installs Chromium.
 */
const PORT = Number(process.env.E2E_PORT ?? 4173);
const CI = !!process.env.CI;
const channel = CI ? undefined : 'chrome';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  // Live third-party data and a public WebSocket: one retry in CI absorbs network blips,
  // a second failure is a real failure.
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, channel } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel }, testMatch: /(site|signup)\.spec\.ts/ },
  ],
  webServer: {
    command: `npx serve dist --single -l ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 60_000,
  },
});
