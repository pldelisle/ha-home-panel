// What's new's pure rules (spec 42, Install 16): which releases a person has not seen, and the running release for Settings.
import {describe, expect, test} from 'vitest';
import {compareVersions, isVersion, newsFor, releaseFor, updatedSince, type Release} from '../../src/core/whats-new.ts';

const release = (version: string): Release => ({version, lines: [`What ${version} did.`]});
const RELEASES = ['3.3.0', '3.2.0', '3.1.0', '3.0.1', '3.0.0'].map(release);
const versions = (rs: Release[]) => rs.map(r => r.version);

describe('newsFor', () => {
  test('the releases newer than the one seen, newest first', () => {
    expect(versions(newsFor('3.2.0', '3.3.0', RELEASES))).toEqual(['3.3.0']);
    expect(versions(newsFor('3.0.1', '3.3.0', RELEASES))).toEqual(['3.3.0', '3.2.0', '3.1.0']);
  });

  test('at most three, the newest', () => {
    expect(versions(newsFor('3.0.0', '3.3.0', RELEASES))).toEqual(['3.3.0', '3.2.0', '3.1.0']);
  });

  test('nothing for a first visit, which only records the version', () => {
    expect(newsFor('', '3.3.0', RELEASES)).toEqual([]);
    expect(newsFor(null, '3.3.0', RELEASES)).toEqual([]);
    expect(newsFor(undefined, '3.3.0', RELEASES)).toEqual([]);
    expect(newsFor('not a version', '3.3.0', RELEASES)).toEqual([]);
  });

  test('nothing when the version seen is the running one, or a newer one', () => {
    expect(newsFor('3.3.0', '3.3.0', RELEASES)).toEqual([]);
    expect(newsFor('3.4.0', '3.3.0', RELEASES)).toEqual([]);
  });

  test('the changelog in any order, and a release that is no version, are read as they should be', () => {
    expect(
      versions(newsFor('3.0.1', '3.3.0', [release('3.1.0'), release('x'), release('3.3.0'), release('3.2.0')])),
    ).toEqual(['3.3.0', '3.2.0', '3.1.0']);
    expect(newsFor('3.2.0', '3.3.0', [])).toEqual([]);
  });

  test('versions compare by number, not by letters', () => {
    expect(versions(newsFor('3.9.0', '3.10.0', [release('3.10.0'), release('3.9.0')]))).toEqual(['3.10.0']);
  });
});

describe('releaseFor', () => {
  test('the running release', () => {
    expect(versions(releaseFor('3.2.0', RELEASES))).toEqual(['3.2.0']);
  });

  test('the newest when the running version is not in the changelog yet', () => {
    expect(versions(releaseFor('3.4.0-beta.1', RELEASES))).toEqual(['3.3.0']);
    expect(versions(releaseFor('3.4.0', [release('3.1.0'), release('3.3.0'), release('x')]))).toEqual(['3.3.0']);
  });

  test('none when the changelog has none', () => {
    expect(releaseFor('3.3.0', [])).toEqual([]);
    expect(releaseFor('3.3.0', [release('x')])).toEqual([]);
  });
});

describe('versions', () => {
  test('what counts as one', () => {
    for (const v of ['3.3.0', '10.0.12', '3.4.0-beta.1', '3.4.0-rc.2+build.5', ' 3.3.0 '])
      expect(isVersion(v), v).toBe(true);
    for (const v of ['', '3.3', 'v3.3.0', '3.3.0.1', 'latest', 3, null, undefined])
      expect(isVersion(v), String(v)).toBe(false);
  });

  test('the order of semantic versioning, pre-releases included', () => {
    const ascending = [
      '3.0.0-alpha',
      '3.0.0-alpha.1',
      '3.0.0-alpha.beta',
      '3.0.0-beta',
      '3.0.0-beta.2',
      '3.0.0-beta.11',
      '3.0.0-rc.1',
      '3.0.0',
      '3.0.1',
      '3.1.0',
      '4.0.0',
    ];
    for (let i = 1; i < ascending.length; i++) {
      expect(compareVersions(ascending[i - 1], ascending[i]), `${ascending[i - 1]} < ${ascending[i]}`).toBeLessThan(0);
      expect(compareVersions(ascending[i], ascending[i - 1]), `${ascending[i]} > ${ascending[i - 1]}`).toBeGreaterThan(
        0,
      );
    }
    expect(compareVersions('3.0.0', '3.0.0+other')).toBe(0);
    expect(compareVersions('3.0.0-rc.1', '3.0.0-rc.1')).toBe(0);
    expect(() => compareVersions('3.0.0', 'x')).toThrow('Not a version: x');
    expect(() => compareVersions('y', '3.0.0')).toThrow('Not a version: y');
  });

  test('an update since the person last looked', () => {
    expect(updatedSince('3.2.0', '3.3.0')).toBe(true);
    expect(updatedSince('3.3.0', '3.3.0')).toBe(false);
    expect(updatedSince('3.4.0', '3.3.0')).toBe(false);
    expect(updatedSince('', '3.3.0')).toBe(false);
    expect(updatedSince(undefined, '3.3.0')).toBe(false);
    expect(updatedSince('3.2.0', 'dev')).toBe(false);
  });
});
