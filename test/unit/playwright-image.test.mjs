// The Playwright image tag appears in package.json (five scripts, the README's pictures among them), ci.yml (six jobs: unit, e2e, visual and webkit on GitHub's runners, e2e (mac) and visual (mac) on the Mac) and air-trial.yml (its one job); every copy must name the pinned @playwright/test version
import {test, expect} from 'vitest';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));
const tag = `v${pkg.devDependencies['@playwright/test']}-noble`;

test('every use of the Playwright image names the pinned version', () => {
  for (const [file, expected] of [
    ['package.json', 5],
    ['.github/workflows/ci.yml', 6],
    ['.github/workflows/air-trial.yml', 1],
  ]) {
    const tags = [...read(file).matchAll(/mcr\.microsoft\.com\/playwright:(\S+?)(?=["\s]|$)/g)].map(m => m[1]);
    expect(tags.length, `${file}: number of image references`).toBe(expected);
    for (const t of tags) expect(t, `${file}: image tag`).toBe(tag);
  }
});
