import { defineConfig, devices } from '@playwright/test';

const isLocal = process.env.E2E_LOCAL === '1';
const baseURL = process.env.E2E_BASE_URL || (isLocal
  ? 'http://localhost:5173'
  : 'https://directionsoleil.fr/app');

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: {
    timeout: 30_000,
  },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'en-US',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: isLocal && !process.env.E2E_BASE_URL ? [
    {
      command: 'npm install && npm start',
      cwd: '../mock-api',
      url: 'http://localhost:7071/api/health',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'VITE_API_URL=/api npm run dev',
      cwd: '../app',
      url: 'http://localhost:5173/app/',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ] : undefined,
});
