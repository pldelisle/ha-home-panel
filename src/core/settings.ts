// The per-browser settings (theme, text size, wallpaper, glass level, blur, last tab, design, where the dock sits, This screen's sleep, night,
// presence, start page, kiosk and Now Playing on the idle clock, and the day the Morning brief was last shown) behind a storage parameter; whose the look is on this browser (`scope`, ADR 0050), and whether a key was ever stored (`stored`),
// so the shell's LookController can tell this browser's own choices from the defaults.
// Pattern: a Storage-like parameter (accept dependencies, don't create them: Ousterhout, A Philosophy of Software
// Design); parse at the edge, so a bad value becomes the default (King, Parse, don't validate).
// Observer (Gamma et al., Design Patterns): `subscribe` tells a listener after each write, so what reads a setting need not poll.
// The device's default design comes in as a parameter too (`SettingsDefaults`), from `deviceDesign`.
// Must not: touch localStorage or any global, throw on a bad or blocked storage, or change a key or a stored value (a retired key stays where it is).

import {parseBlur} from './blur.ts';
import {parseSeed} from './seeds.ts';
import {parseDock, type Dock} from './dock.ts';
import {
  parseAsleep,
  parseKiosk,
  parseKioskSidebar,
  parseOpenOn,
  parseSleepAfter,
  parseTime,
  parseWakeOn,
  type Asleep,
  type Kiosk,
  type KioskSidebar,
  type SleepAfter,
} from './sleep.ts';

/** The slice of the browser's Storage that the settings use; the element passes localStorage. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Settings {
  theme: string;
  text: string;
  glass: string;
  /** Which wallpaper wins when the config has a house picture: `house` (the picture), `glass` (the Glass choice above) or empty, nothing chosen yet,
   * which keeps the picture (spec 30). Anything else parses to empty. Without a house picture the Glass choice shows whatever this holds. */
  wallpaperChoice: WallpaperChoice;
  /** Glass transparency, 0 to 100. */
  glassLevel: number;
  /** The accent, `#rrggbb`, or empty for the panel's own (spec 41). */
  accent: string;
  /** With the theme `times`, the hours it is dark between, `HH:MM`, or empty (spec 41). */
  darkFrom: string;
  darkTo: string;
  /** Whose the look is on this browser: `person` (the default: it follows the person) or `device` ("Only on this screen"); ADR 0050. */
  scope: Scope;
  /** With glass on, the cards are opaque (`solid`, Apple's rule) or glass too (`glass`, the panel's older look). */
  cards: string;
  tab: string;
  /** The design language: `apple` (Liquid Glass) or `material` (a tonal palette, no glass); nothing stored, or anything else, parses to the
   * device's default (`SettingsDefaults.design`, `apple` when none is given). */
  design: string;
  /** Under Material, the seed the palette is built from (`house`, `dawn`, ...); anything else parses to `house`, and Apple keeps it for the way back. */
  seed: string;
  /** How the glass is blurred: `live` (the default), `light` (a pre-blurred copy of the wallpaper) or `off` (solid); anything else parses to `live` (`core/blur.ts`). */
  blur: string;
  /** Where the dock sits on this screen: `bottom` (the default), `side` (icons, at the left edge) or `side-labels` (icons and names); anything else parses to `bottom`. Apple's, and not the phone's, which keeps its bar. */
  dock: Dock;
  // This screen (ADR 0051): the device's, never a person's and never part of the look; each default is today's behaviour (`core/sleep.ts`).
  /** Sleep after, in minutes (`1`, `2`, `5`, `10`, `30`) or `never`; default `5`. */
  sleepAfter: SleepAfter;
  /** While asleep: `clock` (the default), `dim` or `black`. */
  asleep: Asleep;
  /** The night window's ends, `HH:MM`, or empty for no night. */
  nightFrom: string;
  nightTo: string;
  /** The presence sensors that wake this screen, as entity ids; stored as JSON. */
  wakeOn: string[];
  /** The section this screen opens on: `last` (the default) or a dock key. */
  openOn: string;
  /** `on` or `off` (the default). */
  kiosk: Kiosk;
  /** How Home Assistant's sidebar was before Kiosk hid it (`docked` or `auto`), kept so Kiosk off gives it back after a reload; empty when there is nothing to give back. */
  kioskSidebar: KioskSidebar;
  /** The idle screen shows the Now Playing scene while a speaker plays: `on` or `off` (the default); anything else parses to `off` (spec 47). */
  nowPlaying: string;
  /** The house's day (`YYYY-MM-DD`) this screen last showed the Morning brief (spec 34, ADR 0062); empty when it never has. No control sets it: the shell writes it when the brief opens. */
  briefDay: string;
}

/** Which wallpaper wins: `house` (the picture), `glass` (the Glass choice), `image:<id>` (a photo the person uploaded, spec 41) or empty, nothing chosen. */
/** Whose a choice of the look is: the person's (the default) or this device's ("Only on this screen"). */
export type Scope = 'person' | 'device';

export type WallpaperChoice = '' | 'house' | 'glass' | `image:${string}`;

export interface PanelSettings {
  get(): Settings;
  /** Whether this browser has ever stored the key (a value read back from nothing is the default, not a choice). */
  stored(key: keyof Settings): boolean;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  /** Calls `listener` synchronously after every `set`, written or not; returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

const KEYS: Record<keyof Settings, string> = {
  theme: 'home-panel-theme',
  text: 'home-panel-text',
  glass: 'home-panel-glass',
  wallpaperChoice: 'home-panel-wallpaper',
  glassLevel: 'home-panel-glass-t',
  accent: 'home-panel-accent',
  darkFrom: 'home-panel-dark-from',
  darkTo: 'home-panel-dark-to',
  scope: 'home-panel-scope',
  cards: 'home-panel-cards',
  tab: 'home-panel-tab',
  design: 'home-panel-design',
  seed: 'home-panel-seed',
  blur: 'home-panel-blur',
  dock: 'home-panel-dock',
  sleepAfter: 'home-panel-sleep-after',
  asleep: 'home-panel-asleep',
  nightFrom: 'home-panel-night-from',
  nightTo: 'home-panel-night-to',
  wakeOn: 'home-panel-wake-on',
  openOn: 'home-panel-open-on',
  kiosk: 'home-panel-kiosk',
  kioskSidebar: 'home-panel-kiosk-sidebar',
  nowPlaying: 'home-panel-now-playing',
  briefDay: 'home-panel-brief-day',
};
// `home-panel-sidebar` (`collapsed` or `open`, 2.x) is retired by ADR 0043: both values mean the dock, so there is nothing to carry over, and the key is neither read nor
// changed. A value left in the browser is harmless, and a return to 2.x finds the choice it made.
const VERSION_KEY = 'home-panel-settings';
const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE = /^image:[\w-]+$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = '1';

/** What the device decides before the person does; the shell passes it (the core reads no global). */
export interface SettingsDefaults {
  design?: 'apple' | 'material';
}

export function createSettings(storage: KeyValueStorage, defaults: SettingsDefaults = {}): PanelSettings {
  const deviceDesign = defaults.design ?? 'apple';
  let versioned = false;
  const listeners = new Set<() => void>();

  const read = (key: keyof Settings): string | null => {
    try {
      return storage.getItem(KEYS[key]);
    } catch {
      return null; // private browsing or blocked site data: use the default
    }
  };

  const glassLevel = (): number => {
    const v = parseInt(read('glassLevel') ?? '', 10);
    return Number.isNaN(v) ? 50 : Math.max(0, Math.min(100, v));
  };

  // a stored choice wins; nothing stored, or anything but the two names, is the device's
  const design = (): string => {
    const v = read('design');
    return v === 'material' || v === 'apple' ? v : deviceDesign;
  };

  const parseWallpaperChoice = (v: string | null): WallpaperChoice =>
    v === 'house' || v === 'glass' ? v : v !== null && IMAGE.test(v) ? (v as WallpaperChoice) : '';

  return {
    get: () => ({
      theme: read('theme') || 'auto',
      text: read('text') || 'auto',
      glass: read('glass') || 'dawn',
      wallpaperChoice: parseWallpaperChoice(read('wallpaperChoice')),
      glassLevel: glassLevel(),
      accent: HEX.test(read('accent') ?? '') ? (read('accent') ?? '').toLowerCase() : '',
      darkFrom: parseTime(read('darkFrom')),
      darkTo: parseTime(read('darkTo')),
      scope: read('scope') === 'device' ? 'device' : 'person',
      cards: read('cards') === 'glass' ? 'glass' : 'solid',
      tab: read('tab') || 'home',
      design: design(),
      seed: parseSeed(read('seed')),
      blur: parseBlur(read('blur')),
      dock: parseDock(read('dock')),
      sleepAfter: parseSleepAfter(read('sleepAfter')),
      asleep: parseAsleep(read('asleep')),
      nightFrom: parseTime(read('nightFrom')),
      nightTo: parseTime(read('nightTo')),
      wakeOn: parseWakeOn(read('wakeOn')),
      openOn: parseOpenOn(read('openOn')),
      kiosk: parseKiosk(read('kiosk')),
      kioskSidebar: parseKioskSidebar(read('kioskSidebar')),
      nowPlaying: read('nowPlaying') === 'on' ? 'on' : 'off',
      briefDay: ISO_DAY.test(read('briefDay') ?? '') ? (read('briefDay') as string) : '',
    }),

    stored: key => read(key) !== null,

    set(key, value) {
      try {
        // the schema version goes in with the first write, so a later change of shape can migrate
        if (!versioned) {
          storage.setItem(VERSION_KEY, VERSION);
          versioned = true;
        }
        // a list is kept as JSON, every other value as its string
        storage.setItem(KEYS[key], Array.isArray(value) ? JSON.stringify(value) : String(value));
      } catch {
        // a full quota or blocked storage: the setting lasts until the page reloads
      }
      // a copy, so a listener that stops itself or another does not change who is told this time
      for (const listener of [...listeners]) listener();
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
