// Shape and motion are tokens (#459, docs/design.md "Shape and motion"): a corner radius is a `--shape-*` and an easing a `--motion-*`,
// declared once on `.app` in src/ui/styles/tokens.css, so a second design language redefines them in one place. This test keeps it so:
// it reads every stylesheet under src/ (the .css files and the css`` templates in .ts files, comments removed) and fails on a literal
// pixel `border-radius` (0, 50% and `inherit` are not shape: they are "square", "a circle" and "the parent's"), on a `cubic-bezier(...)`
// or a `linear(...)` spring outside tokens.css, on a bare `0.2s ease` (a duration and a curve are `--motion-fade-ms` and `--motion-fade`), on a
// press `scale(0.9x)` that is not a token (the Material design scales nothing), and on a `var(--shape-x)` or `var(--motion-x)` that tokens.css does
// not declare (a typo would leave the rule without a radius or a transition, and no screenshot would say which). The Material design (#463)
// redefines the role tokens in its own block of tokens.css; the test reads the Apple tokens (the first declarations) as the role set.
import {test, expect, describe} from 'vitest';
import {readFileSync, readdirSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TOKENS = 'src/ui/styles/tokens.css';
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

const walk = dir =>
  readdirSync(dir, {withFileTypes: true}).flatMap(entry =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
const files = walk(join(ROOT, 'src')).map(f => relative(ROOT, f));

// every stylesheet: a .css file whole, a .ts file's css`...` templates
const sheets = files.flatMap(file => {
  const text = readFileSync(join(ROOT, file), 'utf8');
  if (file.endsWith('.css')) return [{file, css: stripComments(text)}];
  if (!file.endsWith('.ts')) return [];
  return [...text.matchAll(/\bcss`([^`]*)`/g)].map(m => ({file, css: stripComments(m[1])}));
});

const lineOf = (css, index) => css.slice(0, index).split('\n').length;
const find = (pattern, skip = () => false) =>
  sheets
    .filter(({file}) => !skip(file))
    .flatMap(({file, css}) =>
      [...css.matchAll(pattern)].map(m => `${file} (line ${lineOf(css, m.index)}): ${m[0].trim()}`),
    );

test('the scan sees the panel: the stylesheets are found, and tokens.css declares the shape scale', () => {
  expect(sheets.length).toBeGreaterThan(60);
  const tokens = readFileSync(join(ROOT, TOKENS), 'utf8');
  expect(tokens).toMatch(/--shape-card: 22px;/);
  expect(tokens).toMatch(/--motion-standard: cubic-bezier\(/);
});

test('no border-radius is a literal pixel value: it is a --shape-* token (0, 50% and inherit stay)', () => {
  // a literal in any corner of the shorthand counts: `30px 30px 0 0` must be `var(--shape-sheet) var(--shape-sheet) 0 0`
  expect(
    find(
      /border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius:[^;}]*\b\d*\.?\d+(?:px|rem|em)\b[^;}]*/g,
    ),
  ).toEqual([]);
});

test('no cubic-bezier literal stays outside the token declarations', () => {
  expect(find(/cubic-bezier\(/g, file => file === TOKENS)).toEqual([]);
});

const MATERIAL_BLOCK = /\.app\[data-design='material'\]\s*\{[^}]*\}/g;
// Reduce Motion zeroes spec 43's short durations in one block that restates them for both designs: it redeclares, it does not declare a role
const REDUCE_MOTION_BLOCK = /@media \(prefers-reduced-motion: reduce\)\s*\{[^{}]*\{[^}]*\}\s*\}/g;
// Declared by Controls 1 (#768) ahead of the controls that read them (spec 43, #769 to #779): a role no rule reads is normally a role that was never drawn, and these
// are drawn by the tickets after it. A ticket that starts reading one takes it off this list; none may be added here for a role nothing will ever read.
const AHEAD_OF_THEIR_CONTROLS = [
  '--shape-knob',
  '--motion-exit',
  '--motion-morph',
  '--motion-micro-ms',
  '--motion-state-ms',
  '--motion-expand-ms',
  '--motion-morph-ms',
  '--motion-hold-ms',
  '--motion-sheet-slide-ms',
];
const tokenNames = css => [...css.matchAll(/^\s*(--(?:shape|motion)-[a-z0-9-]+):/gm)].map(m => m[1]);

test('no linear() spring and no bare duration with a curve stays outside the token declarations', () => {
  expect(find(/\blinear\(/g, file => file === TOKENS)).toEqual([]);
  expect(find(/\b0\.2s ease\b(?!-)/g, file => file === TOKENS)).toEqual([]);
});

test('a press never writes a literal scale: it is a --press-scale token, which Material sets to 1', () => {
  expect(find(/(?<!translateY\([^)]*\) )transform:\s*scale\(0\.[89]\d*\)/g)).toEqual([]);
  expect(readFileSync(join(ROOT, TOKENS), 'utf8')).toMatch(/--press-scale: 1;/);
});

test('every --shape-* and --motion-* a rule reads is declared in tokens.css, each role once on .app', () => {
  const tokens = stripComments(readFileSync(join(ROOT, TOKENS), 'utf8'));
  const material = (tokens.match(MATERIAL_BLOCK) ?? []).join('\n');
  const apple = tokens.replace(REDUCE_MOTION_BLOCK, '').replace(MATERIAL_BLOCK, '');
  const roles = tokenNames(apple);
  expect(new Set(roles).size).toBe(roles.length);
  // the Material block redefines roles and adds its own scale and springs
  const declared = [...roles, ...tokenNames(material)];
  const used = new Set(
    sheets.flatMap(({css}) => [...css.matchAll(/var\((--(?:shape|motion)-[a-z0-9-]+)\)/g)].map(m => m[1])),
  );
  expect([...used].filter(name => !declared.includes(name))).toEqual([]);
  // and no role is declared for nothing: a token no rule reads is a role that was never drawn
  expect(roles.filter(name => !used.has(name) && !AHEAD_OF_THEIR_CONTROLS.includes(name))).toEqual([]);
  // Material answers for every role the Apple look declares and no rule reads from the scale (a role it leaves alone is the same in both designs)
  const redefined = new Set(tokenNames(material));
  const kept = roles.filter(name => !redefined.has(name));
  expect(kept.every(name => /^--shape-(?:track|bar)/.test(name))).toBe(true);
});

test("a rule reads a role, never Material's scale (--shape-large and the rest are for tokens.css to map)", () => {
  expect(
    find(
      /var\(--shape-(?:extra-small|small|medium|large|large-increased|extra-large|extra-large-increased|full)\)/g,
      file => file === TOKENS,
    ),
  ).toEqual([]);
});

test('the focus ring and what floats are tokens: no literal focus outline, no literal drop shadow', () => {
  // (a selection marker or an edge, like a chosen seed's or the configuration card's, is not the focus ring)
  expect(find(/outline:\s*[\d.]+px\s+solid\s+var\(--(?:c-home|focus)\)/g)).toEqual([]);
  // a drop shadow is an offset, a blur and black; a ring (no blur) and a glow in a colour are not elevation
  expect(
    find(
      /(?:box-shadow:|,)\s*(?:0|-?[\d.]+px)\s+(?:0|-?[\d.]+px)\s+[1-9][\d.]*px(?:\s+-?[\d.]+px)?\s+rgba?\(0\b/g,
      file => file === TOKENS,
    ),
  ).toEqual([]);
});

// Spec 43, Controls 1 (#768): GlassHome's ease-out vocabulary. Every value is the ticket's, written once in tokens.css; Material maps the new roles to its own scale.
const declaredIn = (css, name) => css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'))?.[1].trim();

describe("GlassHome's ease-out motion vocabulary (spec 43)", () => {
  const tokens = stripComments(readFileSync(join(ROOT, TOKENS), 'utf8'));
  const material = (tokens.match(MATERIAL_BLOCK) ?? []).join('\n');
  const apple = tokens.replace(REDUCE_MOTION_BLOCK, '').replace(MATERIAL_BLOCK, '');

  test('the easings: standard and morph ease out, exit falls away, the switch knob is the one overshoot, the other springs are the standard curve', () => {
    expect(declaredIn(apple, '--motion-standard')).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
    expect(declaredIn(apple, '--motion-exit')).toBe('cubic-bezier(0.4, 0, 1, 1)');
    expect(declaredIn(apple, '--motion-morph')).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
    expect(declaredIn(apple, '--motion-spring')).toBe('cubic-bezier(0.34, 1.56, 0.64, 1)');
    for (const name of ['--motion-sheet-spring', '--motion-pop', '--motion-overshoot']) {
      expect(declaredIn(apple, name), name).toBe('var(--motion-standard)');
    }
    // the only curve that overshoots (a control point above 1) is the knob's
    const overshooting = [...apple.matchAll(/^\s*(--motion-[a-z-]+):\s*cubic-bezier\(([^)]*)\)/gm)]
      .filter(([, , points]) => points.split(',').some(point => Number(point) > 1))
      .map(([, name]) => name);
    expect(overshooting).toEqual(['--motion-spring']);
  });

  test('the durations: the short scale, the press, the switch and the sheet', () => {
    const ms = {
      '--motion-micro-ms': '120ms',
      '--motion-state-ms': '160ms',
      '--motion-expand-ms': '200ms',
      '--motion-morph-ms': '300ms',
      '--motion-hold-ms': '250ms',
      '--motion-sheet-slide-ms': '500ms',
      '--motion-press-ms': '120ms',
      '--motion-switch-ms': '300ms',
      '--motion-sheet-ms': '300ms',
    };
    for (const [name, value] of Object.entries(ms)) expect(declaredIn(apple, name), name).toBe(value);
  });

  test('every press dips the same 3 %, an icon more, and Material scales nothing', () => {
    for (const name of ['--press-scale', '--press-scale-cell', '--press-scale-tile']) {
      expect(declaredIn(apple, name), name).toBe('0.97');
    }
    expect(declaredIn(apple, '--press-scale-icon')).toBe('0.86');
    for (const name of ['--press-scale', '--press-scale-cell', '--press-scale-tile', '--press-scale-icon']) {
      expect(declaredIn(material, name), name).toBe('1');
    }
  });

  test('Material defines every role the new vocabulary adds, so no rule reads an undefined token', () => {
    const redefined = tokenNames(material);
    for (const name of AHEAD_OF_THEIR_CONTROLS) expect(redefined, name).toContain(name);
    expect(declaredIn(material, '--shape-knob')).toBe('var(--shape-full)');
  });

  test('Reduce Motion zeroes the short scale in one place, for both designs', () => {
    const blocks = tokens.match(REDUCE_MOTION_BLOCK) ?? [];
    expect(blocks).toHaveLength(1);
    const zeroed = [...blocks[0].matchAll(/(--motion-[a-z-]+-ms):\s*0ms;/g)].map(m => m[1]);
    expect(zeroed.sort()).toEqual(
      [
        '--motion-micro-ms',
        '--motion-state-ms',
        '--motion-expand-ms',
        '--motion-morph-ms',
        '--motion-hold-ms',
        '--motion-sheet-slide-ms',
      ].sort(),
    );
    expect(blocks[0]).toMatch(/\.app\[data-design='material'\]/);
  });

  test('the knob and the control tokens are declared with the values of the ticket', () => {
    expect(declaredIn(apple, '--shape-knob')).toBe('12px');
    expect(declaredIn(apple, '--control-h')).toBe('28px');
    expect(declaredIn(apple, '--control-knob')).toBe('#fff');
    expect(declaredIn(apple, '--control-knob-off')).toBe('color-mix(in srgb, var(--control-knob) 72%, transparent)');
    expect(declaredIn(apple, '--control-knob-edge')).toBe(
      '0 2px 5px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.35), inset 0 -2px 3px rgb(0 0 0 / 0.2)',
    );
    expect(declaredIn(apple, '--control-on')).toBe('var(--accent, var(--c-ev))');
    // the two that differ by theme are declared twice, a light value and a dark one
    for (const name of ['--control-destructive', '--control-well']) {
      expect([...apple.matchAll(new RegExp(`^\\s*${name}:`, 'gm'))], name).toHaveLength(2);
    }
    expect(declaredIn(apple, '--tile-wash-cool')).toMatch(/^rgba\(\d+, \d+, \d+, 0\.38\)$/);
  });
});
