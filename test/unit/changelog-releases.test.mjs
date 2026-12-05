// scripts/changelog-section.mjs and scripts/lib/changelog-releases.mjs: the last releases of CHANGELOG.md as data for the What's new sheet (spec 42, Install 16)
import {test, expect} from 'vitest';
import {fileURLToPath} from 'node:url';
import {changelogReleases, sectionLines} from '../../scripts/changelog-section.mjs';
import {changelogReleasesPlugin, releasesModule, RELEASES_MODULE} from '../../scripts/lib/changelog-releases.mjs';

const made = `# Changelog

## 2.3.0

- The kettle has a tile. Tap it to see **today's** boils, and \`kettle: false\` hides it.
- Lights remember [their last scene](https://example.test/scenes) now.

## 2.2.1

- Nothing changes on screen.

## 2.2.0 (unreleased)

- A long line that the file
  wraps in two.

  A second paragraph of the same bullet.

### A heading inside the section

- A last line.

## Not a version

- Skipped.

## 2.1.0

## 2.0.0

- The oldest line.

## 1.9.0

- Beyond the five.
`;

test('the last releases, newest first, each with its sentences', () => {
  expect(changelogReleases(made, 3)).toEqual([
    {
      version: '2.3.0',
      lines: [
        "The kettle has a tile. Tap it to see today's boils, and kettle: false hides it.",
        'Lights remember their last scene now.',
      ],
    },
    {version: '2.2.1', lines: ['Nothing changes on screen.']},
    {
      version: '2.2.0',
      lines: ['A long line that the file wraps in two.', 'A second paragraph of the same bullet.', 'A last line.'],
    },
  ]);
});

test('a heading that is no version and a release with no text are skipped, and the count is the most it keeps', () => {
  expect(changelogReleases(made, 5).map(r => r.version)).toEqual(['2.3.0', '2.2.1', '2.2.0', '2.0.0', '1.9.0']);
  expect(changelogReleases(made, 4).map(r => r.version)).toEqual(['2.3.0', '2.2.1', '2.2.0', '2.0.0']);
  expect(changelogReleases(made).map(r => r.version)).toHaveLength(5);
});

test('a changelog with no release gives none, and a version that heads two sections is kept once', () => {
  expect(changelogReleases('# Changelog\n')).toEqual([]);
  expect(changelogReleases('## 1.0.0\n\n- One.\n\n## 1.0.0\n\n- Two.\n')).toEqual([
    {version: '1.0.0', lines: ['One.']},
  ]);
});

test('a section is read paragraph by paragraph, with `*` bullets and Windows line ends', () => {
  expect(sectionLines('* One\r\n* Two\r\n  goes on')).toEqual(['One', 'Two goes on']);
  expect(sectionLines('')).toEqual([]);
});

test('the module is the data, as one default export, and the plugin serves it by its id from the file', () => {
  const source = releasesModule(made, 2);
  expect(source.startsWith('export default [')).toBe(true);
  expect(JSON.parse(source.slice('export default '.length).replace(/;\n$/, '')).map(r => r.version)).toEqual([
    '2.3.0',
    '2.2.1',
  ]);

  const file = fileURLToPath(new URL('../../CHANGELOG.md', import.meta.url));
  const plugin = changelogReleasesPlugin(file);
  expect(plugin.resolveId('./other.ts')).toBeNull();
  const id = plugin.resolveId(RELEASES_MODULE);
  expect(id).toBe(`\0${RELEASES_MODULE}`);
  const watched = [];
  expect(plugin.load.call({addWatchFile: f => watched.push(f)}, 'something-else')).toBeNull();
  const loaded = plugin.load.call({addWatchFile: f => watched.push(f)}, id);
  expect(watched).toEqual([file]);
  // the repository's own changelog: five releases, each with text, the newest first
  const releases = JSON.parse(loaded.slice('export default '.length).replace(/;\n$/, ''));
  expect(releases).toHaveLength(5);
  expect(releases[0].version).toMatch(/^\d+\.\d+\.\d+/);
  for (const release of releases) expect(release.lines.length, release.version).toBeGreaterThan(0);
  // a build with no watch hook (a plain call) still loads
  expect(plugin.load.call({}, id)).toBe(loaded);
});
