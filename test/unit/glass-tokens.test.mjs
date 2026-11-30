// The A2 rows of spec 30's "Values from the approved sketches" are tokens (src/ui/styles/tokens.css) and nothing else writes one (ADR 0042):
// the text, the tile's fill and blur, the rim, the shadow and the radii appear as literals in tokens.css alone, and the glass recipe reads them by name.
// Where a sketch and the token differ the token wins: the second text colour is #5d5852 in the sketch and #4f4a45 here, because #5d5852 was 4.3:1 on a sheet's rows over the dawn wallpaper (axe) and the spec lets a value that fails the check change in tokens.css.
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const strip = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const cssFiles = folder =>
  readdirSync(join(ROOT, folder), {withFileTypes: true}).flatMap(e =>
    e.isDirectory() ? cssFiles(`${folder}/${e.name}`) : e.name.endsWith('.css') ? [`${folder}/${e.name}`] : [],
  );
const files = Object.fromEntries(
  ['src'].flatMap(cssFiles).map(file => [file, strip(readFileSync(join(ROOT, file), 'utf8'))]),
);
const TOKENS = 'src/ui/styles/tokens.css';
// the same literal written for something else: the navigation layer's solid fill under More Contrast is white at .95 too
const UNRELATED = new Set(['src/shell/frame/glass.css|rgba(255, 255, 255, 0.95)']);

// the table's literals, light and dark
const LITERALS = {
  'text, first (light)': '#22201e',
  'text, second (light)': '#4f4a45',
  'text, first (dark)': '#f5f2ec',
  'text, second (dark)': '#c2bdb5',
  'tile fill (light)': 'rgba(255, 255, 255, 0.42)',
  'tile fill (dark)': 'rgba(28, 30, 40, 0.42)',
  'tile blur radius': '--glass-blur-radius: 28px;',
  'tile saturation': '--glass-saturation: 1.8;',
  'rim, top (light)': 'rgba(255, 255, 255, 0.95)',
  'rim, ring (light)': 'rgba(255, 255, 255, 0.55)',
  'rim, top (dark)': 'rgba(255, 255, 255, 0.24)',
  'rim, ring (dark)': 'rgba(255, 255, 255, 0.12)',
  shadow: '0 20px 44px -24px',
};

describe('the A2 rows of the approved sketches', () => {
  for (const [what, literal] of Object.entries(LITERALS)) {
    test(`${what} is a token and no other file writes ${literal}`, () => {
      expect(files[TOKENS], `${literal} is in tokens.css`).toContain(literal);
      const elsewhere = Object.entries(files)
        .filter(([file, css]) => file !== TOKENS && !UNRELATED.has(`${file}|${literal}`) && css.includes(literal))
        .map(([file]) => file);
      expect(elsewhere).toEqual([]);
    });
  }

  test('the radii are tokens: 26 px for a card, 24 px on a phone, 22 px for the header bar', () => {
    const tokens = files[TOKENS];
    expect(tokens).toMatch(/--glass-radius:\s*26px;/);
    expect(tokens).toMatch(/--glass-radius-phone:\s*24px;/);
    expect(tokens).toMatch(/--glass-radius-bar:\s*22px;/);
  });

  test('the type is the body face in two weights, as tokens', () => {
    expect(files[TOKENS]).toMatch(/--glass-weight:\s*600;/);
    expect(files[TOKENS]).toMatch(/--glass-weight-strong:\s*800;/);
  });

  test('the recipe reads every value by name: it writes no colour, no size and no blur of its own', () => {
    const recipe = files['src/ui/styles/glass.css'];
    // a colour literal, a pixel size or a blur() argument; the knobs' own resting values (0%, 1, transparent) and the 135 degree angle are not values of the table
    expect(recipe.match(/#[0-9a-f]{3,8}\b|rgba?\(|\d+px|blur\(/gi)).toBeNull();
  });
});

// the A6 rows: the weather hero's sky is a token, in light and dark, and the card that wears it reads it by name
const A6 = {
  'sky (light)': '#7fb1e6 0%, #b8d6f2 55%, #e9e2d6 100%',
  'sky (dark)': '#0f1730 0%, #1c2547 55%, #2a2433 100%',
};

describe('the A6 rows of the approved sketches', () => {
  for (const [what, literal] of Object.entries(A6)) {
    test(`the weather hero's ${what} is a token and no other file writes it`, () => {
      expect(files[TOKENS], `${literal} is in tokens.css`).toContain(literal);
      const elsewhere = Object.entries(files)
        .filter(([file, css]) => file !== TOKENS && css.includes(literal))
        .map(([file]) => file);
      expect(elsewhere).toEqual([]);
    });
  }

  test('the Home pane paints the hero from the token, and the header bar takes the recipe radius and fill by name', () => {
    expect(files['src/shell/home-pane.css']).toContain('--hp-fill: var(--hero-sky)');
    const header = files['src/shell/header.css'];
    expect(header).toContain('var(--glass-radius-bar)');
    expect(header).toContain('var(--glass-fill)');
    expect(header).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
