// The build output: dist/ has the shape the install instructions and the release zip assume, and nothing from one
// particular house is inside (the bundle, its source map, and every committed text file they come from).
// dist/ is the result of `npm run build` (CI and the release workflow run it first); when it is missing or older than
// a file it is built from, this test runs the build itself, so `npm test` works on a fresh checkout and never checks a
// stale bundle.
import {test, expect, beforeAll} from 'vitest';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {basename, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {brotliDecompressSync, gunzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {FONT_FILES, FONT_SOURCES} from '../../src/ui/fonts.ts';
import {GOOGLE_FONT_HOSTS} from '../google-font-hosts.mjs';
import {bannedHits, scannedFiles} from '../personal-data.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DIST = join(ROOT, 'dist');
// Home Assistant loads the entry, dist/home-panel.js?v=…, which is one import of the file that holds the panel, dist/main-[hash].js (`APP`): the panel's own code and the libraries it runs on.
// The Ask feature is a lazy chunk of the panel's own code, so it imports that file, by the same URL as the entry does (one copy of every module), and never the entry itself.
const ENTRY = join(DIST, 'home-panel.js');
let BUNDLE; // the file that holds the panel, set once the build is there
const read = f => readFileSync(join(ROOT, f), 'utf8');
const version = JSON.parse(read('package.json')).version;
// the package a source map names by its node_modules/ path (`@scope/name` or `name`), or null for a file of the panel
const packageOf = s => {
  const i = s.lastIndexOf('node_modules/');
  if (i < 0) return null;
  const [a, b] = s.slice(i + 'node_modules/'.length).split('/');
  return a.startsWith('@') ? `${a}/${b}` : a;
};

// every file under dir (as paths relative to ROOT), skipping the folders (or, in a git worktree, the .git file) that
// hold no source text
const walk = (dir, skip = []) =>
  readdirSync(join(ROOT, dir), {withFileTypes: true}).flatMap(e => {
    const rel = dir === '.' ? e.name : `${dir}/${e.name}`;
    if (skip.includes(e.name)) return [];
    if (e.isDirectory()) return walk(rel, skip);
    return [rel];
  });

// the newest modification time among the inputs of the build
const newestInput = () =>
  Math.max(
    ...['package.json', 'package-lock.json', 'vite.config.ts', 'LICENSES.md', ...walk('src')].map(
      f => statSync(join(ROOT, f)).mtimeMs,
    ),
  );

beforeAll(() => {
  if (!(existsSync(ENTRY) && statSync(ENTRY).mtimeMs >= newestInput()))
    execFileSync('npm', ['run', 'build'], {cwd: ROOT, stdio: 'pipe'});
  const imported = /^import\s*["']\.\/(main-[\w-]+\.js)["'];?\s*$/.exec(readFileSync(ENTRY, 'utf8'));
  if (!imported) throw new Error('dist/home-panel.js is not one import of dist/main-[hash].js');
  BUNDLE = join(DIST, imported[1]);
}, 120_000);

// every file under dist/, as paths relative to it ('chunks/x.js'), sorted; the lazy chunks the entry loads with
// import(), chunks/<name>-<hash>.js, and their text. Read once, after the build above.
let distFiles, chunks, text;
beforeAll(() => {
  distFiles = walk('dist')
    .map(f => f.slice('dist/'.length))
    .sort();
  chunks = distFiles.filter(f => /^chunks\/.+\.js$/.test(f));
  const texts = new Map(chunks.map(c => [c, readFileSync(join(DIST, c), 'utf8')]));
  text = c => texts.get(c);
});

test('dist/ holds the bundle, its source map, the lazy chunks, a .br and a .gz beside each script, the fonts and the licence list, and nothing else', () => {
  // no copied library file (there is no vendor/), no assets/ folder: the stylesheets are imported as minified text
  // (`?inline`)
  // the fonts are the files src/ui/fonts.ts names (fonts.test.mjs pins that list to Fontsource's names)
  // every script (the entry and each chunk) has a .br and a .gz beside it (vite.config.ts, precompress) and no map has one
  const scripts = ['home-panel.js', basename(BUNDLE), ...chunks];
  const rest = distFiles.filter(
    f => !chunks.some(c => f === c || f === c + '.map') && !/^chunks\/.+\.js\.(br|gz)$/.test(f),
  );
  expect(rest).toStrictEqual(
    [
      'LICENSES.md',
      ...FONT_FILES.map(f => `fonts/${f}`),
      ...['home-panel.js', 'home-panel.js.br', 'home-panel.js.gz'],
      ...[basename(BUNDLE), `${basename(BUNDLE)}.map`, `${basename(BUNDLE)}.br`, `${basename(BUNDLE)}.gz`],
    ].sort(),
  );
  expect(distFiles.filter(f => /\.(br|gz)$/.test(f))).toStrictEqual(
    scripts.flatMap(f => [`${f}.br`, `${f}.gz`]).sort(),
  );
  for (const c of chunks) {
    expect(c).toMatch(/^chunks\/[\w.-]+-[\w-]{8}\.js$/); // [name]-[hash].js
    // `defineProperty` is the helper Rolldown writes when it lowers class fields (build.target below ES2022)
    expect(c, 'a lowering helper chunk, so build.target is below es2022').not.toMatch(/^chunks\/defineProperty-/);
    // a chunk names its map at its end exactly when the map is there, so a stack trace from a chart or a flow points
    // at the code it came from; Rolldown writes none for a chunk with no code from a source file (one that only
    // re-exports another, or holds its own runtime helpers)
    const named = text(c)
      .trimEnd()
      .endsWith(`//# sourceMappingURL=${c.slice('chunks/'.length)}.map`);
    expect(distFiles.includes(c + '.map'), `${c} and its map`).toBe(named);
  }
});

test('every script has a .br and a .gz beside it that decompress to it byte for byte', () => {
  // Home Assistant sends X.js.br or X.js.gz in place of X.js to a browser that accepts the encoding (vite.config.ts,
  // precompress), so a copy that does not decompress to the script would break the panel on the tablet
  const scripts = ['home-panel.js', basename(BUNDLE), ...chunks];
  expect(scripts.length).toBeGreaterThan(50);
  for (const f of scripts) {
    const js = readFileSync(join(DIST, f));
    expect(gunzipSync(readFileSync(join(DIST, `${f}.gz`))).equals(js), `${f}.gz`).toBe(true);
    expect(brotliDecompressSync(readFileSync(join(DIST, `${f}.br`))).equals(js), `${f}.br`).toBe(true);
  }
});

test("the maps of the chunks and of the entry name the libraries' files but leave out their text", () => {
  // vite.config.ts drops each node_modules source's text from the maps (9.9 MB of Mermaid alone); the panel's own
  // files keep theirs, since Home Assistant serves the panel's folder, not src/, so DevTools reads the code from the map
  const maps = distFiles.filter(f => /^(chunks\/.+|main-[\w-]+)\.js\.map$/.test(f));
  expect(maps.length).toBeGreaterThan(1);
  for (const f of maps) {
    const map = JSON.parse(readFileSync(join(DIST, f), 'utf8'));
    map.sources.forEach((s, i) => {
      const content = map.sourcesContent?.[i] ?? null;
      if (s.includes('node_modules/')) expect(content, `${f}: ${s}`).toBe(null);
      else expect(typeof content === 'string' && content.length > 0, `${f}: ${s}`).toBe(true);
    });
  }
});

test('dist/fonts/ holds the Manrope, Roboto Flex and JetBrains Mono files as Fontsource ships them, and nothing names Google', () => {
  // under Fontsource's names (src/ui/fonts.ts builds the URLs from them), byte for byte the installed package's files
  const requireFontsource = createRequire(import.meta.url);
  for (const f of distFiles.filter(f => f.startsWith('fonts/')))
    expect(
      readFileSync(join(DIST, f)).equals(
        readFileSync(
          requireFontsource.resolve(`${FONT_SOURCES.find(([, file]) => file === basename(f))[0]}/files/${basename(f)}`),
        ),
      ),
      f,
    ).toBe(true);
  // the entry declares them itself: the subsets' ranges and the style element are in it
  const entry = readFileSync(BUNDLE, 'utf8');
  expect(entry).toContain('home-panel-fonts');
  expect(entry).toContain('U+0000-00FF,U+0131,U+0152-0153');
  // no text file in dist/ names Google's font hosts
  for (const f of distFiles.filter(f => /\.(js|map|md)$/.test(f))) {
    const text = readFileSync(join(DIST, f), 'utf8');
    for (const host of GOOGLE_FONT_HOSTS) expect(text.includes(host), `${f} names ${host}`).toBe(false);
  }
});

test("the generated LICENSES.md ships as it is, so the release zip carries the libraries' licences", () => {
  expect(readFileSync(join(DIST, 'LICENSES.md')).equals(readFileSync(join(ROOT, 'LICENSES.md')))).toBe(true);
});

test('every package whose code is in a chunk or the entry is listed in LICENSES.md', () => {
  // the maps of the chunks and of the entry name each node_modules file a bundle was built from; a package inside a
  // pre-bundled file (svg.js inside apexcharts.esm.js) has no entry of its own, and the list covers it as part of the
  // production tree
  const rows = read('LICENSES.md')
    .split('\n')
    .filter(l => l.startsWith('| '))
    .map(l => l.split(' | ')[0].slice(2));
  const used = new Set();
  for (const f of distFiles.filter(f => /^(chunks\/.+|main-[\w-]+)\.js\.map$/.test(f)))
    for (const s of JSON.parse(readFileSync(join(DIST, f), 'utf8')).sources) {
      const name = packageOf(s);
      if (name) used.add(name);
    }
  expect(used.size, 'packages named in the maps').toBeGreaterThan(20);
  for (const name of used) expect(rows, name).toContain(name);
});

test('the licence notices the libraries carry stay in their chunks', () => {
  // vite.config.ts sets comments: {legal: true}; Vite 8 would strip /*! … */ and @license comments otherwise
  const all = chunks.map(text).join('\n');
  expect(all).toMatch(/@license DOMPurify \d/);
  expect(all).toContain('/*! svg.draggable.js');
  expect(all).toContain('ApexCharts v3.45.2');
});

test('ApexCharts is in one lazy chunk, and its stylesheet is shipped once', () => {
  // the version comes from the package, and the library is recognised by a class name only its drawing code uses (its
  // banner comment stays in the chunk with the other licence comments, but says nothing about where the code is). The
  // library carries its own copy of the stylesheet and writes it into the shadow root when a chart mounts; the panel
  // must not add a second one by importing the CSS file as text (`?raw`, or `?inline`, which Vite minifies). The copies
  // are told apart by counting, with a snippet that survives minifying (one selector, no line breaks or spaces that a
  // minifier may change): it is in the shipped files once, not twice.
  const lib = 'apexcharts-xaxis-label',
    sheet = '.apexcharts-canvas ::-webkit-scrollbar-thumb';
  // 3.45.2 exactly: the charts must stay pixel-identical, and renovate.json freezes the version
  expect(JSON.parse(read('node_modules/apexcharts/package.json')).version).toBe('3.45.2');
  expect(
    read('node_modules/apexcharts/dist/apexcharts.css'),
    'the probe is a line of the package stylesheet',
  ).toContain(sheet);
  const withApex = chunks.filter(c => text(c).includes(lib));
  expect(withApex, `chunks holding the library (${lib})`).toHaveLength(1);
  const entry = readFileSync(BUNDLE, 'utf8');
  expect(entry.includes(lib), 'the entry holds no ApexCharts code').toBe(false);
  const copies = body => body.split(sheet).length - 1;
  expect(copies(entry), 'copies of the stylesheet in the entry').toBe(0);
  expect(copies(text(withApex[0])), "copies of the stylesheet in the library's chunk (its own)").toBe(1);
  for (const c of chunks) if (c !== withApex[0]) expect(copies(text(c)), `copies of the stylesheet in ${c}`).toBe(0);
  // the entry reaches the chunk through a dynamic import of a path beside it
  expect(entry).toMatch(/import\(\s*[`"']\.\/chunks\/apex-lib-[\w-]+\.js[`"']\s*\)/);
});

test('Mermaid is a lazy chunk with its map, not in the entry, which fetches no chunk as it loads', () => {
  // `mermaidAPI`, a property of Mermaid's default export that minifying keeps, is in its core only
  const mermaid = chunks.filter(c => text(c).includes('mermaidAPI'));
  expect(mermaid, 'chunks holding Mermaid').toHaveLength(1);
  // a stack trace from a flow chart points at Mermaid's files
  expect(distFiles).toContain(mermaid[0] + '.map');
  const entry = readFileSync(BUNDLE, 'utf8');
  expect(entry.includes('mermaidAPI'), 'the entry holds no Mermaid code').toBe(false);
  // every chunk the entry names is loaded with import(), Mermaid's core among them
  const refs = [...entry.matchAll(/(import\(\s*)?[`"']\.\/(chunks\/[^`"']+)[`"']/g)];
  for (const [, dynamic, c] of refs) expect(dynamic, `${c} imported statically`).toBeTruthy();
  expect(refs.map(r => r[2])).toContain(mermaid[0]);
});

test('no chunk imports the entry back, and the one file that holds the panel is the only one they import of it', () => {
  // Home Assistant loads home-panel.js?v=…; a chunk importing ../home-panel.js would load a second copy without the
  // query and run the panel's modules twice (a second `Symbol('home-panel.store')`, so no element would find the store). The panel's own code is
  // one file the entry imports (dist/main-[hash].js), and the Ask feature's chunk, House settings' (spec 42) the Morning brief's (spec 34) and What's new's (spec 42) import that same file by the same URL: one copy of every module.
  for (const c of chunks) expect(text(c).includes('home-panel.js'), c).toBe(false);
  const shared = chunks.filter(c => text(c).includes(`../${basename(BUNDLE)}`));
  expect(
    shared.map(c => basename(c)).filter(c => !/^(ask|house-settings|brief|whats-new)-/.test(c)),
    "chunks of the panel own code other than the Ask feature, House settings, the Morning brief and What's new",
  ).toEqual([]);
  expect(
    shared.length,
    "the Ask feature, House settings, the Morning brief and What's new are lazy chunks that import the panel file",
  ).toBe(4);
  // and the panel file imports no chunk but through import(): the page loads it and nothing else until a tab or a tap asks
  expect(readFileSync(BUNDLE, 'utf8')).not.toMatch(STATIC_CHUNK_IMPORT);
});

// a static import of a chunk, `import {a} from "./chunks/x.js"` or the bare `import"./chunks/x.js"`, and not `import("./chunks/x.js")`
const STATIC_CHUNK_IMPORT = /(?:\bfrom|\bimport)\s*["'`]\.\/chunks\//;

test('the static-import check sees a bare import as well as a named one, and not a dynamic one', () => {
  expect('import"./chunks/x.js";').toMatch(STATIC_CHUNK_IMPORT);
  expect('import {a} from"./chunks/x.js";').toMatch(STATIC_CHUNK_IMPORT);
  expect('export{a}from"./chunks/x.js";').toMatch(STATIC_CHUNK_IMPORT);
  expect('import("./chunks/x.js")').not.toMatch(STATIC_CHUNK_IMPORT);
  expect('import(`./chunks/x.js`)').not.toMatch(STATIC_CHUNK_IMPORT);
});

test('the Ask feature is a chunk of its own: the elements are in it, and not in the panel file', () => {
  const ask = chunks.filter(c => /customElements\.define\(["'`]hp-ask-sheet["'`]/.test(text(c)));
  expect(ask, 'chunks defining <hp-ask-sheet>').toHaveLength(1);
  expect(readFileSync(BUNDLE, 'utf8')).not.toMatch(/customElements\.define\(["'`]hp-ask-sheet["'`]/);
  // the panel file reaches it through a dynamic import of a path under chunks/
  expect(readFileSync(BUNDLE, 'utf8')).toMatch(/import\(\s*[`"']\.\/chunks\/ask-[\w-]+\.js[`"']\s*\)/);
});

test('the bundle parses as an ES module', () => {
  expect(() => execFileSync(process.execPath, ['--check', BUNDLE], {stdio: 'pipe'})).not.toThrow();
});

test('the bundle carries the package version once and no placeholder', () => {
  const js = readFileSync(BUNDLE, 'utf8');
  // The version as a string of its own is the shell's `__VERSION__`, which it hands the settings popup (src/shell/home-panel.ts),
  // so it is there exactly once: twice would mean a second place reads the build's constant.
  const literal = new RegExp('[`"\']' + version.replaceAll('.', '\\.') + '[`"\']', 'g');
  expect(js.match(literal) ?? [], `the version ${version} as a string`).toHaveLength(1);
  for (const m of ['__CONFIG__', '__STACK__', '__FR__', '__AUTO__', '__CSS__', '__VERSION__'])
    expect(js.includes(m), m).toBe(false);
});

test("the entry's source map names the original files under src/ and the libraries built in, no other library's", () => {
  const map = JSON.parse(readFileSync(`${BUNDLE}.map`, 'utf8'));
  for (const f of ['src/core/config.ts', 'src/shell/home-panel.ts', 'src/features/automations/model.ts'])
    expect(
      map.sources.some(s => s.endsWith(f)),
      f,
    ).toBe(true);
  // the French rewrite layer is phase 4's input, not the panel's: nothing in the entry imports it since the guest went (#277)
  expect(map.sources.some(s => s.endsWith('src/i18n/fr.js'))).toBe(false);
  // relative paths only, into src/ or node_modules/, never an absolute path of the machine that built it
  expect(
    map.sources.every(s => s.startsWith('../src/') || s.startsWith('../node_modules/')),
    map.sources.join(', '),
  ).toBe(true);
  // the libraries built into the entry, which every page load pays for, are intl-messageformat with its FormatJS
  // parser and helpers, superstruct (the config schema), Lit with its context package (the shell), and Material's colour
  // utilities (the Material design's scheme, ADR 0037): another
  // library slipping in fails here (the maps test above checks their text is left out)
  expect([...new Set(map.sources.map(packageOf).filter(Boolean))].sort()).toStrictEqual([
    '@formatjs/fast-memoize',
    '@formatjs/icu-messageformat-parser',
    '@formatjs/icu-skeleton-parser',
    '@lit/context',
    '@lit/reactive-element',
    '@material/material-color-utilities',
    'intl-messageformat',
    'lit-element',
    'lit-html',
    'superstruct',
  ]);
  expect(readFileSync(BUNDLE, 'utf8')).toMatch(
    new RegExp(`\\n//# sourceMappingURL=${basename(BUNDLE).replace('.', '\\.')}\\.map\\s*$`),
  );
});

test('no personal data: names, places, a house photo or house-specific entity ids', () => {
  // every tracked text file is scanned (test/personal-data.mjs says which are not, and why)
  const files = scannedFiles(ROOT);
  const scanned = [
    ...[
      'src/core/config.ts',
      'src/shell/home-panel.ts',
      'src/features/automations/model.ts',
      'src/i18n/fr.js',
      'src/shell/frame/base.css',
    ],
    ...['houses.ts', 'fixtures.ts', 'harness.html'].map(f => 'test/e2e/' + f),
    ...['full.mjs', 'bare.mjs', 'build.mjs', 'clock.mjs', 'read.mjs'].map(f => 'test/houses/' + f),
    ...['package.json', 'package-lock.json', 'vite.config.ts', 'playwright.config.ts', 'vitest.config.ts'],
    ...['renovate.json', '.github/workflows/ci.yml', 'scripts/licenses.mjs', 'examples/configuration.yaml'],
    ...['README.md', 'CHANGELOG.md', '.changeset/config.json'],
    ...['scripts/record-fixture.mjs', 'scripts/lib/anonymise.mjs', 'test/unit/fixtures/houses/README.md'],
    ...['test/unit/fixtures/houses/sample.json'],
  ];
  for (const f of scanned) expect(files.includes(f), `scans ${f}`).toBe(true);
  expect(
    files.some(f => f.endsWith('.spec.ts')),
    'scans the specs',
  ).toBe(true);
  expect(files.length).toBeGreaterThan(100);
  // the file names too, and the bundle and its source map, which ships in the release zip with the source text inside
  const texts = [
    ['(tracked paths)', files.join('\n')],
    ...files.map(f => [f, read(f)]),
    ['dist/home-panel.js', readFileSync(ENTRY, 'utf8')],
    [`dist/${basename(BUNDLE)}`, readFileSync(BUNDLE, 'utf8')],
    [`dist/${basename(BUNDLE)}.map`, readFileSync(`${BUNDLE}.map`, 'utf8')],
  ];
  const hits = bannedHits(texts);
  expect(hits).toEqual([]);
});
