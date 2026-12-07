import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4179/source-art/';

export default defineConfig({
  testDir: './tests/pages',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  outputDir: 'test-results/pages',
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4179 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { GITHUB_ACTIONS: 'true' },
  },
});
