// The WebKit quarantine: the tests that fail in WebKit today, each with the issue that tracks it, and the pure lookup the `quarantine` fixture applies.
// Pattern: quarantine (Fowler, "Eradicating Non-Determinism in Tests"), kept in one registry so it is countable; ADR 0066, spec 39.
// A `fails` entry is run and expected to fail, so a pass breaks the build until the entry is deleted; a `flaky` entry is not run.
// Must not: hold a Chromium entry, or an entry with no issue (test/unit/quarantine.test.ts checks both); no spec file carries an engine conditional, this list does.

export type Quarantined = {
  engine: 'webkit';
  /** the spec file, relative to test/e2e: 'sheets.spec.ts' */
  file: string;
  /** the test's full title: its describe titles and its own, joined with ' › ' */
  title: string;
  /** fails: run and expected to fail, so a pass breaks the build; flaky: not run */
  kind: 'fails' | 'flaky';
  /** the issue that tracks it */
  issue: number;
  /** only on one screen, when the other passes */
  project?: 'tablet-webkit' | 'phone-webkit';
};

/** the test being run, as the fixture knows it */
export type QuarantineQuery = {
  browserName: string;
  /** the project's name: 'tablet', 'phone-webkit' */
  project: string;
  /** the spec file, relative to test/e2e */
  file: string;
  /** the test's full title, joined with ' › ' */
  title: string;
};

export const QUARANTINE: readonly Quarantined[] = [];

/** the entry that covers this test in this engine on this screen, if there is one */
export const quarantinedFor = (
  list: readonly Quarantined[],
  {browserName, project, file, title}: QuarantineQuery,
): Quarantined | undefined =>
  list.find(
    e =>
      e.engine === browserName &&
      e.file === file &&
      e.title === title &&
      (e.project === undefined || e.project === project),
  );
