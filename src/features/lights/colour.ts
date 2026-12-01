// The colour row's table and arithmetic: which colour modes make a light colourful, the eight swatches, and the wheel's hue and saturation.
// Pattern: pure functions over plain numbers (Bernhardt, functional core); the wheel is the HSV disc Home Assistant's `hs_color` names (hue 0 to 360
// at the top, clockwise; saturation 0 to 100 from the centre out), and the warm white is the panel's own white scale (`kelvinRGB`, 2700 K).
// Must not: word anything (the model's keys do), read the clock, the DOM or `hass`, or send a command.
import {kelvinRGB} from '../../core/color.ts';

/** A colour as Home Assistant's `hs_color`: the hue in degrees, then the saturation in percent. */
export type Hs = readonly [hue: number, saturation: number];

/** The colour modes of a light that can show any colour; `color_temp`, `white`, `brightness` and `onoff` cannot. */
const COLOUR_MODES = ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'];

/** Whether a light's `supported_color_modes` holds a colour mode. */
export const hasColourMode = (modes: unknown): boolean =>
  Array.isArray(modes) && modes.some(mode => COLOUR_MODES.includes(String(mode)));

/** The panel's warm white: the colour temperature a lamp's wash and the Lights pills draw as the first of the whites. */
export const WARM_WHITE_K = 2700;

/** The swatches' keys, in the order they are drawn: the warm white first, then the colours around the wheel. */
export type SwatchKey = 'warmWhite' | 'red' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'pink';

/** `rgb(r,g,b)` to its hue and saturation, as the wheel names them. */
export function hsOfRgb(rgb: string): Hs {
  const [r, g, b] = rgb.match(/\d+/g)!.map(v => Number(v) / 255);
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  if (span === 0) return [0, 0];
  const sector = max === r ? ((g - b) / span + 6) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return [Math.round(sector * 60) % 360, Math.round((span / max) * 100)];
}

/** A hue and saturation at full value, as `rgb(r,g,b)`: what a swatch or the wheel's dot is painted in. */
export function rgbOfHs([hue, saturation]: Hs): string {
  const s = saturation / 100;
  const at = (n: number) => {
    const k = (n + hue / 60) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `rgb(${at(5)},${at(3)},${at(1)})`;
}

/** What a swatch is: its key, the colour it sends, and the colour it is painted in (the warm white is painted in the white scale itself). */
export interface Swatch {
  key: SwatchKey;
  hs: Hs;
  paint: string;
  /** The colour temperature the swatch sends to a light that takes one, in kelvin: the warm white only; the colours are hue and saturation alone. */
  kelvin?: number;
}

/** How far, in kelvin, a light's colour temperature may be from the warm white's and still show it: a light clamps it to its own range and rounds it. */
export const WARM_WHITE_SPREAD_K = 100;

const warm = kelvinRGB(WARM_WHITE_K);
const around = (key: SwatchKey, hue: number): Swatch => ({key, hs: [hue, 100], paint: rgbOfHs([hue, 100])});

/** The eight swatches, the warm white first. */
export const SWATCHES: readonly Swatch[] = [
  {key: 'warmWhite', hs: hsOfRgb(warm), paint: warm, kelvin: WARM_WHITE_K},
  around('red', 0),
  around('yellow', 50),
  around('green', 120),
  around('cyan', 180),
  around('blue', 240),
  around('purple', 280),
  around('pink', 330),
];

/** How far, in degrees of hue and points of saturation, a light's colour may be from a swatch's and still be that swatch: Home Assistant rounds what it stores. */
const SAME = 4;

/** Whether two colours are the same to the eye of a swatch: the hue as a circle, and any hue at no saturation. */
export function sameColour(a: Hs, b: Hs): boolean {
  const turn = Math.abs(a[0] - b[0]) % 360;
  const apart = Math.min(turn, 360 - turn);
  return Math.abs(a[1] - b[1]) <= SAME && (apart <= SAME || Math.max(a[1], b[1]) <= SAME);
}

/** The colour at a point of the wheel: `dx` and `dy` from its centre in pixels (y down), `radius` the disc's; the saturation stops at the rim. */
export function hsAt(dx: number, dy: number, radius: number): Hs {
  const hue = (Math.atan2(dx, 0 - dy) * 180) / Math.PI;
  return [Math.round((hue + 360) % 360) % 360, Math.round(Math.min(1, Math.hypot(dx, dy) / radius) * 100)];
}

/** Where a colour sits on the wheel, as fractions of its width from its left and its top (the dot's place). */
export function pointAt([hue, saturation]: Hs): {x: number; y: number} {
  const angle = (hue * Math.PI) / 180;
  const reach = saturation / 100 / 2;
  return {x: 0.5 + Math.sin(angle) * reach, y: 0.5 - Math.cos(angle) * reach};
}
