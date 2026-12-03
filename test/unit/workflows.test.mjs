// Supply-chain rules for .github/workflows (docs/specs/05): every action is pinned to a commit with its version in a
// comment, and every workflow declares its permissions at the top level. Checked on the file text, as there is no
// YAML parser here, so only the forms the workflows use are supported: an unquoted `uses: owner/repo[/path]@<sha>`
// followed by a `# vX.Y.Z` comment, or `# YYYY.M.P` for Home Assistant's actions alone (calendar versions), or
// `# main` for HACS's action alone, which has published no release since 2022 (no docker:// references; ./ local
// actions are skipped), and a top-level `permissions:` that is `read-all`, `{}`, an inline `{contents: read}` map or
// a block of `name: read|write|none`.
// A failure names the workflow file, not its text.
import {test, expect} from 'vitest';
import {readdirSync, readFileSync} from 'node:fs';

const dir = new URL('../../.github/workflows/', import.meta.url);
const files = readdirSync(dir).filter(f => /\.ya?ml$/.test(f));
const read = f => readFileSync(new URL(f, dir), 'utf8');

// the value of every `uses:` line in a workflow (comment-only lines are skipped; local actions, ./, need no pin)
const usesOf = f =>
  read(f)
    .split('\n')
    .map(line => line.match(/^\s*(?:-\s+)?uses:\s*(.*?)\s*$/))
    .filter(Boolean)
    .map(m => m[1])
    .filter(v => !v.startsWith('./'));

const PINNED =
  /^(?:[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40} # v\d+\.\d+\.\d+|home-assistant\/actions\/[\w./-]+@[0-9a-f]{40} # \d{4}\.\d+\.\d+|hacs\/action@[0-9a-f]{40} # main)$/;
const PERMS =
  /^permissions:[ \t]*(?:read-all|\{\s*\}|\{[^}\n]*\}|(?:[ \t]*#.*)?\n(?: {2}[\w-]+: (?:read|write|none)(?: #.*)?\n)+)/m;

test('the release workflow checks the zip for the files the build makes: the entry, and the panel file with its map (ADR 0041)', () => {
  const release = read('release.yml');
  expect(release).toContain("grep -qx 'home-panel.js'");
  // dist/home-panel.js is one import of dist/main-[hash].js, which holds the panel and has the map: there is no home-panel.js.map
  expect(release).not.toContain('home-panel.js.map');
  expect(release).toMatch(/grep -Eqx '[^']*main-[^']*\\\.js' "\$RUNNER_TEMP\/zip\.txt"/);
  expect(release).toMatch(/grep -Eqx '[^']*main-[^']*\\\.js\\\.map' "\$RUNNER_TEMP\/zip\.txt"/);
});

test('the release attaches the integration beside the zip, from the same build, under the name hacs.json gives (ADR 0053)', () => {
  const release = read('release.yml');
  const hacs = JSON.parse(readFileSync(new URL('../../hacs.json', import.meta.url), 'utf8'));
  expect(hacs.zip_release).toBe(true);
  expect(hacs.filename).toMatch(/\.zip$/);
  expect(hacs.filename).not.toBe('home-panel.zip');
  expect(release).toContain(`FILENAME=$(node -p "require('./hacs.json').filename")`);
  expect(release).toContain('npm run integration:link');
  // the integration's files at the root of the zip, the compressed copies of the bundle in frontend/
  expect(release).toContain("grep -qx 'manifest.json'");
  expect(release).toContain("grep -qx 'frontend/home-panel.js'");
  expect(release).toContain(String.raw`grep -Eqx 'frontend/main-[A-Za-z0-9_-]+\.js\.(br|gz)'`);
  // one gh release create with both assets: one draft, both uploads, then the release and its tag
  expect(release.match(/^\s+gh release create/gm)).toHaveLength(1);
  expect(release).toMatch(/gh release create "v\$VERSION" home-panel\.zip "\$INTEGRATION"/);
  expect(release).toContain('INTEGRATION: ${{ steps.integration.outputs.filename }}');
});

test('there are workflows to check', () => {
  expect(files).toContain('ci.yml');
  expect(files).toContain('codeql.yml');
});

test('every action is pinned to a 40-character commit with a version comment', () => {
  let total = 0;
  for (const f of files) {
    for (const value of usesOf(f)) {
      total++;
      expect(PINNED.test(value), `${f}: ${value}`).toBe(true);
    }
  }
  expect(total).toBeGreaterThan(0);
});

test('a calendar-version or branch comment is accepted only for the actions that need it', () => {
  const sha = 'a'.repeat(40);
  expect(PINNED.test(`home-assistant/actions/hassfest@${sha} # 2026.11.0`)).toBe(true);
  expect(PINNED.test(`hacs/action@${sha} # main`)).toBe(true);
  expect(PINNED.test(`actions/checkout@${sha} # 2026.11.0`)).toBe(false);
  expect(PINNED.test(`actions/checkout@${sha} # main`)).toBe(false);
  expect(PINNED.test(`home-assistant/actions/hassfest@${sha} # main`)).toBe(false);
});

test('every workflow declares permissions at the top level', () => {
  for (const f of files) expect(PERMS.test(read(f)), `${f}: no top-level permissions`).toBe(true);
});

test('the CodeQL init and analyze steps are the same release', () => {
  const [init, analyze] = ['init', 'analyze'].map(step => {
    const m = read('codeql.yml').match(new RegExp(`github/codeql-action/${step}@([0-9a-f]{40}) # (v\\S+)`));
    expect(m, `codeql-action/${step} step`).not.toBeNull();
    return m.slice(1);
  });
  expect(analyze).toEqual(init);
});

test('the nightly run is scheduled and started by hand, never on a pull request, on stable and beta, and reports to one issue (ADR 0056)', () => {
  const nightly = read('nightly.yml');
  const on = nightly.match(/^on:\n((?: {2}.*\n|\s*\n)+)/m)?.[1] ?? '';
  expect(on).toMatch(/^ {2}schedule:\n {4}(?:#.*\n {4})*- cron: '[^']+'/m);
  expect(on).toMatch(/^ {2}workflow_dispatch:/m);
  expect(on).not.toMatch(/pull_request|push/);
  expect(nightly).toMatch(/^ {8}tag: \[stable, beta\]$/m);
  expect(nightly).toContain('npm run real-ha -- start "$TAG"');
  expect(nightly).toContain('npm run test:real-ha');
  // the issue: its title names the tag, it carries needs-triage and the run's link, and an open one is commented on
  expect(nightly).toContain('TITLE="Nightly: the panel fails on Home Assistant $TAG"');
  expect(nightly).toContain('--label needs-triage');
  expect(nightly).toContain(
    'RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}',
  );
  expect(nightly).toMatch(/gh issue comment "\$number"/);
  expect(nightly).not.toMatch(/gh issue close/);
  // the seeded token never leaves the runner
  expect(nightly).not.toMatch(/^\s+\.real-ha\/state\.json$/m);
});

test('the real Home Assistant tests are their own Playwright project, outside test:e2e (ADR 0056)', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  expect(pkg.scripts['test:real-ha']).toBe('playwright test --config=playwright.real-ha.config.ts');
  expect(pkg.scripts['test:e2e']).not.toMatch(/real-ha/);
  const config = readFileSync(new URL('../../playwright.real-ha.config.ts', import.meta.url), 'utf8');
  expect(config).toContain("testDir: 'test/real-ha'");
  expect(config).toContain("name: 'real-ha'");
  expect(config).not.toMatch(/toHaveScreenshot|snapshotPathTemplate/);
  const e2e = readFileSync(new URL('../../playwright.config.ts', import.meta.url), 'utf8');
  expect(e2e).toContain("testDir: 'test/e2e'");
});
