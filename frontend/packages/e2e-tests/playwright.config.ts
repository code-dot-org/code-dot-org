import {defineConfig, devices} from '@playwright/test';

import {visualProjects} from '@code-dot-org/playwright-support/visual';

// Set by each automated lane's entry point (rake task); unset = local.
const provider = process.env.PLAYWRIGHT_PROVIDER; // 'drone' | 'dtt' | undefined
const isAutomated = !!provider;
const htmlReport = {outputFolder: 'playwright-report', open: 'never'} as const;
const baseURL = process.env.TARGET_URL ?? 'https://test-studio.code.org';

// Internal deployments sit behind a Basic Auth gate at CloudFront. Scoping the
// credential to the target origin keeps it off every other host.
const {EDGE_AUTH_USERNAME, EDGE_AUTH_PASSWORD} = process.env;
const httpCredentials =
  EDGE_AUTH_USERNAME && EDGE_AUTH_PASSWORD
    ? {
        username: EDGE_AUTH_USERNAME,
        password: EDGE_AUTH_PASSWORD,
        origin: new URL(baseURL).origin,
      }
    : undefined;

// @visual tests run only under the visual-* projects (see visualProjects below).
// @no_ci tests need backends Drone's freshly-built instance lacks (e.g. Javabuilder,
// LLM APIs), so skip them there too. Mirrors the Cucumber --ci skip.
const functionalGrepInvert: RegExp[] = [/@visual/];
if (provider === 'drone') {
  functionalGrepInvert.push(/@no_ci/);
}

/**
 * Playwright config for the e2e-tests suite.
 *
 * Target host defaults to https://test-studio.code.org (always-on test env); set
 * TARGET_URL to point at another deployment — e.g. a PR's adhoc — so a PR run
 * exercises that PR's code rather than the static test env. No webServer block.
 * Chromium, Firefox and WebKit all run unless `--project=...` narrows the set;
 * the visual-* lanes exist only when VISUAL_PROVIDER is set.
 * Sharding is CLI-only: pass `--shard=$i/$n`.
 *
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isAutomated,
  // retry in automated lanes so a flake can't pass one lane and fail another.
  retries: isAutomated ? 2 : 0,
  reporter: isAutomated
    ? [
        ['list'],
        ['html', htmlReport],
        ['json', {outputFile: 'test-results/results.json'}],
      ]
    : 'list',
  timeout: 90_000,
  expect: {timeout: 15_000},
  use: {
    baseURL,
    httpCredentials,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {...devices['Desktop Chrome']},
      grepInvert: functionalGrepInvert,
    },
    {
      name: 'firefox',
      use: {...devices['Desktop Firefox']},
      grepInvert: functionalGrepInvert,
    },
    {
      name: 'webkit',
      use: {...devices['Desktop Safari']},
      grepInvert: functionalGrepInvert,
    },
    // Applitools/native-screenshot lane for @visual tests; [] unless VISUAL_PROVIDER is set.
    // The @no_ci skip applies to this lane too — visualProjects() only sets
    // grep, so Drone must exclude deployed-env-only visual tests itself.
    ...visualProjects().map(project =>
      provider === 'drone' ? {...project, grepInvert: /@no_ci/} : project,
    ),
  ],
});
