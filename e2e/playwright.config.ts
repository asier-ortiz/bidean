import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the stack of compose.yaml + compose.e2e.yaml (`make e2e`), through Caddy as a visitor
 * would. E2E_BASE_URL points elsewhere; PW_CHANNEL=chrome uses the installed Chrome instead of
 * Playwright's own Chromium.
 */
const channel = process.env['PW_CHANNEL'];

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // The live test moves WireMock's scenario, which every page sees: one test at a time.
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI']
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'https://localhost:8443',
    // Caddy's local certificate authority, which the test browser does not know.
    ignoreHTTPSErrors: true,
    // The service worker would answer navigations from its cache and hide what the server does.
    serviceWorkers: 'block',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
  ],
});
