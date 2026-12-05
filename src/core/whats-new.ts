// What's new (spec 42, Install 16): which of the changelog's releases a person has not seen yet, and which one is the running release.
// Pattern: pure functions over values (functional core, Bernhardt, "Boundaries"); versions are compared by the rules of semantic versioning (semver.org, section 11), the only ones the releases use.
// Must not: read the changelog, the person's user data or the clock (the shell passes each in), touch the DOM, or word a line (the changelog's own sentences are the text).

/** One release of the changelog: its version and the sentences under it, as the build wrote them. */
export interface Release {
  version: string;
  lines: string[];
}

/** The most releases the sheet shows at once: a person who skipped more sees the newest three. */
export const NEWS_MAX = 3;

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

interface Parsed {
  core: [number, number, number];
  pre: string[];
}

function parse(version: string): Parsed | null {
  const m = VERSION.exec(version.trim());
  if (!m) return null;
  return {core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : []};
}

/** Whether a string is a version number (`3.4.0`, `3.4.0-beta.1`): what a saved `seen_version` must be to count. */
export const isVersion = (version: unknown): version is string =>
  typeof version === 'string' && parse(version) !== null;

// a pre-release identifier: numbers by value and before words, words by their letters
function comparePre(a: string, b: string): number {
  const na = /^\d+$/.test(a);
  const nb = /^\d+$/.test(b);
  if (na && nb) return Math.sign(Number(a) - Number(b));
  if (na !== nb) return na ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Negative when `a` is older than `b`, zero when equal, positive when newer; a pre-release is older than its release. Both must be versions (`isVersion`). */
export function compareVersions(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) throw new Error(`Not a version: ${pa ? b : a}`);
  for (let i = 0; i < 3; i++) if (pa.core[i] !== pb.core[i]) return pa.core[i] - pb.core[i];
  if (pa.pre.length === 0 || pb.pre.length === 0) return pb.pre.length - pa.pre.length;
  for (let i = 0; i < Math.min(pa.pre.length, pb.pre.length); i++) {
    const c = comparePre(pa.pre[i], pb.pre[i]);
    if (c !== 0) return c;
  }
  return pa.pre.length - pb.pre.length;
}

/** The person has a version on record and the running release is newer: an update happened since they last looked. */
export function updatedSince(seenVersion: string | null | undefined, currentVersion: string): boolean {
  return isVersion(seenVersion) && isVersion(currentVersion) && compareVersions(seenVersion, currentVersion) < 0;
}

/**
 * The releases newer than the one the person last saw, newest first, at most `NEWS_MAX`. Nothing when they have seen none (a first visit only records the version) or the
 * version they saw is not older than the running one. A release whose version is not a version is left out.
 */
export function newsFor(
  seenVersion: string | null | undefined,
  currentVersion: string,
  releases: readonly Release[],
): Release[] {
  if (!updatedSince(seenVersion, currentVersion)) return [];
  const seen = seenVersion as string;
  return releases
    .filter(r => isVersion(r.version) && compareVersions(r.version, seen) > 0)
    .sort((a, b) => compareVersions(b.version, a.version))
    .slice(0, NEWS_MAX);
}

/** The running release's own entry, for Settings' What's new: the release with this version, else the newest one the changelog has (a build whose version is not released yet). */
export function releaseFor(currentVersion: string, releases: readonly Release[]): Release[] {
  const exact = releases.find(r => r.version === currentVersion);
  if (exact) return [exact];
  const newest = releases.filter(r => isVersion(r.version)).sort((a, b) => compareVersions(b.version, a.version))[0];
  return newest ? [newest] : [];
}
