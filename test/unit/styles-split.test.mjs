// One rule, one file (ADR 0019): a selector the kit, the shell or a feature writes is written nowhere else, so the legacy
// sheet and the elements read one source and a rule cannot drift into two copies. The frame's files (src/shell/frame/, the legacy
// panel's sheet that outlived it, #277) are concatenated into one sheet and may still repeat a selector among themselves; it is a
// selector in a file of another kind that must be alone. And a file of the kit must be imported by src/shell/frame-styles.ts, so
// the frame's sheet never silently loses it.
// An element's own rules (`<name>.element.css`, next to the element: its `:host` and what only its tree has) are adopted by that
// element's root alone, never joined into the legacy sheet; two of them may write the same selector (`:host`), each in its own root,
// but one may not write what another kind of file writes. A `:host` rule of an element is that root's own: the legacy sheet's
// `:host` is the frame's root, so a selector that starts with `:host` in an element's file is not compared with the others.
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const LEGACY = 'src/shell/frame';
const KIT = 'src/ui/styles';
const ELEMENT = /\.element\.css$/;

/** every `.css` file under a folder, as paths from the repository root; a folder that does not exist yet has none */
function cssFiles(folder) {
  let entries;
  try {
    entries = readdirSync(join(ROOT, folder), {withFileTypes: true});
  } catch {
    return [];
  }
  return entries.flatMap(e =>
    e.isDirectory() ? cssFiles(`${folder}/${e.name}`) : e.name.endsWith('.css') ? [`${folder}/${e.name}`] : [],
  );
}

/**
 * The selectors a stylesheet writes, each on one line: the text before every `{`, split on commas. The comments go first
 * (they may hold braces); an at-rule's own line is not a selector, and neither are the steps of a keyframes rule.
 */
function selectorsOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const blocks = []; // what each open `{` is: 'at', 'keyframes' or 'rule'
  let line = '';
  for (const ch of text) {
    if (ch === '{') {
      const prelude = line.trim().replace(/\s+/g, ' ');
      const kind = prelude.startsWith('@')
        ? /^@(-\w+-)?keyframes\b/.test(prelude)
          ? 'keyframes'
          : 'at'
        : blocks.includes('keyframes')
          ? 'step'
          : 'rule';
      // spacing around a combinator and the kind of quote are not a different selector
      if (kind === 'rule')
        out.push(
          ...prelude.split(',').map(s =>
            s
              .trim()
              .replace(/\s*([>+~])\s*/g, '$1')
              .replace(/"/g, "'"),
          ),
        );
      blocks.push(kind === 'step' ? 'step' : kind);
      line = '';
    } else if (ch === '}') {
      blocks.pop();
      line = '';
    } else line += ch;
  }
  return out;
}

/** The selectors that a file of a new layer shares with another file: selector to the files that write it. */
function sharedSelectors(files) {
  const where = new Map();
  for (const [file, css] of Object.entries(files))
    for (const selector of new Set(selectorsOf(css).filter(s => !(ELEMENT.test(file) && s.startsWith(':host')))))
      where.set(selector, [...(where.get(selector) ?? []), file]);
  return [...where]
    .filter(
      ([, list]) => list.length > 1 && list.some(f => !f.startsWith(`${LEGACY}/`)) && !list.every(f => ELEMENT.test(f)),
    )
    .map(([selector, list]) => `${selector}   in ${list.join(', ')}`);
}

describe('the parser of selectors', () => {
  test('reads a list, a rule in an at-rule and a rule after a comment with a brace in it', () => {
    const css = '/* { */ .a,\n.b > .c { x: 1 } @media (max-width: 1px) { .d { y: 2 } } .e::before { z: 3 }';
    expect(selectorsOf(css)).toEqual(['.a', '.b>.c', '.d', '.e::before']);
  });

  test('reads the same selector spaced or quoted differently as one', () => {
    expect(selectorsOf('.a > .b + .c { x: 1 } [x="y"] { y: 1 }')).toEqual(selectorsOf(".a>.b+.c{x:1}[x='y']{y:1}"));
  });

  test('skips the steps of keyframes and the at-rules themselves', () => {
    const css = '@keyframes k { from { x: 1 } 50% { x: 2 } to { x: 3 } } @font-face { font-family: f } .after { y: 1 }';
    expect(selectorsOf(css)).toEqual(['.after']);
  });
});

describe('the one-rule-one-file check', () => {
  test('lists a selector a new layer shares with the legacy sheet, and one two kit files both write', () => {
    expect(
      sharedSelectors({
        [`${LEGACY}/phone.css`]: '.stile { x: 1 } .only-here { y: 1 }',
        [`${KIT}/stat-tile.css`]: '.stile { x: 1 } .tile-only { y: 1 }',
        [`${KIT}/sheet.css`]: '.tile-only { z: 1 }',
      }),
    ).toEqual([
      `.stile   in ${LEGACY}/phone.css, ${KIT}/stat-tile.css`,
      `.tile-only   in ${KIT}/stat-tile.css, ${KIT}/sheet.css`,
    ]);
  });

  test('lets two elements each write `:host`, and lists one that a file of another kind writes too', () => {
    expect(
      sharedSelectors({
        'src/ui/sheet.element.css': ':host { display: contents } h2 { margin: 0 }',
        'src/ui/range-tabs.element.css': ':host { display: contents }',
        [`${LEGACY}/base.css`]: 'h2 { margin: 1px } :host { display: block }',
      }),
    ).toEqual([`h2   in src/ui/sheet.element.css, ${LEGACY}/base.css`]);
  });

  test('lets two frame files repeat a selector between them, as they still do', () => {
    expect(sharedSelectors({[`${LEGACY}/base.css`]: '.x { a: 1 }', [`${LEGACY}/phone.css`]: '.x { b: 1 }'})).toEqual(
      [],
    );
  });
});

describe('the files as written', () => {
  const folders = [LEGACY, KIT, 'src/ui', 'src/shell', 'src/devices', 'src/features'];
  const files = Object.fromEntries(
    folders.flatMap(folder => cssFiles(folder)).map(file => [file, readFileSync(join(ROOT, file), 'utf8')]),
  );

  test('no selector of a new layer is written in a second file', () => {
    expect(sharedSelectors(files)).toEqual([]);
  });

  test('every file of the kit is in the frame sheet: src/shell/frame-styles.ts imports it and joins it', () => {
    const text = readFileSync(join(ROOT, 'src/shell/frame-styles.ts'), 'utf8').replace(
      /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
      '',
    );
    const joined = /export const FRAME_CSS(?::\s*string)?\s*=\s*\[([^\]]*)\]/.exec(text)?.[1] ?? '';
    const missing = cssFiles(KIT).filter(file => {
      const name = /^import (\w+) from '(.+)';$/gm;
      const path = `../${file.replace(/^src\//, '')}?inline`;
      const id = [...text.matchAll(name)].find(m => m[2] === path)?.[1];
      return !id || !new RegExp(`\\b${id}\\b`).test(joined);
    });
    expect(missing).toEqual([]);
  });
});

// iOS 26 writes labels in sentence case (#390): the catalog's words are drawn as written, so no rule capitalises them.
describe('labels in sentence case', () => {
  test('no stylesheet writes text-transform: uppercase', () => {
    const offenders = [LEGACY, KIT, 'src/ui', 'src/shell', 'src/features']
      .flatMap(folder => cssFiles(folder))
      .filter(file => /text-transform:\s*uppercase/.test(readFileSync(join(ROOT, file), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
