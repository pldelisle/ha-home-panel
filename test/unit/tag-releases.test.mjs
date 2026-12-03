// scripts/tag-releases.mjs: which GitHub releases a tag has, for the stable and the beta release workflows
import {test, expect} from 'vitest';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {allReleases, releasesOfTag} from '../../scripts/tag-releases.mjs';

const script = fileURLToPath(new URL('../../scripts/tag-releases.mjs', import.meta.url));

const release = (id, tag_name, more = {}) => ({id, tag_name, draft: false, prerelease: false, ...more});

// two pages, as `gh api --paginate --slurp` writes them
const pages = [
  [
    release(30, 'v3.1.0-beta.2', {prerelease: true}),
    release(29, 'v3.1.0-beta.1', {prerelease: true}),
    release(28, 'v3.1.0-beta.10', {prerelease: true, draft: true}),
  ],
  [release(20, 'v3.0.0'), release(19, 'v3.0.0', {draft: true}), release(10, 'v2.24.0')],
];

test('the pages are read as one list, and a single page too', () => {
  expect(allReleases(pages).map(r => r.id)).toStrictEqual([30, 29, 28, 20, 19, 10]);
  expect(allReleases(pages[1]).map(r => r.id)).toStrictEqual([20, 19, 10]);
  expect(allReleases([])).toStrictEqual([]);
  expect(() => allReleases({message: 'Not Found'})).toThrow('not a JSON array');
});

test("a version's pre-releases do not count as that version released", () => {
  expect(releasesOfTag(pages, 'v3.1.0')).toStrictEqual([]);
  expect(releasesOfTag(pages, 'v3.1.0-beta.1')).toStrictEqual([{id: 29, draft: false}]);
});

test('only the exact tag counts: beta.1 is not beta.10', () => {
  expect(releasesOfTag(pages, 'v3.1.0-beta.10')).toStrictEqual([{id: 28, draft: true}]);
  expect(releasesOfTag(pages, 'v3.1.0-beta.1').map(r => r.id)).toStrictEqual([29]);
});

test('a published release and a draft of the same tag are both listed, the draft marked', () => {
  expect(releasesOfTag(pages, 'v3.0.0')).toStrictEqual([
    {id: 20, draft: false},
    {id: 19, draft: true},
  ]);
});

test('the command prints one "<id> <draft>" line per release of the tag, and nothing for an unreleased tag', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tag-releases-'));
  try {
    const file = join(dir, 'releases.json');
    writeFileSync(file, JSON.stringify(pages));
    const run = tag => spawnSync(process.execPath, [script, tag, file], {encoding: 'utf8'});
    expect(run('v3.0.0')).toMatchObject({status: 0, stdout: '20 false\n19 true\n'});
    expect(run('v3.1.0')).toMatchObject({status: 0, stdout: ''});
    expect(spawnSync(process.execPath, [script, 'v3.0.0'], {encoding: 'utf8'}).status).toBe(1);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
