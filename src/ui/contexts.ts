// The contexts the shell provides: the store, the API client, the statistics cache, the climate archive, the settings, the optimistic
// values, the daily and the hourly forecast, the appearance, the element the open sheet grew out of, a dashboard's range, the door view and whether Ask
// may be asked about a sensor, one typed key each.
// Pattern: context protocol (W3C Community Group, Context Protocol; Lit's @lit/context): a provider at the root, a
// consumer anywhere below finds it by a DOM event, so no level of the tree threads a service through its properties.
// They live in the kit, not the shell: the kit's controllers consume them, and the kit may not import the shell, so
// the `Appearance` type they carry lives here too.
// Must not: hold a value (the shell's providers do), or be imported by the core, which knows no context.
import {createContext} from '@lit/context';
import type {PanelApi, RepairIssue} from '../core/api.ts';
import type {StatisticsArchive} from '../core/archive-statistics.ts';
import type {Blur} from '../core/blur.ts';
import type {ForecastEntry} from '../core/ha.ts';
import type {SeedChoice} from '../core/seeds.ts';
import type {PanelSettings, WallpaperChoice} from '../core/settings.ts';
import type {Dock} from '../core/dock.ts';
import type {LayoutOwner} from '../core/layout.ts';
import type {LookOwners} from '../core/look.ts';
import type {StatisticsCache} from '../core/statistics-cache.ts';
import type {PanelStore} from '../core/store.ts';
import type {OverlayStore} from './overlay-store.ts';
import type {Range} from './ranges.ts';
import type {SheetOrigin} from './sheet-flip.ts';

// A Symbol key is unique to this module, so another library's context named 'store' cannot answer these requests.
export const storeContext = createContext<PanelStore>(Symbol('home-panel.store'));
export const apiContext = createContext<PanelApi>(Symbol('home-panel.api'));
/** Whose layout edit mode writes (spec 41, D10): `house` (For everyone, an admin's) or `person` (Just me); the shell provides it, an arranged page reads it while it is edited. */
export const layoutOwnerContext = createContext<LayoutOwner>(Symbol('home-panel.layout-owner'));
/**
 * The panel's one memo of the recorder's reads, shared by every feature that loads a history (ADR 0028); one per panel,
 * so two panels stay independent. Weather's and Security's own caches stay as they are.
 */
export const statisticsCacheContext = createContext<StatisticsCache>(Symbol('home-panel.statistics'));
/** The past the recorder lacks, from ECCC's climate archive (#447): the shell builds it over `fetch`, and the Weather pane puts it behind its caches. */
export const climateArchiveContext = createContext<StatisticsArchive>(Symbol('home-panel.climate-archive'));
/** The settings as the panel reads them: the shell's LookController answers the keys of the look from the look in force (ADR 0050). */
export const settingsContext = createContext<PanelSettings>(Symbol('home-panel.settings'));
/** What the Settings popup may ask of the look's owners besides a choice: drop the person's own look, save the house's (spec 41, D5). */
export const lookOwnersContext = createContext<LookOwners>(Symbol('home-panel.look-owners'));
/** The panel's optimistic values, one store per panel so two panels stay independent (ADR 0023). */
export const optimisticContext = createContext<OverlayStore>(Symbol('home-panel.optimistic'));
/**
 * The weather entity's daily forecast, as the Weather pane's subscription last heard it (ADR 0030): the shell keeps it and hands it to
 * every element below that reads tomorrow, the smart stack today; empty until the first message.
 */
export const forecastContext = createContext<readonly ForecastEntry[]>(Symbol('home-panel.forecast'));
/** The weather entity's hourly forecast, heard the same way: the Weather dashboard's hero reads the next hours (spec 44, Dashboards 10); empty until the first message. */
export const hourlyForecastContext = createContext<readonly ForecastEntry[]>(Symbol('home-panel.hourly-forecast'));
/** The repairs Home Assistant has waiting, as the shell's one subscription last heard them (spec 49, ADR 0070); null when not read: not an admin, not yet, or the subscription failed. */
export const repairsContext = createContext<readonly RepairIssue[] | null>(Symbol('home-panel.repairs'));

/**
 * How the panel looks now, as one value the shell replaces whole when anything in it changes, so a consumer compares
 * by reference. The shell's `AppearanceController` builds it and freezes it.
 */
export interface Appearance {
  /** Dark or light, from the setting, the device and the sun. */
  readonly theme: 'light' | 'dark';
  /** The design language: Apple's (glass, the default) or Material's (a tonal palette from a seed, no glass); ADR 0037. */
  readonly design: 'apple' | 'material';
  /** Under 600 px wide: the phone's shape. */
  readonly compact: boolean;
  /** The panel is 1500 px wide or more (its own inline size, not the window's: Home Assistant's sidebar may be open): a monitor or a television, which gets six columns and a layout of its own. */
  readonly wide: boolean;
  /** Home Assistant's sidebar is collapsed. */
  readonly narrow: boolean;
  readonly glass: {
    readonly on: boolean;
    /** The wallpaper in force (the sky's pick when Sky is chosen); null when glass is off. */
    readonly wallpaper: string | null;
    /** The Wallpaper setting: `house` or nothing chosen keep the config's house picture as the wallpaper, `glass` puts the Glass choice in its place, `image:<id>` the person's photo (spec 41). */
    readonly chosen: WallpaperChoice;
    /** The fill-alpha multiplier (`--g-m`) the transparency setting gives. */
    readonly density: number;
    /** The cards are glass too (the Transparent cards setting); otherwise only the navigation layer is. */
    readonly cards: boolean;
  };
  /** The text size multiplier (`--tx`). */
  readonly textScale: number;
  /** 1.25 or more: a row that no longer fits may wrap. */
  readonly largeText: boolean;
  /** The device asks for less transparency. */
  readonly reducedTransparency: boolean;
  /**
   * How the glass is blurred now: the Blur setting, as Reduce Transparency (Off) and WebKit in the Automations pane (Light instead of Live) leave it.
   * Live is backdrop blur, Light a pre-blurred copy of the wallpaper under the fill, Off solid surfaces.
   */
  readonly blur: Blur;
  /** Under Material, the seed the palette is built from (an id of core/seeds.ts); under Apple, the choice waiting for the way back. */
  readonly seed: SeedChoice;
  /** The look's own accent (`#rrggbb`), or null for the panel's: under Liquid Glass the accent, made readable (core/accent.ts); under Material the seed of `custom`. */
  readonly accent: string | null;
  /** The device asks for more contrast (`prefers-contrast: more`): Material's scheme is built at contrast level 1. */
  readonly moreContrast: boolean;
  /** Something was touched in the last minute. */
  readonly live: boolean;
  /** The house is in Night mode: the idle clock shows as StandBy (spec 46, ADR 0060). */
  readonly standby: boolean;
  /** Where the dock is drawn now: the Navigation setting on a tablet under Liquid Glass; `bottom` on a phone (which keeps its bar) and under Material, whatever is stored (ADR 0048). */
  readonly dock: Dock;
  /**
   * The screen only looks (spec 41, ADR 0052): the kit's controls that act draw themselves as wells with `aria-disabled`, and a tile that opens a sheet still opens it.
   * The guard is the API client's; this is only how the controls look.
   */
  readonly lookOnly: boolean;
}

export const appearanceContext = createContext<Appearance>(Symbol('home-panel.appearance'));

/**
 * The element the sheet over the page was opened from, as the sheet host measured it when the sheet opened (spec 43): the box and corner a tablet's sheet grows out of and goes back into.
 * Undefined when the sheet was opened from nowhere (a deep link, a key): it rises as a modal does. The host replaces it each time a sheet opens.
 */
export const sheetOriginContext = createContext<SheetOrigin | undefined>(Symbol('home-panel.sheet-origin'));

/**
 * The range a dashboard pane's items and sheets show (spec 44): the one the bar's range tabs choose, and the way to choose another from inside the pane (a sheet's own tabs). The dashboard pane
 * provides it, one value replaced whole each time the range changes; a pane whose bar has no range tabs provides none, and an item that asks falls back to a day.
 */
export interface DashboardRange {
  readonly value: Range;
  set(range: Range): void;
}

export const dashboardRangeContext = createContext<DashboardRange>(Symbol('home-panel.dashboard-range'));

/**
 * Whether the house can be asked about a sensor (spec 36, ADR 0057): the Ask sheet is switched on and nothing is being arranged (`enabled`), and the
 * entities the owner listed in `ask.exclude`. The shell replaces it whole only when one of the two changes, so a consumer compares by reference.
 */
export interface AskAvailability {
  enabled: boolean;
  excluded: ReadonlySet<string>;
}
export const askContext = createContext<AskAvailability>(Symbol('home-panel.ask'));

/**
 * The door view (spec 32, ADR 0065): the paired door that opened, its camera and the instant the view ends, or null at rest. The shell's one controller
 * (the Security feature's `DoorViewController`) decides it whatever tab is shown, and the Home tab's Security card reads it; declared here, since the kit may
 * not import a feature, and the feature names this type as its own.
 */
export type DoorViewValue = Readonly<{door: string; camera: string; until: number}> | null;

export const doorViewContext = createContext<DoorViewValue>(Symbol('home-panel.door-view'));
