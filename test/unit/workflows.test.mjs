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
// the composite action that makes the two release assets, for release.yml and beta.yml
const packaging = readFileSync(new URL('../actions/package-release/action.yml', dir), 'utf8');
const PACKAGE_STEP = 'uses: ./.github/actions/package-release';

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

test('the packaging checks the zip for the files the build makes: the entry, and the panel file with its map (ADR 0041)', () => {
  expect(packaging).toContain('using: composite');
  expect(packaging).toContain("grep -qx 'home-panel.js'");
  // dist/home-panel.js is one import of dist/main-[hash].js, which holds the panel and has the map: there is no home-panel.js.map
  expect(packaging).not.toContain('home-panel.js.map');
  expect(packaging).toMatch(/grep -Eqx '[^']*main-[^']*\\\.js' "\$RUNNER_TEMP\/zip\.txt"/);
  expect(packaging).toMatch(/grep -Eqx '[^']*main-[^']*\\\.js\\\.map' "\$RUNNER_TEMP\/zip\.txt"/);
});

test('the packaging makes the integration beside the zip, from the same build, under the name hacs.json gives (ADR 0053)', () => {
  const hacs = JSON.parse(readFileSync(new URL('../../hacs.json', import.meta.url), 'utf8'));
  expect(hacs.zip_release).toBe(true);
  expect(hacs.filename).toMatch(/\.zip$/);
  expect(hacs.filename).not.toBe('home-panel.zip');
  expect(packaging).toContain(`FILENAME=$(node -p "require('./hacs.json').filename")`);
  expect(packaging).toContain('npm run integration:link');
  // the integration's files at the root of the zip, the compressed copies of the bundle in frontend/
  expect(packaging).toContain("grep -qx 'manifest.json'");
  expect(packaging).toContain("grep -qx 'frontend/home-panel.js'");
  expect(packaging).toContain(String.raw`grep -Eqx 'frontend/main-[A-Za-z0-9_-]+\.js\.(br|gz)'`);
  // the manifest inside the zip carries the version being released, a beta's included
  expect(packaging).toContain('unzip -p "$FILENAME" manifest.json');
  expect(packaging).toContain('value: ${{ steps.integration.outputs.filename }}');
});

test('the release and the beta workflows package with that action and attach both assets in one gh release create', () => {
  for (const f of ['release.yml', 'beta.yml']) {
    const text = read(f);
    expect(text.split(PACKAGE_STEP), f).toHaveLength(2);
    // the step that packages is the one whose output names the integration zip
    expect(text, f).toMatch(new RegExp(`id: integration\\n(?:.*\\n)?\\s+${PACKAGE_STEP.replaceAll('.', '\\.')}`));
    // one gh release create with both assets: one draft, both uploads, then the release and its tag
    expect(text.match(/^\s+gh release create/gm), f).toHaveLength(1);
    expect(text, f).toMatch(/gh release create "(?:v\$VERSION|\$TAG)" home-panel\.zip "\$INTEGRATION"/);
    expect(text, f).toContain('INTEGRATION: ${{ steps.integration.outputs.filename }}');
    // and both ask scripts/tag-releases.mjs which releases a tag has, so a beta tag is never its version released
    expect(text, f).toContain('gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/releases"');
    expect(text, f).toContain('node scripts/tag-releases.mjs "$TAG"');
  }
});

test('the beta workflow is started by hand, publishes a pre-release and changes nothing on main', () => {
  const beta = read('beta.yml');
  expect(beta).toMatch(/^on:\n {2}workflow_dispatch:\n/m);
  expect(beta).not.toMatch(/^ {2}(push|pull_request|schedule|release):/m);
  expect(beta).toMatch(/gh release create "\$TAG" [^\n]*\\\n\s+--notes-file notes\.md --prerelease --latest=false/);
  expect(beta).toContain('VERSION=$(node scripts/beta-version.mjs "$NUMBER" "$RUNNER_TEMP/releases.json")');
  expect(beta).toContain('run: npm run version-packages');
  expect(beta).toContain('persist-credentials: false');
  for (const forbidden of ['git push', 'git commit', 'git tag', 'changesets/action'])
    expect(beta, forbidden).not.toContain(forbidden);
  // the inputs reach a script through env only
  expect(beta.match(/\$\{\{ inputs\.\w+ \}\}/g)).toStrictEqual([
    '${{ inputs.ref }}',
    '${{ inputs.number }}',
    '${{ inputs.ref }}',
  ]);
  expect(beta).toMatch(/ref: \$\{\{ inputs\.ref \}\}\n/);
  expect(beta).toMatch(/NUMBER: \$\{\{ inputs\.number \}\}\n/);
  expect(beta).toMatch(/REF: \$\{\{ inputs\.ref \}\}\n/);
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
