// The last releases of CHANGELOG.md as a module of data, for the panel's What's new sheet (spec 42, Install 16): `virtual:changelog-releases` is `[{version, lines}]`, newest first.
// Pattern: a Vite plugin with a virtual module (Vite, "Plugin API: virtual modules convention") over the release workflow's own parsing, `changelogReleases` of scripts/changelog-section.mjs,
// so what the sheet shows and what the GitHub release says are read by the same rules. The module lands in the lazy chunk of the sheet that imports it, never in the panel's first load (ADR 0041).
// Must not: read anything but the changelog it is given, or hold a rule of its own about what a release says (the parser does).
import {readFileSync} from 'node:fs';
import {changelogReleases} from '../changelog-section.mjs';

/** How many releases the sheet can reach back: it shows at most three, so a person two updates behind sees both. */
export const RELEASES_KEPT = 5;

/** The id the panel imports the data by. */
export const RELEASES_MODULE = 'virtual:changelog-releases';

/** The module's source for a changelog's text: its last releases as one default export. */
export function releasesModule(text, count = RELEASES_KEPT) {
  return `export default ${JSON.stringify(changelogReleases(text, count))};\n`;
}

/** The Vite plugin that serves `virtual:changelog-releases` from the changelog at `file`, and rebuilds when it changes. */
export function changelogReleasesPlugin(file) {
  const resolved = `\0${RELEASES_MODULE}`;
  return {
    name: 'changelog-releases',
    resolveId: id => (id === RELEASES_MODULE ? resolved : null),
    load(id) {
      if (id !== resolved) return null;
      this.addWatchFile?.(file);
      return releasesModule(readFileSync(file, 'utf8'));
    },
  };
}
