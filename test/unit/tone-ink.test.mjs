// The tones' text colours (`--tone-ink-heat`, `--tone-ink-cool`, tokens.css) hold 4.5:1 over the ground a setpoint's figure can sit on: the glass over the lightest
// ground the wallpaper's veil leaves in the light theme, and over the darkest in the dark one (spec 43, Controls 9). The grounds are the tile fill (white at 42% in the light theme, the dark card at 42% in the dark one) over the lightest and the darkest plain wallpaper, with the veil's own floor: the figures are the same ones `test/e2e/wallpaper-contrast.spec.ts` measures in pixels.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';

const TOKENS = readFileSync(fileURLToPath(new URL('../../src/ui/styles/tokens.css', import.meta.url)), 'utf8');
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = c => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const over = (top, alpha, ground) => top.map((c, i) => c * alpha + ground[i] * (1 - alpha));

/** the value of a custom property in the nth block that declares it: the first is light's, the last is dark's */
const token = (name, which) => {
  const all = [...TOKENS.matchAll(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`, 'g'))].map(m => m[1]);
  return hex(which === 'dark' ? all[all.length - 1] : all[0]);
};

// light: the lightest grounds the veil allows are white wallpaper and the veil's own 244, 240, 234 floor at lum .68 (a mid grey 0.68 is about 214); dark: black and the dark veil's floor
const GROUNDS = {
  light: [over([255, 255, 255], 0.42, [255, 255, 255]), over([255, 255, 255], 0.42, [214, 210, 204])],
  dark: [over([28, 30, 40], 0.42, [0, 0, 0]), over([28, 30, 40], 0.42, [32, 36, 48])],
};

describe('the tones’ ink', () => {
  for (const theme of ['light', 'dark'])
    for (const tone of ['heat', 'cool'])
      test(`${tone} holds 4.5:1 on the ${theme} glass`, () => {
        const ink = token(`--tone-ink-${tone}`, theme);
        for (const ground of GROUNDS[theme]) expect(ratio(ink, ground)).toBeGreaterThanOrEqual(4.5);
      });
});
