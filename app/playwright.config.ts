import { defineConfig } from '@playwright/test';

/**
 * E2E runs against the REAL stack: shoplab-api on :3000 (seeded) and this app on :4200.
 *
 *   1. In ../shoplab-api:  npm run seed && npm run start:dev
 *   2. Here:               npm run e2e        (starts `ng serve` itself, or reuses a running one)
 *
 * Uses the system Edge/Chrome (`channel`) so no browser download is needed.
 * Override with E2E_BROWSER=chrome, or run `npx playwright install chromium` and set E2E_BROWSER=chromium.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // tests share one database
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4200',
    channel: process.env['E2E_BROWSER'] === 'chromium' ? undefined : (process.env['E2E_BROWSER'] ?? 'msedge'),
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
