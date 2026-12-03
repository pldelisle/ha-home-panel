// Prints the GitHub releases of one tag, one "<id> <draft>" line each, from the releases list that
// `gh api --paginate --slurp repos/<owner>/<repo>/releases` writes (an array of pages, each an array of releases).
//   node scripts/tag-releases.mjs v3.1.0 releases.json
// Both release workflows ask it whether a tag is published: release.yml for v<version> ("is this version released?")
// and beta.yml for v<version>-beta.<n>. Only a release whose tag is exactly the one asked for counts, so a pre-release
// tagged v3.1.0-beta.1 never makes the stable workflow think v3.1.0 is out; a draft is listed with draft true, for the
// workflow to delete what an interrupted run left behind.
import {readFileSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/** The releases from `gh api --paginate --slurp` (pages of releases) or from a single page, as one list. */
export function allReleases(pages) {
  if (!Array.isArray(pages)) throw new Error('the releases are not a JSON array');
  return pages.flat(1);
}

/** The releases whose tag is exactly `tag`, as {id, draft}. A longer tag that starts with it does not count. */
export function releasesOfTag(pages, tag) {
  return allReleases(pages)
    .filter(release => release.tag_name === tag)
    .map(release => ({id: release.id, draft: release.draft === true}));
}

// run directly (also through a symlink), not when a test imports it
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [tag, file] = process.argv.slice(2);
  if (!tag || !file) {
    console.error('Usage: node scripts/tag-releases.mjs <tag> <releases.json>');
    process.exit(1);
  }
  for (const {id, draft} of releasesOfTag(JSON.parse(readFileSync(file, 'utf8')), tag)) console.log(`${id} ${draft}`);
}
