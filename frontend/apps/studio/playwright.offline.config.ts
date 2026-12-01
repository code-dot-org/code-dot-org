import {defineConfig, devices} from 'playwright/test';

const baseURL = 'http://localhost:3036';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'offline.spec.ts',
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'VITE_API_MODE=msw yarn dev --port 3036',
    url: `${baseURL}/frontend-studio/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
