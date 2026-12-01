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

// Spec 43, Controls 1 (#768): the sink, the recessed well of a control. glass.css draws it from tokens (it writes no colour or size, the test above), and tokens.css holds the values.
describe('the sink: a well dug into a card', () => {
  const recipe = files['src/ui/styles/glass.css'];
  const tokens = files[TOKENS];
  /** the body of the first rule whose selector is exactly `selector` */
  const rule = (css, selector) => {
    const at = css.indexOf(`${selector} {`);
    return at < 0 ? undefined : css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  };
  const mediaBody = (css, query) => {
    const at = css.indexOf(query);
    return css.slice(at, css.indexOf('\n  }', at));
  };

  test('under .app.gl it is the control well with the rim inverted: a dark hairline inside the top edge, a light one inside the bottom, each scaled by --hp-rim', () => {
    const sink = rule(recipe, '.app.gl .sink');
    expect(sink, 'a `.app.gl .sink` rule').toBeDefined();
    expect(sink).toContain('var(--control-well)');
    expect(sink).toContain('var(--hp-wash-layer)');
    expect(sink).toMatch(
      /var\(--glass-sink-rim-top-geometry\)\s+color-mix\(in srgb, var\(--glass-sink-rim-top\) calc\(var\(--hp-rim, 1\) \* 100%\), transparent\)/,
    );
    expect(sink).toMatch(
      /var\(--glass-sink-rim-bottom-geometry\)\s+color-mix\(in srgb, var\(--glass-sink-rim-bottom\) calc\(var\(--hp-rim, 1\) \* 100%\), transparent\)/,
    );
  });

  test('it has no lift and no blur, and no tone wash unless the control sets one', () => {
    const sink = rule(recipe, '.app.gl .sink');
    expect(sink).not.toMatch(/--glass-lift|--hp-lift|--hp-frost-card|--glass-blur(?!-)/);
    expect(sink).toMatch(/backdrop-filter:\s*none/);
    // the wash layer is the recipe's, and at rest (--hp-wash 0%, --hp-tone transparent) it paints nothing
    expect(recipe).toMatch(
      /\.hp-glass,\s*\.hp-glass-well,\s*\.sink\s*\{[^}]*--hp-wash-layer:[^}]*var\(--hp-wash, 0%\)/,
    );
  });

  test('glass off and Material draw it as the solid second card colour', () => {
    expect(recipe).toMatch(/\n\.sink\s*\{\s*background:\s*var\(--hp-wash-layer\), var\(--card2\);/);
    expect(recipe).toMatch(/\.app\[data-design='material'\] \.sink\s*\{\s*background:\s*var\(--card2\);/);
  });

  test('the rim is dark above and light below, in the light and the dark theme, and the values are tokens', () => {
    for (const literal of [
      '--glass-sink-rim-top-geometry: inset 0 1px 0;',
      '--glass-sink-rim-bottom-geometry: inset 0 -1px 0;',
      '--glass-sink-rim-top: rgba(0, 0, 0, 0.16);',
      '--glass-sink-rim-bottom: rgba(255, 255, 255, 0.6);',
      '--glass-sink-rim-top: rgba(0, 0, 0, 0.45);',
      '--glass-sink-rim-bottom: rgba(255, 255, 255, 0.12);',
    ]) {
      expect(tokens, literal).toContain(literal);
    }
  });

  test('the well is a faint veil, rgb(0 0 0 / 0.06) in light and rgb(255 255 255 / 0.06) in dark', () => {
    expect(tokens).toContain('--control-well: rgb(0 0 0 / 0.06);');
    expect(tokens).toContain('--control-well: rgb(255 255 255 / 0.06);');
  });

  test('under Reduce Transparency, and More Contrast, the well is opaque: the solid second card colour', () => {
    expect(mediaBody(recipe, '@media (prefers-reduced-transparency: reduce)')).toContain(
      '--control-well: var(--card2);',
    );
    expect(mediaBody(recipe, '@media (prefers-contrast: more)')).toContain('--control-well: var(--card2);');
  });
});
