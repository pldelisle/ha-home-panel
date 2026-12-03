// Turns a checkout on which `npm run version-packages` has just run (package.json at the next version, CHANGELOG.md
// with its `## <next>` section) into the pre-release <next>-beta.<n>, for the beta workflow (.github/workflows/beta.yml).
//   node scripts/beta-version.mjs <n> releases.json
// releases.json is what `gh api --paginate --slurp repos/<owner>/<repo>/releases` writes. It prints the pre-release
// version on stdout, or an error on stderr and exits 1, having changed nothing.
//
// The form is SemVer's, 3.1.0-beta.2: npm accepts it in package.json, Home Assistant reads the manifest's version with
// AwesomeVersion and accepts SemVer, and HACS compares release tags with AwesomeVersion, which orders 3.1.0-beta.1 <
// 3.1.0-beta.2 < 3.1.0-beta.10 < 3.1.0, so the stable release is offered over the betas once it is out. PEP 440's
// 3.1.0b2 is also accepted by both, but not by npm. HACS offers a pre-release because GitHub's prerelease flag is set,
// not because of the version string.
//
// It refuses: a number that is not a whole number from 1; a package.json that already has a pre-release version; a
// next version that is already published, or that is not above every stable release (a ref older than the latest
// release); and a beta tag that is already published. A draft for the beta tag is the workflow's to delete.
//
// What it rewrites stays in the workflow's checkout and is never committed: package.json, package-lock.json, the
// manifest and the ?v= snippets through sync-version.mjs, and the `## <next>` heading of CHANGELOG.md, which becomes
// `## <next>-beta.<n>` so that the notes and the unit tests find the section of the version being built.
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {syncVersion} from './sync-version.mjs';
import {allReleases} from './tag-releases.mjs';

const STABLE = /^(\d+)\.(\d+)\.(\d+)$/;

/** <next>-beta.<number>, or an error when next is not a plain x.y.z or the number is not a whole number from 1. */
export function betaVersion(next, number) {
  if (!STABLE.test(next)) throw new Error(`package.json says ${next}, not a plain x.y.z to make a pre-release of`);
  const n = String(number).trim();
  if (!/^[1-9]\d*$/.test(n)) throw new Error(`the pre-release number must be a whole number from 1, not "${number}"`);
  return `${next}-beta.${n}`;
}

/** -1, 0 or 1 as stable version a is below, equal to or above b; both are x.y.z. */
function compare(a, b) {
  const [x, y] = [a, b].map(v => v.match(STABLE).slice(1).map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]);
  return 0;
}

/**
 * Checks that <next>-beta.<number> may be published given the repository's releases, and returns
 * {version, tag}. Drafts count for nothing: an interrupted run leaves one, and the workflow deletes it.
 */
export function checkBeta(next, number, pages) {
  const version = betaVersion(next, number);
  const tag = `v${version}`;
  const published = allReleases(pages).filter(release => !release.draft);
  if (published.some(release => release.tag_name === `v${next}`))
    throw new Error(
      `v${next} is already released: this ref has no changeset that is not in it, so there is nothing to try`,
    );
  const stable = published
    .filter(release => !release.prerelease)
    .map(release => release.tag_name?.replace(/^v/, ''))
    .filter(v => STABLE.test(v ?? ''));
  const above = stable.find(v => compare(v, next) >= 0);
  if (above) throw new Error(`${next} is not above the released ${above}: HACS would never offer it. Pick a newer ref`);
  if (published.some(release => release.tag_name === tag))
    throw new Error(`${tag} is already published: run again with the next number`);
  return {version, tag};
}

// the first top-level "version" line, as npm and Prettier write package.json; only its value is replaced
const PACKAGE_VERSION = /^( {2}"version": ")[^"]*(")/m;

/** Sets "version" in the text of package.json, leaving the rest of the text as it is. */
export function setPackageVersion(text, version) {
  const after = text.replace(PACKAGE_VERSION, `$1${version}$2`);
  if (JSON.parse(after).version !== version) throw new Error('could not set "version" in package.json');
  return after;
}

/** Renames the changelog's `## <next>` heading to `## <version>`; an error when there is no such heading. */
export function renameChangelogSection(text, next, version) {
  const heading = new RegExp(`^## ${next.replaceAll('.', '\\.')}$`, 'm');
  if (!heading.test(text)) throw new Error(`CHANGELOG.md has no "## ${next}" heading: did version-packages run?`);
  return text.replace(heading, `## ${version}`);
}

/** Checks, then rewrites the checkout under root to the pre-release; returns {next, version, tag}. */
export function prepareBeta(root, number, pages) {
  const packagePath = join(root, 'package.json');
  const packageText = readFileSync(packagePath, 'utf8');
  const next = JSON.parse(packageText).version;
  const {version, tag} = checkBeta(next, number, pages);
  const changelogPath = join(root, 'CHANGELOG.md');
  // computed before anything is written, so that a missing heading leaves the checkout as it was
  const changelog = renameChangelogSection(readFileSync(changelogPath, 'utf8'), next, version);
  writeFileSync(packagePath, setPackageVersion(packageText, version));
  writeFileSync(changelogPath, changelog);
  syncVersion(root);
  return {next, version, tag};
}

// run directly (also through a symlink), not when a test imports it
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [number, file] = process.argv.slice(2);
  try {
    if (!file) throw new Error('usage: node scripts/beta-version.mjs <n> <releases.json>');
    const root = fileURLToPath(new URL('../', import.meta.url));
    console.log(prepareBeta(root, number, JSON.parse(readFileSync(file, 'utf8'))).version);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
