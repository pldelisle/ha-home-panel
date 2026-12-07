// The WebKit quarantine (test/e2e/quarantine.ts): the pure lookup on literal lists, and the real list's shape and references.
// The specs are read as text, since a spec cannot be imported outside Playwright (as a11y-coverage.test.ts does).
import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {
  QUARANTINE,
  UNSTABLE_SHOTS,
  isUnstableShot,
  quarantinedFor,
  type Quarantined,
  type UnstableShot,
} from '../e2e/quarantine.ts';
import {KNOWN} from '../e2e/sweep/rules.ts';

const E2E = new URL('../e2e/', import.meta.url);

const entry = (over: Partial<Quarantined> = {}): Quarantined => ({
  engine: 'webkit',
  file: 'sheets.spec.ts',
  title: 'a sheet › opens',
  kind: 'fails',
  issue: 1,
  ...over,
});
const query = {browserName: 'webkit', project: 'tablet-webkit', file: 'sheets.spec.ts', title: 'a sheet › opens'};

describe('quarantinedFor', () => {
  test('finds the entry for the engine, the file and the title', () => {
    const e = entry();
    expect(quarantinedFor([entry({file: 'other.spec.ts'}), e], query)).toBe(e);
  });

  test('finds nothing for another title, another file or an empty list', () => {
    expect(quarantinedFor([entry()], {...query, title: 'a sheet › closes'})).toBeUndefined();
    expect(quarantinedFor([entry()], {...query, file: 'tabs.spec.ts'})).toBeUndefined();
    expect(quarantinedFor([], query)).toBeUndefined();
  });

  test('never covers Chromium', () => {
    expect(quarantinedFor([entry()], {...query, browserName: 'chromium', project: 'tablet'})).toBeUndefined();
  });

  test('an entry with no project covers both screens; one with a project covers only that one', () => {
    expect(quarantinedFor([entry()], {...query, project: 'phone-webkit'})).toBeDefined();
    const tablet = entry({project: 'tablet-webkit'});
    expect(quarantinedFor([tablet], query)).toBe(tablet);
    expect(quarantinedFor([tablet], {...query, project: 'phone-webkit'})).toBeUndefined();
  });
});

/** a title is in a spec's text as it is written, or as the start of a template literal that builds it (`has no finding, ${how}`) */
const titleIsIn = (text: string, title: string): boolean =>
  text.includes(title) || [...text.matchAll(/`([^`$]{12,})\$\{/g)].some(([, head]) => title.startsWith(head));

describe('the quarantine list', () => {
  test('every entry is WebKit, names an issue, a spec file that exists and a title that is in it', () => {
    for (const e of QUARANTINE) {
      const where = `${e.file}: ${e.title}`;
      expect(e.engine, where).toBe('webkit');
      expect(e.issue, where).toBeGreaterThan(0);
      expect(existsSync(new URL(e.file, E2E)), `${where}: the file exists`).toBe(true);
      const last = e.title.split(' › ').at(-1)!;
      expect(titleIsIn(readFileSync(new URL(e.file, E2E), 'utf8'), last), `${where}: the title is in the file`).toBe(
        true,
      );
    }
  });

  test('no entry is listed twice for the same test and screen', () => {
    const keys = QUARANTINE.map(e => [e.file, e.title, e.project ?? ''].join('|'));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('isUnstableShot', () => {
  const list: UnstableShot[] = [
    {engine: 'webkit', shot: 'auto-tablet-dark-fr', issue: 1},
    {engine: 'webkit', shot: 'energy-*', issue: 2},
  ];

  test('an exact name, and a prefix ending in a star', () => {
    expect(isUnstableShot(list, 'webkit', 'auto-tablet-dark-fr')).toBe(true);
    expect(isUnstableShot(list, 'webkit', 'energy-phone-light-en')).toBe(true);
  });

  test('not a longer or a different name, not another engine, not an empty list', () => {
    expect(isUnstableShot(list, 'webkit', 'auto-tablet-dark-fr-2')).toBe(false);
    expect(isUnstableShot(list, 'webkit', 'bare-energy-tablet-light-en')).toBe(false);
    expect(isUnstableShot(list, 'chromium', 'auto-tablet-dark-fr')).toBe(false);
    expect(isUnstableShot([], 'webkit', 'auto-tablet-dark-fr')).toBe(false);
  });
});

describe('the unstable shots', () => {
  test('every entry is WebKit and names an issue; none is listed twice', () => {
    for (const e of UNSTABLE_SHOTS) {
      expect(e.engine, e.shot).toBe('webkit');
      expect(e.issue, e.shot).toBeGreaterThan(0);
    }
    const shots = UNSTABLE_SHOTS.map(e => e.shot);
    expect(new Set(shots).size).toBe(shots.length);
  });
});

describe('the lists that hold WebKit and the sweep back', () => {
  // The gate of #557 (#585) is these three lists at zero. Until then this is a ceiling at today's count, so a count can only be raised on
  // purpose: an entry is added together with an issue, and this number is raised in the same pull request. The ten are #1006, the one
  // quarantine entry that is not a test's to fix: Playwright's WebKit draws no `backdrop-filter`. The gate's pull request sets all three to 0.
  const CEILING = {quarantine: 10, unstableShots: 0, known: 0};

  test('none holds more than its ceiling', () => {
    expect(QUARANTINE.length, 'QUARANTINE').toBeLessThanOrEqual(CEILING.quarantine);
    expect(UNSTABLE_SHOTS.length, 'UNSTABLE_SHOTS').toBeLessThanOrEqual(CEILING.unstableShots);
    expect(KNOWN.length, 'KNOWN').toBeLessThanOrEqual(CEILING.known);
  });
});
