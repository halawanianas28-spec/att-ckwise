import { defineConfig } from '@playwright/test';

// Arabic translation audit: walks every screen with the full ATT&CK + D3FEND data and fails on untranslated English.
// Run: npm run build && npx playwright test -c playwright.audit.config.ts
export default defineConfig({
  testDir: './e2e',
  testMatch: ['arabic-audit.spec.ts', 'risk-calculation.spec.ts', 'planner.spec.ts'],
  outputDir: './test-results',
  workers: 1,
  timeout: 300_000,
  use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:4175', viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'node e2e/static-server.mjs .output/public 4175',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: true,
  },
});
