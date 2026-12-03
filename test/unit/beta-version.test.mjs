// scripts/beta-version.mjs: the beta workflow's pre-release version, checked against the releases and written into
// the checkout it builds
import {test, expect, beforeEach, afterEach} from 'vitest';
import {execFileSync, spawnSync} from 'node:child_process';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  betaVersion,
  checkBeta,
  prepareBeta,
  renameChangelogSection,
  setPackageVersion,
} from '../../scripts/beta-version.mjs';
import {changelogSection} from '../../scripts/changelog-section.mjs';
import {MANIFEST} from '../../scripts/sync-version.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));

const release = (tag_name, more = {}) => ({id: 1, tag_name, draft: false, prerelease: false, ...more});
const released = [[release('v3.0.0'), release('v2.24.0'), release('v3.1.0-beta.1', {prerelease: true})]];

test('the version is SemVer: <next>-beta.<n>', () => {
  expect(betaVersion('3.1.0', 1)).toBe('3.1.0-beta.1');
  expect(betaVersion('3.1.0', '12')).toBe('3.1.0-beta.12');
});

test('the number is a whole number from 1', () => {
  for (const n of [0, -1, 1.5, '01', 'two', '', undefined, '1; echo'])
    expect(() => betaVersion('3.1.0', n), String(n)).toThrow('whole number from 1');
});

test('a package.json that is not a plain x.y.z is refused', () => {
  expect(() => betaVersion('3.1.0-beta.1', 2)).toThrow('not a plain x.y.z');
  expect(() => betaVersion('3.1', 2)).toThrow('not a plain x.y.z');
});

test('a beta of the next version passes, over earlier betas of it', () => {
  expect(checkBeta('3.1.0', 2, released)).toStrictEqual({version: '3.1.0-beta.2', tag: 'v3.1.0-beta.2'});
});

test('a number already published is refused, but a draft of it is not (the workflow deletes it)', () => {
  expect(() => checkBeta('3.1.0', 1, released)).toThrow('v3.1.0-beta.1 is already published');
  const draft = [[...released[0], release('v3.1.0-beta.2', {prerelease: true, draft: true})]];
  expect(checkBeta('3.1.0', 2, draft).tag).toBe('v3.1.0-beta.2');
});

test('a ref with nothing new (its version is released) is refused', () => {
  expect(() => checkBeta('3.0.0', 1, released)).toThrow('v3.0.0 is already released');
});

test('a version below the latest stable release is refused, and a pre-release does not count as one', () => {
  expect(() => checkBeta('2.25.0', 1, released)).toThrow('2.25.0 is not above the released 3.0.0');
  // 4.0.0-beta.1 is out but 4.0.0 is not, so 3.2.0 is still above every stable release
  const withBeta = [[...released[0], release('v4.0.0-beta.1', {prerelease: true})]];
  expect(checkBeta('3.2.0', 1, withBeta).version).toBe('3.2.0-beta.1');
  // and a draft of a stable release does not count either
  const withDraft = [[...released[0], release('v3.5.0', {draft: true})]];
  expect(checkBeta('3.2.0', 1, withDraft).version).toBe('3.2.0-beta.1');
});

test('setPackageVersion changes the top-level version only, keeping the layout', () => {
  const text = '{\n  "name": "x",\n  "version": "3.1.0",\n  "devDependencies": {\n    "a": "1.0.0"\n  }\n}\n';
  expect(setPackageVersion(text, '3.1.0-beta.1')).toBe(text.replace('"3.1.0"', '"3.1.0-beta.1"'));
  expect(() => setPackageVersion('{"version": "3.1.0"}', '3.1.0-beta.1')).toThrow('package.json');
});

test('renameChangelogSection renames the exact heading of the next version', () => {
  const text = '# Changelog\n\n## 3.1.0\n\n- New.\n\n## 3.0.0\n\n- Old.\n';
  expect(renameChangelogSection(text, '3.1.0', '3.1.0-beta.1')).toBe(text.replace('## 3.1.0\n', '## 3.1.0-beta.1\n'));
  expect(() => renameChangelogSection('## 3.1.01\n', '3.1.0', '3.1.0-beta.1')).toThrow('no "## 3.1.0" heading');
  expect(() => renameChangelogSection('## 3a1b0\n', '3.1.0', '3.1.0-beta.1')).toThrow('no "## 3.1.0" heading');
});

let dir;
const put = (file, text) => writeFileSync(join(dir, file), text);
const read = file => readFileSync(join(dir, file), 'utf8');
const manifest = version => `{\n  "domain": "home_panel",\n  "version": "${version}"\n}\n`;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beta-version-'));
  mkdirSync(join(dir, 'examples'));
  mkdirSync(join(dir, 'custom_components/home_panel'), {recursive: true});
  mkdirSync(join(dir, '.changeset'));
  cpSync(join(repo, '.changeset/config.json'), join(dir, '.changeset/config.json'));
  cpSync(join(repo, '.changeset/changelog.cjs'), join(dir, '.changeset/changelog.cjs'));
  put('package.json', JSON.stringify({name: 'ha-home-panel', version: '3.0.0', private: true}, null, 2) + '\n');
  put(
    'package-lock.json',
    JSON.stringify({name: 'ha-home-panel', version: '3.0.0', packages: {'': {version: '3.0.0'}}}, null, 2) + '\n',
  );
  put('README.md', 'module_url: /local/home-panel/home-panel.js?v=3.0.0\n');
  put('examples/configuration.yaml', 'module_url: /local/home-panel/home-panel.js?v=3.0.0\n');
  put(MANIFEST, manifest('3.0.0'));
  put('CHANGELOG.md', '# Changelog\n\n## 3.0.0\n\n- Released line.\n');
  put('.changeset/a.md', "---\n'ha-home-panel': minor\n---\n\nRooms that are on show a small dot.\n");
});
afterEach(() => rmSync(dir, {recursive: true, force: true}));

// what the workflow's `npm run version-packages` starts with; its tidy-up is sync-version's, which prepareBeta runs too
function changesetVersion() {
  execFileSync(process.execPath, [join(repo, 'node_modules/@changesets/cli/bin.js'), 'version'], {
    cwd: dir,
    stdio: 'pipe',
  });
}

test('after changeset version, every version file says <next>-beta.<n> and the notes are the next section', () => {
  changesetVersion();
  expect(prepareBeta(dir, 2, released)).toStrictEqual({next: '3.1.0', version: '3.1.0-beta.2', tag: 'v3.1.0-beta.2'});

  expect(JSON.parse(read('package.json')).version).toBe('3.1.0-beta.2');
  expect(JSON.parse(read('package-lock.json')).packages[''].version).toBe('3.1.0-beta.2');
  expect(read(MANIFEST)).toBe(manifest('3.1.0-beta.2'));
  expect(read('README.md')).toBe('module_url: /local/home-panel/home-panel.js?v=3.1.0-beta.2\n');
  expect(read('examples/configuration.yaml')).toContain('?v=3.1.0-beta.2\n');
  const changelog = read('CHANGELOG.md');
  expect(changelogSection(changelog, '3.1.0-beta.2')).toBe('- Rooms that are on show a small dot.');
  expect(changelogSection(changelog, '3.1.0')).toBeNull();
  expect(changelogSection(changelog, '3.0.0')).toBe('- Released line.');
});

test('a refusal leaves the checkout as it was', () => {
  const files = ['package.json', 'package-lock.json', 'CHANGELOG.md', MANIFEST, 'README.md'];
  changesetVersion();
  const before = files.map(read);
  expect(() => prepareBeta(dir, 1, [[release('v3.1.0')]])).toThrow('already released');
  expect(() => prepareBeta(dir, 0, [])).toThrow('whole number');
  expect(files.map(read)).toStrictEqual(before);
  // a changelog without the next version's heading is found before anything is written
  put('CHANGELOG.md', '# Changelog\n');
  expect(() => prepareBeta(dir, 1, [])).toThrow('no "## 3.1.0" heading');
  expect(files.filter(f => f !== 'CHANGELOG.md').map(read)).toStrictEqual(before.filter((_, i) => i !== 2));
});

test('the command prints the version, or the reason on stderr and exits 1', () => {
  mkdirSync(join(dir, 'scripts'));
  for (const file of ['beta-version.mjs', 'sync-version.mjs', 'tag-releases.mjs'])
    cpSync(join(repo, 'scripts', file), join(dir, 'scripts', file));
  put('releases.json', JSON.stringify(released));
  const run = (...args) =>
    spawnSync(process.execPath, [join(dir, 'scripts/beta-version.mjs'), ...args], {encoding: 'utf8'});

  expect(run('1', join(dir, 'releases.json'))).toMatchObject({status: 1, stdout: ''});
  expect(run('1', join(dir, 'releases.json')).stderr).toContain('v3.0.0 is already released');
  expect(run('1').status).toBe(1);

  changesetVersion();
  expect(run('2', join(dir, 'releases.json'))).toMatchObject({status: 0, stdout: '3.1.0-beta.2\n'});
  expect(JSON.parse(read('package.json')).version).toBe('3.1.0-beta.2');
});
