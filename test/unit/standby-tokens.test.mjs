// StandBy's token pin (spec 46, ADR 0060): the frame recolours the idle screen through a token scope on its overlay and one red multiply layer, so every
// colour or surface token the idle screen's elements read must be redeclared in that scope. A token left out draws dark on black under the light theme, or
// a light card the layer turns into a bright red slab. This reads the stylesheets as text and names the token that is missing.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';

const read = path =>
  readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** the stylesheets of what the idle screen shows: the clock, and the smart stack and its card */
const IDLE_SHEETS = [
  'src/features/clock/clock.element.css',
  'src/features/stack/smart-stack.element.css',
  'src/features/stack/stack-card.element.css',
  'src/shell/idle-screen.element.css',
];

// what the scope leaves alone: type, tracking, shape, focus, the number font and weight and the text scale are not colours; the status colours, the tile
// washes and glows and the palette's named colours (an avatar's) are colours the red layer turns into a shade of red, and nothing paints them over a large area
const NOT_SCOPED = [
  /^--type-/,
  /^--track-/,
  /^--shape-/,
  /^--focus-/,
  /^--f-/,
  /^--num-/,
  /^--tx$/,
  /^--(ok|warn|crit)$/,
  /^--tile-(wash|glow)-/,
  /^--m-(red|orange|amber|yellow|green|teal|cyan|blue|indigo|purple|pink|grey)$/,
];

const used = [
  ...new Set(IDLE_SHEETS.flatMap(path => [...read(path).matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]))),
].sort();

const frame = read('src/shell/frame/tabs.css');
const scope = (() => {
  const match = frame.match(/\.app\.standby \.idle\[data-asleep='clock'\]\s*\{([^}]*)\}/);
  if (!match) throw new Error("tabs.css has no `.app.standby .idle[data-asleep='clock']` block");
  return new Map([...match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
})();

describe('StandBy token scope', () => {
  test('the idle screen reads tokens (a sanity check of the reading)', () => {
    expect(used).toContain('--fg');
    expect(used).toContain('--hp-frost-card');
  });

  test.each(used.filter(name => !NOT_SCOPED.some(re => re.test(name))))(
    '%s, which the idle screen reads, is redeclared in the StandBy scope',
    name => {
      expect(scope.has(name), `${name} is missing from the StandBy scope in src/shell/frame/tabs.css`).toBe(true);
    },
  );

  test('the text is white and the surfaces paint nothing but a faint edge', () => {
    expect(scope.get('--fg')).toBe('#fff');
    for (const fill of ['--card', '--g-card', '--hp-frost-card']) expect(scope.get(fill), fill).toBe('transparent');
    for (const blur of ['--g-bd', '--m-bd', '--shadow']) expect(scope.get(blur), blur).toBe('none');
  });

  test('the red is a token of the kit, and no feature stylesheet knows StandBy', () => {
    expect(read('src/ui/styles/tokens.css')).toMatch(/--standby-red:\s*rgb\(/);
    for (const path of IDLE_SHEETS) expect(read(path), path).not.toMatch(/standby/i);
  });
});
