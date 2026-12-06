// The people avatars' initials (`--avatar-ink` on `--avatar-fill`, and the away pair, tokens.css) hold 4.5:1, in the light theme and the dark one (audit 2026-12-06, new finding 2).
// The panel has one avatar colour per theme and state (home, away), so the list is those four pairs; <hp-who-avatars> and the stack's Who's home (`.sav`) both read them.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';

const TOKENS = readFileSync(fileURLToPath(new URL('../../src/ui/styles/tokens.css', import.meta.url)), 'utf8');
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = c => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

/** the value of a custom property in the blocks that declare it: the first is light's, the last is dark's */
const token = (name, theme) => {
  const all = [...TOKENS.matchAll(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`, 'g'))].map(m => m[1]);
  expect(all.length, `${name} is declared in light and dark`).toBeGreaterThanOrEqual(2);
  return hex(theme === 'dark' ? all[all.length - 1] : all[0]);
};

describe('the avatars’ initials', () => {
  for (const theme of ['light', 'dark'])
    for (const state of ['home', 'away'])
      test(`hold 4.5:1 on the ${state} avatar in the ${theme} theme`, () => {
        const [fill, ink] =
          state === 'home' ? ['--avatar-fill', '--avatar-ink'] : ['--avatar-away-fill', '--avatar-away-ink'];
        expect(ratio(token(ink, theme), token(fill, theme))).toBeGreaterThanOrEqual(4.5);
      });
});
