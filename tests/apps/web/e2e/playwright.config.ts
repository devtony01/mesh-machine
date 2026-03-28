import { defineConfig } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://web:3002';
const apiURL = process.env.PLAYWRIGHT_API_URL ?? 'http://api:3001';

export default defineConfig({
  testDir: '/tests',
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer: {
    url: baseURL,
    reuseExistingServer: true,
  },
  metadata: {
    apiURL,
  },
  reporter: [['list']],
});
