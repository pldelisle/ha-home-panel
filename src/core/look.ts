// The look: the closed set of settings that follow a person, how a stored value is read back, whose value wins, and the once-per-browser migration.
// Pattern: functional core (Bernhardt, Boundaries): the shell reads the browser's storage, the person's user data and the house's system data, these decide;
// parse at the edge, so a bad value is absent and never thrown (King, Parse, don't validate). Spec 41, "The look model"; ADR 0050.
// The browser keeps the look in the settings' own keys (its choices under "Only on this screen", and the copy that paints the first frame): `lookOfSettings`
// and `settingsOfLook` translate between the two shapes, where the wallpaper is two settings (`wallpaperChoice` and `glass`) and one key of the look.
// Must not: read storage, `hass` or the DOM, write anything, or hold a setting of the device (sleep, night, presence, start page, kiosk: ADR 0051).

import {parseBlur, type Blur} from './blur.ts';
import {parseSeed} from './seeds.ts';
import {TEXT_SCALES} from './settings-choices.ts';
import type {Settings, WallpaperChoice} from './settings.ts';

/** The look: what follows a person from one device to the next. */
export interface Look {
  /** `light`, `dark`, `auto` (the device's), `sun` (dark while the sun is down) or `times` (dark from `darkFrom` to `darkTo`). */
  theme: string;
  /** `HH:MM`, 24 hours; read only when `theme` is `times`. Empty when none was chosen. */
  darkFrom: string;
  darkTo: string;
  /** `apple` (Liquid Glass) or `material`. */
  design: string;
  /** Material's seed id (`core/seeds.ts`). */
  seed: string;
  /** A `#rrggbb` accent, or null for the panel's own. */
  accent: string | null;
  /** The wallpaper: a built-in id, `sky`, `house` or `image:<id>`; null until chosen, when the glass choice (and the config's house picture) draw it as today. */
  wallpaper: string | null;
  /** The glass wallpaper of today's settings (`none`, a built-in id or `sky`). */
  glass: string;
  /** Glass transparency, 0 to 100. */
  glassLevel: number;
  /** `solid` or `glass`. */
  cards: string;
  /** The surface: `live` (Glass), `light` (Frosted) or `off` (Paper). */
  blur: Blur;
  /** `auto` or a text step (`core/settings-choices.ts`). */
  text: string;
}

export const LOOK_KEYS = [
  'theme',
  'darkFrom',
  'darkTo',
  'design',
  'seed',
  'accent',
  'wallpaper',
  'glass',
  'glassLevel',
  'cards',
  'blur',
  'text',
] as const satisfies readonly (keyof Look)[];

/** Whose a choice of the look is: the person's (the default) or this device's ("Only on this screen"). */
export type Scope = 'person' | 'device';

const THEMES = ['light', 'dark', 'auto', 'sun', 'times'];
const DESIGNS = ['apple', 'material'];
const CARDS = ['solid', 'glass'];
/** The panel's own wallpapers, the names the Settings popup offers (`none` is no wallpaper). */
const BUILT_IN_WALLPAPERS = ['none', 'dawn', 'lake', 'meadow', 'ember', 'aurora', 'sand'];
const GLASSES = [...BUILT_IN_WALLPAPERS, 'sky'];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE = /^image:[\w-]+$/;

/** The look of a browser that has stored nothing: exactly what `createSettings` returns for an empty storage, and no accent, wallpaper or dark times. */
export function DEFAULT_LOOK(deviceDesign: 'apple' | 'material' = 'apple'): Look {
  return {
    theme: 'auto',
    darkFrom: '',
    darkTo: '',
    design: deviceDesign,
    seed: parseSeed(null),
    accent: null,
    wallpaper: null,
    glass: 'dawn',
    glassLevel: 50,
    cards: 'solid',
    blur: parseBlur(null),
    text: 'auto',
  };
}

const oneOf =
  (values: readonly string[]) =>
  (v: unknown): string | undefined =>
    typeof v === 'string' && values.includes(v) ? v : undefined;

const matching =
  (pattern: RegExp) =>
  (v: unknown): string | undefined =>
    typeof v === 'string' && pattern.test(v) ? v : undefined;

/** A parser of the settings module that turns a bad value into its default, used so that a bad value is absent instead: the value is kept only if it reads back as itself. */
const roundTrip =
  (parse: (v: string) => string) =>
  (v: unknown): string | undefined =>
    typeof v === 'string' && parse(v) === v ? v : undefined;

const PARSERS: {[K in keyof Look]: (v: unknown) => Look[K] | undefined} = {
  theme: oneOf(THEMES),
  darkFrom: matching(TIME),
  darkTo: matching(TIME),
  design: oneOf(DESIGNS),
  seed: roundTrip(parseSeed),
  accent: v => matching(HEX)(v)?.toLowerCase(),
  wallpaper: v => oneOf([...GLASSES, 'house'])(v) ?? matching(IMAGE)(v),
  glass: oneOf(GLASSES),
  glassLevel: v => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100 ? v : undefined),
  cards: oneOf(CARDS),
  blur: roundTrip(parseBlur) as (v: unknown) => Blur | undefined,
  text: v => (v === 'auto' || (typeof v === 'string' && TEXT_SCALES.has(v)) ? v : undefined),
};

/** A stored look read back: each key by its own rule, a bad value absent, an unknown key ignored; anything that is not an object is an empty look. Never throws. */
export function parseLook(raw: unknown): Partial<Look> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const look: Partial<Record<keyof Look, unknown>> = {};
  for (const key of LOOK_KEYS) {
    if (!Object.hasOwn(source, key)) continue;
    const value = PARSERS[key](source[key]);
    if (value !== undefined) look[key] = value;
  }
  return look as Partial<Look>;
}

/** The look in force, per key: the device's (null unless "Only on this screen" is on), else the person's, else the house's, else the default. */
export function resolveLook(
  device: Partial<Look> | null,
  person: Partial<Look> | null,
  house: Partial<Look> | null,
  defaults: Look,
): Look {
  const look = {...defaults} as Record<keyof Look, unknown>;
  for (const key of LOOK_KEYS) {
    const owner = [device, person, house].find(o => o?.[key] !== undefined);
    if (owner) look[key] = owner[key];
  }
  return look as unknown as Look;
}

export interface MigrationInput {
  /** The scope this browser stored, or null when it never stored one. */
  scopeStored: Scope | null;
  /** The look this browser's storage holds today. */
  browser: Partial<Look>;
  /** The person's saved look, or null when they have none. */
  person: Partial<Look> | null;
}

export interface Migration {
  scope: Scope;
  /** The look to write to the person's user data, or null when nothing is written. */
  writePerson: Partial<Look> | null;
}

/**
 * The once-per-browser migration: a browser that never stored a scope gives its look to a person who has none, and drops it for a person who has one;
 * either way the scope becomes `person`. A browser that stored a scope has migrated already, and keeps it.
 */
export function migrate({scopeStored, browser, person}: MigrationInput): Migration {
  if (scopeStored !== null) return {scope: scopeStored, writePerson: null};
  const personHasLook = person !== null && Object.keys(person).length > 0;
  const browserHasLook = Object.keys(browser).length > 0;
  return {scope: 'person', writePerson: !personHasLook && browserHasLook ? {...browser} : null};
}

/** The settings that hold the look in the browser: every key of the look by its own name, and the wallpaper as `wallpaperChoice` with `glass`. */
export const LOOK_SETTINGS = [
  'theme',
  'darkFrom',
  'darkTo',
  'design',
  'seed',
  'accent',
  'wallpaperChoice',
  'glass',
  'glassLevel',
  'cards',
  'blur',
  'text',
] as const satisfies readonly (keyof Settings)[];

export type LookSetting = (typeof LOOK_SETTINGS)[number];

/** Whether a setting holds a key of the look (and so follows the person), or is the device's alone (the tab, the dock's side, This screen). */
export const isLookSetting = (key: keyof Settings): key is LookSetting =>
  (LOOK_SETTINGS as readonly string[]).includes(key);

const isGlass = (v: string | null): v is string => v !== null && GLASSES.includes(v);

/** The wallpaper of the look as the settings hold it: nothing chosen, the house picture, a photo, or the Glass choice. */
function wallpaperOfSettings(choice: WallpaperChoice, glass: string): string | null {
  if (choice === '') return null;
  return choice === 'glass' ? glass : choice;
}

/**
 * The look the browser's settings hold, for the keys `stored` says were chosen here (pass `() => true` for every key): each through `parseLook`, so a
 * bad value is absent; an accent or a wallpaper stored as "none" is a choice too, kept as null, so that it wins over the person's.
 */
export function lookOfSettings(settings: Settings, stored: (key: LookSetting) => boolean): Partial<Look> {
  const raw: Record<string, unknown> = {};
  for (const key of LOOK_SETTINGS) if (key !== 'wallpaperChoice' && stored(key)) raw[key] = settings[key];
  const look = parseLook(raw);
  if (stored('accent') && settings.accent === '') look.accent = null;
  if (stored('wallpaperChoice')) look.wallpaper = wallpaperOfSettings(settings.wallpaperChoice, settings.glass);
  return look;
}

/** The look in the settings' shape, the wallpaper as `wallpaperChoice` and `glass` (a Glass wallpaper is the Glass choice too). */
export function settingsOfLook(look: Look): Pick<Settings, LookSetting> {
  const {wallpaper} = look;
  const wallpaperChoice: WallpaperChoice =
    wallpaper === null ? '' : wallpaper === 'house' || IMAGE.test(wallpaper) ? (wallpaper as WallpaperChoice) : 'glass';
  return {
    theme: look.theme,
    darkFrom: look.darkFrom,
    darkTo: look.darkTo,
    design: look.design,
    seed: look.seed,
    accent: look.accent ?? '',
    wallpaperChoice,
    glass: isGlass(wallpaper) ? wallpaper : look.glass,
    glassLevel: look.glassLevel,
    cards: look.cards,
    blur: look.blur,
    text: look.text,
  };
}

/**
 * What a write of one setting changes in the look: the look of the settings after the write against the look before it, the keys that differ (a key
 * that becomes absent is null). Choosing a Glass swatch writes `glass` and then `wallpaperChoice`, so the wallpaper follows either way.
 */
export function lookPatch<K extends keyof Settings>(before: Settings, key: K, value: Settings[K]): Partial<Look> {
  const all = () => true;
  const was = lookOfSettings(before, all);
  const next = lookOfSettings({...before, [key]: value}, all);
  const patch: Partial<Record<keyof Look, unknown>> = {};
  for (const k of LOOK_KEYS) if (next[k] !== was[k]) patch[k] = next[k] === undefined ? null : next[k];
  return patch as Partial<Look>;
}

/** What the Settings popup may ask of the look's owners besides a choice (the shell's LookController answers; spec 41, D5). */
export interface LookOwners {
  /** The person has a look of their own (or this screen has, under "Only on this screen"): "Use the house's look" has something to drop. */
  personal(): boolean;
  /** Drops the person's own look (or this screen's), so the house's is in force, and the default where the house has none. */
  useHouse(): Promise<void>;
  /** Saves the look in force as the house's: an admin's choice, the look of everyone who has chosen nothing. */
  saveAsHouse(): Promise<void>;
}
