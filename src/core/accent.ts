// A person's own accent colour, made readable: the colour they picked, its lightness moved in OKLab only as far as it takes for the accent to hold 3:1
// against the theme's card and for the text on it (black or white, whichever is better) to hold 4.5:1 (spec 41, D8).
// Pattern: pure function over values (functional core, Bernhardt, Boundaries); the thresholds are WCAG 2.2's (1.4.11 non-text contrast, 1.4.3 text).
// Must not: read the DOM, a computed style or a setting; the card colours are the tokens' (tokens.css `--card`), passed in by name of the theme.

import {contrastRatio, oklabLightness, withLightness} from './color.ts';

/** The theme's card colour (tokens.css `--card`, light and dark): what the accent must stand out from. */
export const ACCENT_CARD = {light: '#ffffff', dark: '#2f2d2a'} as const;

/** The accent the panel draws, the text colour on it, and whether the picked colour had to be moved to get there. */
export interface SafeAccent {
  color: string;
  on: '#000000' | '#ffffff';
  adjusted: boolean;
}

const NON_TEXT = 3;
const TEXT = 4.5;
const STEP = 0.005;

// black or white, whichever reads better on the colour
const onColour = (color: string): SafeAccent['on'] =>
  contrastRatio(color, '#000000') >= contrastRatio(color, '#ffffff') ? '#000000' : '#ffffff';

const readable = (color: string, card: string): boolean =>
  contrastRatio(color, card) >= NON_TEXT && contrastRatio(color, onColour(color)) >= TEXT;

/**
 * The picked `#rrggbb` accent as the panel draws it in a theme: unchanged when it already holds both contrasts, else the nearest lightness that does,
 * darker on the light card and lighter on the dark one. A value that is not `#rrggbb` is taken as given (the settings parse it before).
 */
export function safeAccent(hex: string, dark: boolean): SafeAccent {
  const color = hex.toLowerCase();
  const card = dark ? ACCENT_CARD.dark : ACCENT_CARD.light;
  if (readable(color, card)) return {color, on: onColour(color), adjusted: false};
  // walk the lightness toward the far end, which always holds (black on the light card with white text on it, white on the dark one with black):
  // the walk is clamped to it, so it always returns
  for (let lightness = oklabLightness(color); ;) {
    lightness = dark ? Math.min(1, lightness + STEP) : Math.max(0, lightness - STEP);
    const moved = lightness === (dark ? 1 : 0) ? (dark ? '#ffffff' : '#000000') : withLightness(color, lightness);
    if (readable(moved, card) || moved === '#ffffff' || moved === '#000000')
      return {color: moved, on: onColour(moved), adjusted: true};
  }
}
