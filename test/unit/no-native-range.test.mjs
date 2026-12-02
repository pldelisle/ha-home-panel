// Every slider is the kit's <hp-slider> (spec 43, Controls 4 and 6): a native `<input type="range">` is drawn a little differently by each browser and styled a little
// differently by each owner, which is what the kit's slider replaced. This test reads every module under src/ and fails on one. The light's colour row keeps its hue range until
// Controls 7 (#774) moves it, and is the one file allowed; when that lands, the list below is empty.
import {test, expect} from 'vitest';
import {readFileSync, readdirSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// the colour row's element and its stylesheet
const STILL_NATIVE = ['src/features/lights/colour-row.ts', 'src/features/lights/colour-row.element.css'];

const walk = dir =>
  readdirSync(dir, {withFileTypes: true}).flatMap(entry =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
const files = walk(join(ROOT, 'src'))
  .map(file => relative(ROOT, file))
  .filter(file => /\.(ts|css)$/.test(file));

// `type="range"`, `type=range`, `type='range'` and the attribute selector `[type=range]`, whatever the spacing
const NATIVE_RANGE = /type\s*=\s*["']?range\b/;

test('the scan sees the panel: the sources are found and the kit slider is one of them', () => {
  expect(files.length).toBeGreaterThan(200);
  expect(files).toContain('src/ui/slider.ts');
});

// what a file says of the native range, outside the ones that still wait
const outside = pattern =>
  files.filter(file => !STILL_NATIVE.includes(file) && pattern.test(readFileSync(join(ROOT, file), 'utf8')));

test('no module draws a native range input but the ones still waiting for <hp-slider>', () => {
  expect(outside(NATIVE_RANGE)).toEqual([]);
});

test('no stylesheet styles the native range’s pieces any more', () => {
  expect(outside(/::-(?:webkit-slider-(?:thumb|runnable-track)|moz-range-(?:thumb|track|progress))/)).toEqual([]);
});
