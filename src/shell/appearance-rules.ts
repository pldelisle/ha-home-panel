// The appearance rules as pure functions: dark or light (by the device, the sun or the clock), which wallpaper (none under Material), how dense the glass, how large the text, where the dock sits and what it takes from the page.
// Pattern: functional core (Bernhardt, Boundaries): the controller gathers the settings, the media queries, the sun and
// the probe; these decide. They are the legacy class's `applyTheme`, `applyGlass` and `applyText` with the reads taken out.
// Must not: read a setting, a media query, the store or the DOM, or return anything but plain values.

import {photoId, photoUrl} from '../core/photo.ts';
import type {Dock} from '../core/dock.ts';
import {TEXT_SCALES} from '../core/settings-choices.ts';
import {inNight, untilNightEdge} from '../core/sleep.ts';

/** The wallpapers the Glass setting offers besides None; `sky` is picked from the time of day and the weather. */
const WALLPAPERS: readonly string[] = ['dawn', 'lake', 'meadow', 'ember', 'aurora', 'sand', 'sky'];

// The Text size choices that fix the scale are core/settings-choices.ts's steps; `auto` follows the device (see `textScale`).

// The scale from which the frame is told the text is large (`txl`), so a row that no longer fits can wrap.
const LARGE_TEXT = 1.25;

// The densest glass (transparency 0) and how much each level of transparency lightens it: 50 is 1, 100 is 0.2.
const DENSEST = 1.8;
const PER_LEVEL = 0.016;

// The text probe is set in the system body font, which is 17 px at the device's default size.
const BODY_PX = 17;
const MAX_AUTO_SCALE = 1.6;

/** The look's keys the theme rule reads. */
export interface ThemeLook {
  /** `light`, `dark`, `auto`, `sun` or `times` (core/look.ts). */
  theme: string;
  /** `HH:MM`, the window of `times`; empty when none was chosen. */
  darkFrom: string;
  darkTo: string;
}

/** What the rule reads besides the look: the device's scheme, the sun, the time and Home Assistant's time zone. */
export interface ThemeContext {
  /** The device asks for dark (`prefers-color-scheme`). */
  deviceDark: boolean;
  /** `sun.sun` is `below_horizon`; null when the house has no sun entity. */
  sunBelow: boolean | null;
  now: number;
  timeZone: string;
}

/**
 * Dark or light (spec 41, D7): `light` and `dark` hold; `auto` is the device's; `sun` is dark while the sun is down (the device's where the house has no sun
 * entity); `times` is dark from `darkFrom` to `darkTo` in Home Assistant's time zone, across midnight when `darkFrom` is later, and never when the two are
 * the same or either is empty. Anything else is light.
 */
export function isDark(
  {theme, darkFrom, darkTo}: ThemeLook,
  {deviceDark, sunBelow, now, timeZone}: ThemeContext,
): boolean {
  switch (theme) {
    case 'dark':
      return true;
    case 'auto':
      return deviceDark;
    case 'sun':
      return sunBelow ?? deviceDark;
    case 'times':
      return inNight(darkFrom, darkTo, now, timeZone);
    default:
      return false;
  }
}

/** When the theme next changes by the clock: the next end of `times`'s window, or null for every other theme (the sun's changes come with its state). */
export function nextThemeChange({theme, darkFrom, darkTo}: ThemeLook, now: number, timeZone: string): Date | null {
  if (theme !== 'times') return null;
  const wait = untilNightEdge(darkFrom, darkTo, now, timeZone);
  return wait === null ? null : new Date(now + wait);
}

/**
 * The wallpaper the Glass setting shows, or null for glass off; `sky` asks for the sky's pick only when it is chosen.
 * Glass is the Apple design's: under Material there is none, whatever the setting holds (which is kept for the way back).
 */
export function glassWallpaper(glass: string, sky: () => string, design = 'apple'): string | null {
  if (design === 'material' || !WALLPAPERS.includes(glass)) return null;
  return glass === 'sky' ? sky() : glass;
}

/**
 * The picture that is the wallpaper, or null, when glass is on: the person's own photo when the Wallpaper setting is `image:<id>` (spec 41, D9), drawn exactly as the house
 * picture is; else the house picture of the config (the day's in light, the night's in dark), when the config has not turned the role off with `wallpaper: none` and the
 * person has not chosen a glass wallpaper over it (`chosen` is the Wallpaper setting: `glass` is that choice, `house` or nothing chosen keep the picture). Null leaves the
 * glass wallpaper of the Glass setting, and the Sky.
 */
export function wallPicture(
  house: {day: string | null; night: string | null} | null,
  wallpaper: 'house' | 'none',
  chosen: string,
  glassOn: boolean,
  dark: boolean,
): string | null {
  if (!glassOn) return null;
  const photo = photoId(chosen);
  if (photo !== null) return photoUrl(photo);
  if (!houseOffered(house, wallpaper) || chosen === 'glass') return null;
  return (dark ? (house?.night ?? house?.day) : (house?.day ?? house?.night)) || null;
}

/** Whether the config offers its house picture as a wallpaper: it names one, and has not turned the role off with `wallpaper: none`. */
export function houseOffered(
  house: {day: string | null; night: string | null} | null,
  wallpaper: 'house' | 'none',
): boolean {
  return Boolean(house && wallpaper !== 'none' && (house.day || house.night));
}

/** The fill-alpha multiplier (`--g-m`) for a transparency level of 0 to 100: 0 is 1.8 times denser, 50 is 1, 100 is 0.2. */
export function glassDensity(level: number): number {
  return DENSEST - level * PER_LEVEL;
}

/** Whether a scale is large text (1.25 or more): a row that no longer fits may wrap. */
export function isLargeText(scale: number): boolean {
  return scale >= LARGE_TEXT;
}

/** The text scale (`--tx`): fixed by the setting, or on auto the probe's size over the body size, from 1 to 1.6. */
export function textScale(text: string, probePx: number): number {
  const fixed = TEXT_SCALES.get(text);
  if (fixed !== undefined) return fixed;
  if (text !== 'auto') return 1;
  return Math.min(MAX_AUTO_SCALE, Math.max(1, (probePx || BODY_PX) / BODY_PX));
}

// The side dock's sizes as tokens.css writes them (`--dock-side-w`, `--dock-side-w-labels-max`, `--dock-side-edge`, `--dock-side-air`): the dock's scale is the text size up to one and a half times.
// A test reads the tokens and holds these to them.
const SIDE_W = 64;
const SIDE_LABELS_MAX = 264;
const DOCK_EDGE = 20;
const DOCK_AIR = 24;
const MAX_DOCK_SCALE = 1.5;

/**
 * Where the dock is drawn: the place the setting names, on a tablet under Liquid Glass; at the bottom otherwise. A phone always keeps its bottom bar (the stored choice stays for a
 * tablet), and Material keeps its rail and bar. The side is the left edge only (ADR 0048).
 */
export function dockLayout(dock: Dock, design: string, compact: boolean): Dock {
  return dockChoosable(design, compact) ? dock : 'bottom';
}

/** Whether the Navigation choice is the person's to make here: on a tablet under Liquid Glass; Material keeps its rail and bar, and a phone its bar. */
export function dockChoosable(design: string, compact: boolean): boolean {
  return design !== 'material' && !compact;
}

/**
 * What the side dock takes from the page's width on the left, in pixels: its column (the named one at its widest, so the answer does not move with a language), the gap at the
 * edge and the air beside it; nothing for the bottom dock. The safe area is not counted. The wide layout subtracts it, so it measures the pane and not the window.
 */
export function dockInset(layout: Dock, scale: number): number {
  if (layout === 'bottom') return 0;
  const column = layout === 'side' ? SIDE_W : SIDE_LABELS_MAX;
  return column * Math.min(scale, MAX_DOCK_SCALE) + DOCK_EDGE + DOCK_AIR;
}
