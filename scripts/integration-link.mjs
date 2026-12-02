// `npm run integration:link`: copies the built panel, dist/, into custom_components/home_panel/frontend/, which the
// integration serves (ADR 0053), so that a checkout can be run as the integration (mount or copy
// custom_components/home_panel/ into Home Assistant's config). The folder is replaced whole, as a zip install's folder
// is, so an old compressed copy or chunk never outlives its build. frontend/ is git-ignored: a release puts the build
// there, never a commit. Run `npm run build` first.
// Must not: build, or write anywhere but custom_components/home_panel/frontend/.
import {cpSync, existsSync, rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = new URL('..', import.meta.url);
const dist = fileURLToPath(new URL('dist/', root));
const frontend = fileURLToPath(new URL('custom_components/home_panel/frontend/', root));

if (!existsSync(`${dist}home-panel.js`)) {
  console.error('dist/home-panel.js is missing: run npm run build first.');
  process.exit(1);
}
rmSync(frontend, {recursive: true, force: true});
cpSync(dist, frontend, {recursive: true});
console.log(`Copied dist/ to ${frontend}`);
