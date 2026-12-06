// The WebKit quarantine (test/e2e/quarantine.ts): the pure lookup on literal lists, and the real list's shape and references.
// The specs are read as text, since a spec cannot be imported outside Playwright (as a11y-coverage.test.ts does).
import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {QUARANTINE, quarantinedFor, type Quarantined} from '../e2e/quarantine.ts';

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
