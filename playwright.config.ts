// End-to-end tests: the built panel in Chromium and WebKit against the made-up house (test/e2e/harness.html), on a tablet and a phone.
// Run: npm run test:e2e   (one file: npm run test:e2e -- test/e2e/tabs.spec.ts)
import {defineConfig} from '@playwright/test';
import {VIEWPORTS} from './test/e2e/houses';

const CI = !!process.env.CI;
// parallel worktrees each set their own E2E_PORT, so one run never reuses another's server
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '**/*.spec.ts',
  // one set of baselines for everyone: no platform or browser in the name, because they are recorded in the Playwright image (Docker or `container`) only
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  expect: {toHaveScreenshot: {threshold: 0, maxDiffPixels: 0, animations: 'disabled', caret: 'hide'}},
  // each test is its own unit of work, so the four CI shards get the same number of tests rather than whole files (one file, a11y,
  // took 14 minutes, and the shards ran 16 to 52 minutes); tests within a file never depended on order (no beforeAll, no serial)
  fullyParallel: true,
  retries: CI ? 2 : 0,
  // three of the runner's four vCPUs run tests; the fourth is left to the web server and the runner itself
  workers: CI ? 3 : undefined,
  reporter: CI ? [['github'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    deviceScaleFactor: 1,
    timezoneId: 'America/Toronto',
    locale: 'en-CA',
    reducedMotion: 'reduce',
    // a trace only for a retry: recording one for every test cost about a third of the run's CPU, and a failure is retried on CI anyway
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: 'node test/e2e/server.mjs',
    env: {PORT: String(PORT)},
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !CI,
  },
  projects: [
    {name: 'tablet', testIgnore: '**/visual/**', use: {viewport: VIEWPORTS.tablet}},
    {name: 'phone', testIgnore: '**/visual/**', use: {viewport: VIEWPORTS.phone}},
    // the same behaviour suites in WebKit (ADR 0066); the tests that fail there are in test/e2e/quarantine.ts, each with its issue
    {name: 'tablet-webkit', testIgnore: '**/visual/**', use: {browserName: 'webkit', viewport: VIEWPORTS.tablet}},
    {name: 'phone-webkit', testIgnore: '**/visual/**', use: {browserName: 'webkit', viewport: VIEWPORTS.phone}},
    // the specs under visual/ set their own viewport per describe (the baseline names carry it); no retries, so a flaky frame shows
    // and Chromium without partial raster: a tile repainted only in part kept stale pixels from an earlier frame (#485, #505, ADR 0004).
    // Nor in low-end device mode, which Chromium turns on by itself on a machine with 2 GB of memory or less: its compositor then
    // rasterizes a layer of its own (the Automations flow's `.augraph`) differently, so a baseline recorded in a 2 GB Linux VM
    // (Colima's default) never matched the 16 GB CI runner, by 4155 pixels of the flow's text and outlines in every run.
    // Nor with animations on the compositor's thread: a Material sheet's fade (opacity, run there) ended at times with its last tick,
    // 98 or 99%, left on screen after the animation had finished and the page said opacity 1, the page behind faintly through the sheet
    // in a shot that stayed so (`material-sheet-tablet-light-en`, on main as on #1087's branch, about one run in six of each sheet shot
    // locally). Run on the main thread, the fade's end is what is painted, and every other shot is the same to the pixel.
    {
      name: 'visual',
      testMatch: '**/visual/*.spec.ts',
      retries: 0,
      timeout: 120_000,
      use: {
        viewport: VIEWPORTS.tablet,
        launchOptions: {
          args: ['--disable-partial-raster', '--disable-low-end-device-mode', '--disable-threaded-animation'],
        },
      },
    },
    // the tabs matrix again in WebKit, in a folder of its own; recorded in the Playwright image only, like the Chromium baselines (ADR 0004, ADR 0066).
    // A project of its own, so it does not inherit the Chromium launch flags above; the top-level template and the `visual` project do not change, and the
    // exact match (`threshold: 0, maxDiffPixels: 0`) is the top-level default: no tolerance here either. A shot that cannot hold it is left out (UNSTABLE_SHOTS).
    {
      name: 'visual-webkit',
      testMatch: '**/visual/tabs.spec.ts',
      retries: 0,
      timeout: 120_000,
      snapshotPathTemplate: '{testDir}/__screenshots__/webkit/{testFilePath}/{arg}{ext}',
      use: {browserName: 'webkit', viewport: VIEWPORTS.tablet},
    },
  ],
});
