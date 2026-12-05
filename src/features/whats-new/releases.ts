// The releases of the changelog the build wrote: its last five, newest first (`virtual:changelog-releases`, scripts/lib/changelog-releases.mjs, read by vite.config.ts).
// Pattern: a typed door over a build-time module (Vite, virtual modules): the data is made when the panel is built, from the same parsing the release notes use, and lives in this feature's lazy chunk.
// Must not: parse the changelog itself, or be imported by anything outside this folder but `index.ts` (a unit test cannot resolve the virtual module).
// the id is Vite's, made by the build (src/env.d.ts declares it), so the linter's file resolver cannot find it
// eslint-disable-next-line import-x/no-unresolved
import releases from 'virtual:changelog-releases';
import type {Release} from '../../core/whats-new.ts';

/** Each of the last five releases with its version and the sentences under it, as the changelog says them, in English. */
export const RELEASES: readonly Release[] = releases;
