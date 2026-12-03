// The nightly run against a real Home Assistant (ADR 0056): one Playwright project, `real-ha`, over test/real-ha/, signed in to the
// Home Assistant that `npm run real-ha -- start` seeded (its address and token are in .real-ha/state.json). Apart from
// playwright.config.ts on purpose: `npm run test:e2e` and the pull-request jobs never run it, it serves no harness and it records no baselines.
// Run: npm run real-ha -- start [stable|beta], then npm run test:real-ha, then npm run real-ha -- stop
import {defineConfig} from '@playwright/test';
import {VIEWPORTS} from './test/e2e/houses';

const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'test/real-ha',
  testMatch: '**/*.spec.ts',
  // a real Home Assistant answers in its own time, and its first page load builds the frontend's caches
  timeout: 90_000,
  expect: {timeout: 15_000},
  // one retry on the runner: a slow first load is not a broken panel, but a second failure is
  retries: CI ? 1 : 0,
  workers: 1,
  reporter: CI ? [['github'], ['html', {open: 'never'}]] : 'list',
  use: {
    timezoneId: 'America/Toronto',
    locale: 'en-CA',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{name: 'real-ha', use: {viewport: VIEWPORTS.tablet}}],
});
