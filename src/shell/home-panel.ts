// <home-panel>, the one element Home Assistant mounts: it owns the store, the API client, the settings (through the LookController, which answers the look's keys from this screen's, the person's or the house's look: ADR 0050) and the optimistic values, provides them through context and draws the frame from the registry in its one shadow root.
// Pattern: composition root (Seemann, Dependency Injection Principles, Practices, and Patterns); humble object (Meszaros, xUnit Test Patterns): it forwards `hass`, `panel` and `narrow` and decides nothing the registry and the store decide.
// A sideways swipe on a phone shows the next or previous dock row (`SectionSwipe`, spec 40). Edit mode (spec 40, #694) is its to own, for Home, the Lights tab, the dashboards a room view and a custom page: the state and its three minutes (`EditMode`), the hold that enters it (`PressHold`), the edit bar and the one live region. On a tablet the dock may sit on the side (`appearance.dock`, ADR 0048): the shell then tells the tablist it is vertical and measures the panel's left edge and the named column's width for the page. It reads `localStorage` and the browser's locale defaults. It owns `tab` (a section or a room view, ADR 0039), the rooms the house has, `compact`, the idle state and how an asleep screen is drawn (This screen's While asleep: the clock, the panel under a veil, or black, and black in the night window, whose ends redraw it: `NightWindow`; spec 41), the presence sensors that wake it (`PresenceWake`), the page the screen opens on when it loads or wakes (This screen's Open on, a section, a room or a page of the dock, or the last one), This screen's Kiosk (`KioskController`: Home Assistant's sidebar hidden and the screen kept awake, the browser's wake lock and the document passed in), which tabs the house shows, whether the settings popup and the Status checks are open, whether a live activity runs and, through controllers, the appearance and the open sheet. Done and Escape close the settings popup and return focus to the gear. It provides whether Ask about may be offered (`askContext`: the house has Ask and no page is being arranged, and the sensors the owner excluded) and opens the Ask sheet on what a surface asks about (`AskAboutEvent`, spec 36).
// Must not: decide what the store and the models decide. The legacy panel it hosted as its guest is gone (#277, ADR 0035).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {ifDefined} from 'lit/directives/if-defined.js';
import {keyed} from 'lit/directives/keyed.js';
import {ref} from 'lit/directives/ref.js';
import {repeat} from 'lit/directives/repeat.js';
import {ContextProvider} from '@lit/context';
import {createApi, rejectionReason} from '../core/api.ts';
import {isWebKit} from '../core/blur.ts';
import {isRecord, resolveConfig} from '../core/config.ts';
import {CONFIG_KEY, configSource} from '../core/config-source.ts';
import {editSavedConfig} from './config-edit.ts';
import type {PanelHass} from '../core/hass.ts';
import {browserDefaults} from '../core/i18n/browser.ts';
import {ENGLISH_TAG, panelLocale} from '../core/i18n/locale.ts';
import {createSettings, type KeyValueStorage} from '../core/settings.ts';
import {asleepMode, mayWake, openingView, sleepMinutes, type Asleep} from '../core/sleep.ts';
import {registriesOf} from '../core/registry.ts';
import {deviceDesign, type DeviceHint} from '../core/device-design.ts';
import {createStatisticsCache, STATISTICS_TTL_MS} from '../core/statistics-cache.ts';
import type {ForecastEntry, PanelSystemData} from '../core/ha.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import {createStore} from '../core/store.ts';
import {SYSTEM_DATA_KEY, hidesSensitive, lookOnly, parseSystemData, withLookOnly} from '../core/system-data.ts';
import {archiveHouse, createClimateArchive, jsonFetcher} from '../providers/climate-archive.ts';
import {SavedConfig} from './saved-config.ts';
import {FrameResizeObserver} from '../ui/controllers/frame-resize.ts';
import {InlineSizeController} from '../ui/controllers/inline-size.ts';
import {MediaQueryController} from '../ui/controllers/media-query.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {DragReorderController} from '../ui/controllers/drag-reorder.ts';
import {SystemDataController} from '../ui/controllers/system-data.ts';
import {LookController} from './look-controller.ts';
import {RepairsWatch} from './repairs-watch.ts';
import {sheetsDrawn} from '../ui/controllers/focus-containment.ts';
import {
  apiContext,
  askContext,
  climateArchiveContext,
  doorViewContext,
  forecastContext,
  hourlyForecastContext,
  repairsContext,
  layoutOwnerContext,
  optimisticContext,
  settingsContext,
  lookOwnersContext,
  sheetOriginContext,
  statisticsCacheContext,
  storeContext,
  type Appearance,
  type AskAvailability,
} from '../ui/contexts.ts';
import {OverlayStore} from '../ui/overlay-store.ts';
import {ico} from '../ui/icons.ts';
import {isMenuKey, KEY_MENU_MS} from '../ui/controllers/ask-about-press.ts';
import {HOLD_SLOP, PressHold} from '../ui/controllers/press-hold.ts';
import {DockHold} from './dock-hold.ts';
import type {DockMenu} from './dock-menu.ts';
import type {DockAction} from '../ui/feature.ts';
import {SectionSwipe} from '../ui/controllers/section-swipe.ts';
import {swipeTarget, type SwipeDirection} from '../ui/swipe.ts';
import {
  SheetRequestEvent,
  type AskAboutDetail,
  type AskAboutEvent,
  type ConfigEditEvent,
  type DoorViewDismissEvent,
  type SheetDismissEvent,
  type TabSelectEvent,
  type ToastEvent,
} from '../ui/events.ts';
import '../ui/dialog.ts'; // defines <hp-dialog>
import '../ui/seg.ts'; // defines <hp-seg>: the edit bar's For everyone or Just me (spec 41, D10)
import type {SegChangeDetail} from '../ui/seg.ts';
import type {LayoutOwner} from '../core/layout.ts';
import {AppearanceController} from './appearance.ts';
import {WallpaperController} from './wallpaper.ts';
import {AskWatch} from './ask-watch.ts';
import type {FeatureDescriptor, FeatureEnv, FeatureKey, ShellChip} from '../ui/feature.ts';
import {FEATURES, PHONE_ORDER, isFeatureKey} from './features.ts';
import {diagnostics, handheld, type DiagnosticsPort} from './diagnostics.ts';
import {movedItem} from '../core/arrange.ts';
import {
  canAddPage,
  isPageKey,
  newPageId,
  pageIdOf,
  pageKey,
  randomSeed,
  withPageAdded,
  withPageChanged,
  withoutPage,
  type CustomPage as HousePage,
} from '../core/pages.ts';
import {
  BAR_SIZE,
  barSize,
  dockRows,
  hiddenRows,
  hideFromDock,
  reachable,
  reorderedDock,
  rowIcon,
  rowName,
  rowShortName,
  showInDock,
  type DockRow,
  type DockSnapshot,
  type SavedDock,
} from './dock.ts';
import {FRAME_CSS} from './frame-styles.ts';
import './idle-screen.ts'; // defines <hp-idle-screen>
import {EditMode, type EditState, type UndoEntry} from './edit-mode.ts';
import type {
  ArrangedPage,
  EditAnnounceEvent,
  EditBusyEvent,
  EditDragEvent,
  EditSavedEvent,
  EditStartEvent,
  SystemDataEvent,
} from '../ui/edit-events.ts';
import {IdleTimer, type IdleState} from './idle-timer.ts';
import {discovery, type Discovery} from './discovery.ts';
import {welcomeDue} from './welcome-due.ts';
import './welcome-sheet.ts'; // defines <hp-welcome-sheet>
import {NightWindow} from './night-window.ts';
import {PresenceWake} from './presence-wake.ts';
import {KioskController, type WakeLockApi} from './kiosk.ts';
import type {ScreenInfo} from './settings-popup.ts';
import {headerStyles, type AskToggleEvent, type SettingsToggleEvent} from './header.ts'; // defines <hp-header>
import {PANEL_VERSION} from './version.ts';
import './dashboard-pane.ts'; // defines <hp-dashboard-pane>
import {homePaneStyles} from './home-pane.ts';
import type {ForecastEvent} from '../features/weather/forecast-controller.ts';
import {ASK_SHEET} from '../features/ask/sheets.ts'; // the id alone: the feature's elements are imported on the first tap of the Ask button
import {BRIEF_SHEET} from '../features/brief/sheets.ts'; // the id alone: the Morning brief's elements are imported the first time it opens (spec 34)
import {briefDue, briefSubjects} from './brief-due.ts';
import {WHATS_NEW_SHEET} from '../features/whats-new/sheets.ts'; // the id alone: What's new's elements and the changelog's data are imported the first time it is about to show (spec 42, Install 16)
import {newsFor, releaseFor, type Release} from '../core/whats-new.ts';
import {firstRunDue, quietScreen} from './first-run.ts';
import {WhatsNewController} from './whats-new.ts';
import {TourController} from './tour-controller.ts';
import {tourSteps, type Step, type TourTarget} from './tour-steps.ts';
import {findTarget, targetsOnScreen} from './tour-targets.ts';
import './tour.ts'; // defines <hp-tour>
import {foldForecastDays} from '../providers/environment-canada.ts';
import {findCar} from '../providers/fordpass.ts';
import {readHomeTemperatures} from '../providers/home-temperatures.ts';
import {STATUS_SHEET, type LiveActivitiesEvent} from '../features/live/index.ts'; // defines <hp-live-pill> and <hp-status-popup>
import {CAMERA_SHEET, DoorViewController} from '../features/security/index.ts'; // the door view's controller (spec 32); the feature's elements are the item registry's
import './more-page.ts'; // defines <hp-more-page>
import type {HideSectionEvent, PageMenuRequestEvent} from './more-page.ts';
import type {HideSensitiveChangeEvent, LookOnlyChangeEvent} from './people-settings.ts';
import './library-sheet.ts'; // defines <hp-library-sheet>
import './custom-page.ts'; // defines <hp-custom-page>, a page of the house's own
import './page-editor.ts'; // defines <hp-page-editor>
import './page-menu.ts'; // defines <hp-page-menu>
import './dock-menu.ts'; // defines <hp-dock-menu>
import type {PageSaveEvent} from './page-editor.ts';
import type {PageMenu, PageMenuPickEvent} from './page-menu.ts';
import type {LibraryAddEvent} from './library-sheet.ts';
import type {HouseSettingsAt} from './config-card.ts';
import type {HouseConfigSavedEvent, HouseSettings} from './house-settings.ts'; // the types alone: House settings is a lazy chunk, fetched when an admin first opens it
import type {LibraryGroup} from './library.ts';

import '../ui/device-tile.ts'; // defines <hp-device-tile>: no pane draws it until Home does (spec 30, A6); the harness's kit page does
import '../ui/pane-header.ts'; // defines <hp-pane-header>
import './room-pane.ts'; // defines <hp-room-pane>
import './room-page.ts'; // defines <hp-room-page>, the room view's page grid (spec 40, C12)
import {parseView, roomColor, roomIcon, roomList, roomOrder, roomTab, visibleView, type Room} from './rooms.ts';
import {SheetMediator} from './sheet-host.ts';
import {HOUSE_SETTINGS_SHEET, LIBRARY_SHEET, WELCOME_SHEET} from './sheets.ts';
import {ensureFonts} from '../ui/fonts.ts';
import {registerGlassProperties} from '../ui/styles/glass-properties.ts';
import {lens} from '../ui/lens.ts';
import '../ui/toast.ts'; // defines <hp-toast>
// the dashboard kit (spec 44, Dashboards 2): no pane draws these yet; the kit page of the test harness does (it loads only the built panel, so the shell defines them),
// and from Dashboards 3 every pane but Home draws them, so they stay in the shared file rather than a lazy chunk (ADR 0041): about 5.5 kB gzipped
import '../ui/chart-card.ts'; // defines <hp-chart-card>
import '../ui/group-tile.ts'; // defines <hp-group-tile>
import '../ui/header-bar.ts'; // defines <hp-header-bar>
import '../ui/hero-card.ts'; // defines <hp-hero-card>
import '../ui/row-card.ts'; // defines <hp-row-card>
// the settings form's elements (spec 42, Install 8): no pane draws them yet; the kit page of the test harness does (it loads only the built panel, so the shell defines them)
import '../ui/config-form.ts'; // defines <hp-config-form>, and <hp-field>, <hp-entity-picker>, <hp-reorder-list> it draws with
import {focusTo, stopAt} from '../ui/tabs-keys.ts';
import {expiry, nextToast, type ToastAction, type ToastState} from '../ui/toast-schedule.ts';

/** The panel Home Assistant hands over with the config the `panel_custom:` block carried. */
interface PanelInfo {
  config?: unknown;
}

// The phone's shape: the bar at the bottom, one column. The stylesheet's `.cp` rules are written for the same width.
/** Stands for the page's name in a heading made of words and a name: the words are cut round it, the name drawn between them as text. */
const NAME_MARK = '\u0000';

const PHONE = '(max-width:599px)';
// The wide layout (spec 40, "The wide layout and the swipe"): the panel itself is this wide, whatever the window, as Home Assistant's sidebar may be open.
const WIDE_PX = 1500;
// ... and it stays wide until the panel is narrower than this, so a width at the line does not flip the layout back and forth.
const WIDE_LEAVE_PX = 1480;
/** What the library asks of the page being edited, besides what every arranged page offers: the groups it can add from and the add itself. */
interface LibraryPage extends ArrangedPage {
  libraryGroups(): LibraryGroup[];
  addItem(key: string): Promise<boolean>;
}
/** The sections whose own pane an admin may arrange (spec 40): Home's; the subjects drawn as dashboards are arranged as dashboards (spec 44). */
const ARRANGEABLE: readonly FeatureKey[] = ['home'];

/** A view that can be arranged, by what holds its page: a custom page, a room's page, a dashboard pane, or the pane of Home. */
type EditedView =
  {kind: 'page'; id: string} | {kind: 'room'; areaId: string} | {kind: 'dashboard' | 'own'; feature: FeatureDescriptor};
// The device's own appearance: dark, and less transparency. The theme follows the first on auto; the glass lens yields to the second.
const DARK = '(prefers-color-scheme: dark)';
const REDUCED_TRANSPARENCY = '(prefers-reduced-transparency: reduce)';
const MORE_CONTRAST = '(prefers-contrast: more)';
// Liquid Glass's Mercury drop (v1.19.0): whether this engine runs an SVG filter inside backdrop-filter (Chromium only); WebKit drops
// url() filters and keeps the frosted glass of the CSS. Asked once: the engine does not change.
const LENS_OK =
  typeof navigator !== 'undefined' && 'userAgentData' in navigator && CSS.supports('backdrop-filter', 'url(#x)');

// Whether this engine is WebKit, where a live blur ghosts over the Automations flow charts (core/blur.ts). Asked once: the engine does not change.
const WEBKIT = typeof navigator !== 'undefined' && isWebKit(navigator.userAgent);

// The one adapter wiring for storage: only src/core/settings.ts reads or writes it. Blocked site data makes touching
// localStorage throw, so the settings then keep their defaults.
function browserStorage(): KeyValueStorage {
  try {
    return localStorage;
  } catch {
    return {getItem: () => null, setItem: () => {}};
  }
}

// what the browser says about the device, read once, for the design it starts in before the person picks one (ADR 0037)
function browserDevice(): DeviceHint {
  if (typeof navigator === 'undefined') return {};
  const data = (navigator as Navigator & {userAgentData?: {platform?: string}}).userAgentData;
  return {platform: data?.platform || undefined, userAgent: navigator.userAgent};
}

// the design this device starts in before anyone chooses one: the browser's settings and the look's default both take it
const DEVICE_DESIGN = deviceDesign(browserDevice());

// the browser's defaults, read once, for the store's formats
function storeOptions() {
  const {timeZone, browserLocale, browserHour12} = browserDefaults();
  return {defaultTimeZone: timeZone, browserLocale, browserHour12, resolve: resolveConfig};
}

/** What each section's `alert` says needs a look now, for the sections that say something (an alarm going off). */
const alertsOf = (env: FeatureEnv): Partial<Record<FeatureKey, string>> =>
  Object.fromEntries(
    FEATURES.flatMap(f => {
      const alert = f.alert?.(env) ?? null;
      return alert === null ? [] : [[f.key, alert]];
    }),
  );

/** Ask about is off until the shell knows the house: a house without Ask draws no button. */
const NO_ASK: AskAvailability = {enabled: false, excluded: new Set()};
const EMPTY_EXCLUDE: readonly string[] = [];

export class HomePanel extends LitElement {
  // `static properties` with `declare`d fields, and no decorators: a few properties do not need the compiler's help, and
  // a plain class field would shadow the accessor Lit defines for each (useDefineForClassFields).
  static override properties = {
    hass: {attribute: false},
    narrow: {type: Boolean},
    panel: {attribute: false},
    selected: {state: true},
    moreList: {state: true},
    epoch: {state: true},
    idleState: {state: true},
    dockMenuFor: {state: true},
    asleep: {state: true},
    settingsOpen: {state: true},
    statusOpen: {state: true},
    askLoaded: {state: true},
    briefLoaded: {state: true},
    whatsNewLoaded: {state: true},
    tourSteps: {state: true},
    tourOpen: {state: true},
    houseSettingsLoaded: {state: true},
    houseSettingsAt: {state: true},
    toastNow: {state: true},
    resetOpen: {state: true},
    editOwner: {state: true},
    undoing: {state: true},
    dockSaving: {state: true},
    saving: {state: true},
    liveKey: {state: true},
    attention: {state: true},
    announcement: {state: true},
    libraryAnnouncement: {state: true},
    pageEditing: {state: true},
    pageDeleting: {state: true},
  };
  declare hass: PanelHass | undefined;
  declare narrow: boolean;
  declare panel: PanelInfo | undefined;
  /** The tab asked for, as the settings remember it, a section or `room:<area_id>`: a hidden or unknown one shows Home (`tab`). */
  declare private selected: string;
  /**
   * The phone's More page is shown (ADR 0069): the bar's More button was pressed, and the page lists the sections the bar does not hold. It is no tab of the settings: the tab remembered stays the last view, so a reload opens on it.
   * It shows over `selected` without changing it (the tile that was last open keeps its ring), and a tap on any view, or a tablet's shape, ends it.
   */
  declare private moreList: boolean;
  /** Counts the panel's fresh draws (a new config or language after the first): the frame is keyed on it, so each starts with new elements. */
  declare private epoch: number;
  /** The idle timer's state, drawn as `.app.idle`, the overlay's `hidden` and its `wake` class, and handed to <hp-idle-screen>. */
  declare private idleState: IdleState;
  declare private dockMenuFor: string | null;
  /** How the screen is drawn while asleep, decided as it falls asleep and kept until it is awake again: This screen's While asleep, and black in the night window. */
  declare private asleep: Asleep;
  /** The settings popup behind the gear is open. */
  declare private settingsOpen: boolean;
  /** The Status checks under the live pill are open: a popup, as the settings are, so a sheet opens over it and Escape closes the sheet first. */
  declare private statusOpen: boolean;
  /** The Ask feature's code has been fetched (the first tap of the header's Ask button): its sheet is drawn from then on. */
  declare private askLoaded: boolean;
  /** The Morning brief's code has been fetched (it opened once): its sheet is drawn from then on. */
  declare private briefLoaded: boolean;
  /** What's new's code has been fetched (it was about to show once): its sheet is drawn from then on, with the releases it was last asked to show. */
  declare private whatsNewLoaded: boolean;
  /** The tour's steps as the screen had them when it started: they do not move while it is up. */
  declare private tourSteps: readonly Step[];
  /** The tour is on screen (spec 42, Install 15). */
  declare private tourOpen: boolean;
  /** House settings' code has been fetched (an admin opened it once): its sheet is drawn from then on, for an admin. */
  declare private houseSettingsLoaded: boolean;
  /** The place a problem of the config card names, which House settings opens on (spec 42, Install 13); null for the gear's way in. */
  declare private houseSettingsAt: string | null;
  /** The toast showing, from the last `ToastEvent` through the pure schedule; null when none is. */
  declare private toastNow: ToastState;
  /** Counts the live pill's changes, which the header redraws its weather chip at; with `liveRunning`, whether an activity shows. */
  declare private liveKey: number;
  /** How many Status checks need attention, which the header's greeting line says. */
  declare private attention: number;
  /** What the polite live region says: edit mode's entry, each move, a removal, an Undo, a Reset and Done. */
  declare private announcement: string;
  /** What the library, while it is open, last said of an add: its own region's text, which only an add writes and which is empty when the sheet opens and closes, so closing it re-reads nothing. */
  declare private libraryAnnouncement: string;
  /** The page editor is on screen: for a new page (`id` null) or to rename one (its id). */
  declare private pageEditing: {id: string | null} | null;
  /** The question "Delete this page?" is on screen, for the page with this id. */
  declare private pageDeleting: string | null;
  /** The question "Reset Home to the panel's layout?" is on screen. */
  declare private resetOpen: boolean;
  /** Whose layout edit mode writes (spec 41, D10): the house's (For everyone, an admin's) or the person's own (Just me), as the edit bar chose; provided to the pages. */
  declare private editOwner: LayoutOwner;
  /** An Undo is being saved: Undo is off until Home Assistant has answered. */
  declare private undoing: boolean;
  /** A save of the dock is waiting on Home Assistant (Undo is off meanwhile, as it is while the page saves). */
  declare private dockSaving: boolean;
  /** A save of the page is waiting on Home Assistant (the pane says so): Undo is off meanwhile, as the saves go one at a time. */
  declare private saving: boolean;
  private liveRunning = false;

  // The frame's rules (the rail, the panes, the overlays, the glass), then the Home pane's and the header's, which draw in this
  // root's light DOM (ADR 0032, ADR 0033). Lit adopts them once for every instance, as constructed sheets.
  static override styles = [unsafeCSS(FRAME_CSS), homePaneStyles, headerStyles];

  // this panel's services, none shared with another panel (ADR 0012)
  private readonly store = createStore(storeOptions());
  private readonly api = createApi(this.store);
  // The saved config (key `home_panel_config`, ADR 0054): read once the first hass is in, and the first draw waits for it for a second and a half at most, so a house with saved options never draws its YAML ones first.
  // A failed read says so once and is tried again when the panel is shown again.
  private readonly savedConfig = new SavedConfig({
    read: () => this.api.getSystemData(CONFIG_KEY, {stale: false}),
    changed: () => {
      this.applyConfig();
      this.requestUpdate();
    },
    say: (message, detail) => console.warn(message, detail ?? ''),
  });
  /** The one memo of the recorder's reads for this panel (ADR 0028); a reply stays fresh as long as a feature keeps its history. */
  /** Each reply moves the header's "Live · history" time, and the first turns the settings popup's version line to "kept fresh". */
  private readonly statistics = createStatisticsCache(this.api, {
    ttlMs: STATISTICS_TTL_MS,
    onLoad: () => this.requestUpdate(),
  });
  /** ECCC's climate archive over `fetch`, for the Weather pane's caches: the house is read at each call, so a new config or hass applies. */
  private readonly climateArchive = createClimateArchive({
    fetch: jsonFetcher(),
    now: Date.now,
    house: () => archiveHouse(this.store.config, this.store.hass),
  });
  private readonly lookController = new LookController(this, {
    browser: createSettings(browserStorage(), {design: DEVICE_DESIGN}),
    deps: () => (this.answered && this.store.hass ? {api: this.api, store: this.store} : null),
    house: () => this.dockData.parsed.look ?? null,
    saveHouse: look => this.dockData.set({look}),
    deviceDesign: DEVICE_DESIGN,
  });
  // the release the person last saw (their user data): What's new is due after an update, and a first visit only records the version (spec 42, Install 16)
  private readonly whatsNew = new WhatsNewController(this, {
    user: this.lookController.userData,
    deps: () => (this.answered && this.store.hass ? {api: this.api, store: this.store} : null),
    version: PANEL_VERSION,
  });
  // whether the person has been through the tour (their user data, the same controller): due on Home, on a quiet screen, once the first two seconds are over (spec 42, Install 15)
  private readonly tour = new TourController(this, {
    user: this.lookController.userData,
    deps: () => (this.answered && this.store.hass ? {api: this.api, store: this.store} : null),
  });
  /** The settings as every part of the panel reads them: the look's keys are the look in force (the person's, this screen's or the house's: ADR 0050). */
  private readonly settings = this.lookController.settings;
  // what the household asked for and Home Assistant has not confirmed yet: the panel's elements share it (ADR 0023)
  private readonly optimistic = new OverlayStore();
  /** The daily forecast the Weather pane's subscription last heard, for the elements that read tomorrow (ADR 0030). */
  private readonly forecast: ContextProvider<typeof forecastContext>;
  /** The hourly one, for the Weather dashboard's hero. */
  private readonly hourly: ContextProvider<typeof hourlyForecastContext>;
  /** The repairs Home Assistant has waiting, one subscription for the whole panel, an admin's only (spec 49, ADR 0070). */
  private readonly repairs: ContextProvider<typeof repairsContext>;
  /** The element the sheet over the page grew out of, which the sheet host measures as it opens (spec 43). */
  private readonly sheetOrigin: ContextProvider<typeof sheetOriginContext>;
  /** Whether a sensor may be asked about (spec 36): replaced only when Ask is switched on or off, or the excluded list changes, so the buttons below are not drawn again for nothing. */
  private readonly askAvailability: ContextProvider<typeof askContext>;
  /** Whose layout an arranged page writes while it is edited (spec 41, D10). */
  private readonly layoutOwner: ContextProvider<typeof layoutOwnerContext>;
  /** The door view (spec 32), which the Home tab's Security card reads. */
  private readonly doorViewProvider: ContextProvider<typeof doorViewContext>;
  // The shell draws again when a registry, the language or the user changes: it reads no entity itself; the descriptors' `available`
  // is asked at every change (`onAvailability`). It passes the store itself because
  // a context provider never answers its own element.
  private readonly storeController = new StoreController(this, {
    store: this.store,
    ids: () => [],
    onChange: change => {
      this.stale = true;
      // Home Assistant's time zone may have changed: the night window's next end is somewhere else
      if (change.locale) this.nightWindow.reschedule();
    },
  });
  // the Ask button is drawn once Home Assistant has the AI Task entity, which an integration loading late may add after the panel: the shell redraws when the entity appears or goes, and not for its state, which every question changes
  private readonly askWatch = new AskWatch(this, this.store);
  // the door view (spec 32, ADR 0065): one per panel, whatever tab is shown, since the Home card may not be drawing when a paired door opens; its state is provided by context
  private readonly doorView = new DoorViewController(this, {
    store: this.store,
    onChange: view => this.doorViewProvider.setValue(view),
    // an asleep screen wakes on Home, so the wall tablet answers the door by itself; a screen in use is left alone, and in the night window only a touch wakes one (ADR 0051).
    // The wake shows This screen's Open on page, so Home is shown after it; both land before the next draw, and setTab's own arm is nothing to a waking screen
    onStart: () => {
      if (this.idleState !== 'idle' || this.nightWindow.night) return;
      this.idle.arm();
      this.setTab('home');
    },
  });
  private readonly phone = new MediaQueryController(this, PHONE);
  // Edit mode (spec 40, #694): `viewing`, `editing` or `dragging`, and the three minutes without a touch that end it; a swipe between sections never starts while it is on. An admin's hold on Home or Lights (800 ms, a right click or the
  // menu key) enters it, the Settings popup's "Edit this page" is the way in with no hold, and Done, Escape, a change of section, the panel going idle and the three minutes leave it.
  private readonly edit = new EditMode(this, {
    delayMs: 3 * 60_000,
    onChange: (state, before) => this.onEditChange(state, before),
  });
  private readonly hold = new PressHold(this, {enabled: () => this.canEdit, onHold: () => this.edit.send('hold')});
  // a swipe on a phone shows the next or the previous dock row; the panes slide in from the side while `swiping` names it (motion.css)
  private swiping: SwipeDirection | null = null;
  private readonly sectionSwipe = new SectionSwipe(this, {
    enabled: () => this.phone.matches,
    editing: () => this.editing,
    swipe: direction => this.onSwipe(direction),
  });
  // The dock's order and what it hides: `dock` of the house's system data (ADR 0046), one value for every screen, read when the panel connects and written through by an admin's edit. The Home pane reads the same key for
  // its own layout: each save reads first and merges, so neither wipes the other's keys.
  private readonly dockData = new SystemDataController(
    this,
    () => (this.answered && this.store.hass ? {api: this.api, store: this.store} : null),
    SYSTEM_DATA_KEY,
  );
  // In edit mode the dock's buttons are lifted by the kit's drag: the sections after Home (the bar's on a phone), and a drop or an arrow key saves the order.
  private readonly dockReorder = new DragReorderController(this, {
    enabled: () => this.dockEditing,
    keys: () => this.dragKeys(),
    keyOf: unit => {
      const key = unit.dataset.tab;
      return key !== undefined && this.dragKeys().includes(key) ? key : undefined;
    },
    onReorder: keys => this.onDockReorder(keys),
  });
  // a button of the dock has focus: the edit bar says which keys move and hide it
  private dockFocused = false;
  // an item of an arranged page has focus: the edit bar says which keys open its menu and move it
  private itemFocused = false;
  private itemBlurTimer: ReturnType<typeof setTimeout> | undefined;
  private dockHint: MessageKey = 'arrange.dock.hint';
  // the floating row above the edit bar, watched for its height (`--edithidden-h`), so the page and a toast clear it
  private auxObserver: FrameResizeObserver | undefined;
  // the edit bar, watched for its height (`--editbar-h`), so a toast rises above all of its rows
  private barObserver: FrameResizeObserver | undefined;
  private auxWatched: Element | null = null;
  private barWatched: Element | null = null;
  // the named side dock is as wide as its longest name (between two widths of tokens.css), which the page keeps clear of: its width is measured (`--dock-w`)
  private railObserver: FrameResizeObserver | undefined;
  private railWatched: Element | null = null;
  // the side dock is fixed to the screen, but the panel is not at the screen's left edge when Home Assistant's own sidebar is beside it: the panel's left edge is measured (`--panel-left`) when it moves with the window or the sidebar
  private panelObserver: FrameResizeObserver | undefined;
  private readonly onWindowResize = (): void => {
    this.setPanelLeft();
    this.setHostInsets();
  };
  // the panel is shown again (the tab or the app came back): a read of the saved config that failed is tried again
  private readonly onVisible = (): void => {
    if (document.visibilityState === 'visible') this.savedConfig.shown();
  };
  // the dock is held unseen until the house's dock has been read, at most this long, so the default order does not flash before the saved one
  private dockWaited = false;
  private dockTimer: ReturnType<typeof setTimeout> | undefined;
  // the section the hand is on: the button under a finger, or the one an arrow key was pressed on
  private dockGrabbed: string | undefined;
  // where a finger went down on a button of the dock, and whether the press that just ended moved far enough to be a drag
  private dockDownAt: {x: number; y: number} | undefined;
  private dockMoved = false;
  // This screen's Sleep after without a touch (five minutes by default) and a tablet shows the clock; a phone never does by itself.
  // The listeners are the controller's, on this root and the window, from connection to disconnection.
  private readonly idle = new IdleTimer(this, {
    delayMinutes: () => sleepMinutes(this.settings.get().sleepAfter),
    night: () => this.nightWindow.night,
    wakeMs: 400,
    compact: () => this.phone.matches,
    ready: () => this.hass !== undefined,
    onChange: state => {
      // the Morning brief (spec 34) opens on one edge only: a person's touch waking the screen, never a presence sensor or a change of shape
      const touchWake = this.idleState === 'idle' && state === 'waking' && this.touchedAsleep;
      this.touchedAsleep = false;
      if (state === 'idle') this.asleep = asleepMode(this.settings.get().asleep, this.nightWindow.night);
      // This screen's Open on: the screen wakes on its own page (a key that no longer exists shows Home)
      const {openOn} = this.settings.get();
      if (state === 'waking' && openOn !== 'last') this.setTab(openOn);
      this.idleState = state;
      if (state !== 'active') this.edit.send('idle');
      if (touchWake) this.briefOnWake();
    },
  });
  // whether the touch the idle timer just heard came while the screen was asleep: the idle timer calls its touch listeners before it moves (the constructor listens)
  private touchedAsleep = false;
  // This screen's night window, in Home Assistant's time zone: one timer to its next end, where an asleep screen turns black, or back to its While asleep
  private readonly nightWindow = new NightWindow(this, {
    window: () => this.settings.get(),
    timeZone: () => this.store.timeZone,
    onEdge: () => {
      if (this.idleState !== 'active') this.asleep = asleepMode(this.settings.get().asleep, this.nightWindow.night);
    },
  });
  // This screen's Wake when someone is near: a chosen sensor turning on says `presence` to the idle timer, whose table decides (not at night when asleep)
  private readonly presenceWake = new PresenceWake(this, {
    store: this.store,
    ids: () => this.settings.get().wakeOn,
    mayWake: id => {
      const {hass} = this.store;
      return !!hass && mayWake(id, hass.states, registriesOf(hass));
    },
    onPresence: () => this.idle.presence(),
  });
  // This screen's Kiosk: Home Assistant's sidebar hidden through its own event, dispatched from this element, and the screen kept awake where the browser allows
  private readonly kiosk = new KioskController(this, {
    kiosk: () => this.settings.get().kiosk,
    remembered: () => this.settings.get().kioskSidebar,
    remember: sidebar => this.settings.set('kioskSidebar', sidebar),
    docked: () => (this.hass ? this.hass.dockedSidebar : null),
    target: this,
    wakeLock:
      typeof navigator === 'undefined' ? undefined : (navigator as Navigator & {wakeLock?: WakeLockApi}).wakeLock,
    visibility: document,
  });
  // theme, glass, text size, the page's background and `live`: one controller, which provides the value by context
  private readonly appearance: AppearanceController = new AppearanceController(this, {
    store: this.store,
    settings: this.settings,
    compact: this.phone,
    wide: new InlineSizeController(this, WIDE_PX, WIDE_LEAVE_PX),
    dark: new MediaQueryController(this, DARK),
    reducedTransparency: new MediaQueryController(this, REDUCED_TRANSPARENCY),
    moreContrast: new MediaQueryController(this, MORE_CONTRAST),
    webkit: WEBKIT,
    section: () => this.section ?? null,
    touches: listener => this.idle.onTouch(listener),
    lookOnly: () => this.looksOnly,
  });
  // the house picture as the wallpaper, and its blurred copy for the Light blur: two custom properties on the frame (wallpaper.ts)
  private readonly wallpaper: WallpaperController = new WallpaperController(this, {
    store: this.store,
    appearance: () => this.appearance.value,
  });
  // which sheet is open, Escape and where focus goes back to; the shell registers its two popups with it
  private readonly sheets = new SheetMediator(this, {
    root: () => this.renderRoot as ShadowRoot,
    paneOf: id => FEATURES.find(f => f.detailSheet === id)?.key,
    // a detail sheet opens over the screen on a phone, and over a room view or a custom page (which have no pane of the subject to open it in)
    overScreen: () => this.compact || this.ownView !== null,
    setTab: key => this.setTab(key),
    // the library's edit state follows its sheet: closed by its Close button, by Escape or by anything else, edit mode is `editing` again
    onClose: id => {
      // the welcome was seen, however it closed (Done, Close, Escape, or a button that opened House settings): the house is welcomed
      if (id === WELCOME_SHEET) this.onWelcomeClosed();
      // What's new closed, by Done, Close, Escape or another sheet: the person has seen this release's news
      if (id === WHATS_NEW_SHEET) this.whatsNew.markSeen();
      if (id !== LIBRARY_SHEET) return;
      this.libraryAnnouncement = '';
      this.edit.send('closeLibrary');
    },
    onOrigin: origin => this.sheetOrigin.setValue(origin),
    editing: () => this.editing,
    // House settings holds a draft: Escape asks it first, and it asks the person (Discard, Keep editing) when a section has a change
    holdsEscape: id =>
      id === HOUSE_SETTINGS_SHEET &&
      (this.renderRoot.querySelector<HouseSettings>('hp-house-settings')?.askBeforeClose() ?? false),
  });
  // the rail's buttons wait for the first answer about the house (`connectFrame`), so no tab shows for a frame and goes
  private answered = false;
  // what the frame was last drawn for: the store's config generation and the language; a change after the first draw starts it over
  private drawnFor: string | undefined;
  private settingsOff: (() => void) | undefined;
  // This screen's settings as last seen, so the idle timer runs again with a new delay, the night window's timer with a new window and the presence watch on new sensors
  private sleepAfterOff: (() => void) | undefined;
  private editOff: (() => void) | undefined;
  // the view whose page edit mode was entered on (a section's key, a room's `room:<area_id>` or a custom page's `page:<id>`): leaving it, for another view, ends edit mode
  private editedView: string | null = null;
  private statusOff: (() => void) | undefined;
  private availabilityOff: (() => void) | undefined;
  // which tabs this house shows, asked of the descriptors when the answer may have changed (the store told us)
  private stale = true;
  private shown: Readonly<Partial<Record<FeatureKey, boolean>>> = {};
  // the dock's rows for this screen's shape (`dockRows`): the dock, the phone's bar (the first four) and the More page (the rest) are drawn from them; and what the admin hid, for the edit bar's list
  private rows: readonly DockRow[] = [];
  // how many of the rows the phone's bar holds (`barSize`)
  private bar = BAR_SIZE;
  private hiddenInDock: readonly DockRow[] = [];
  // which sections a `tab` setting may name: those the house shows and the dock does not hide
  private reach: Readonly<Partial<Record<FeatureKey, boolean>>> = {};
  // what each section says needs a look now (`alert`, an alarm going off), or nothing: its entry glows and says it
  private alerts: Readonly<Partial<Record<FeatureKey, string>>> = {};
  private visible: FeatureKey = 'home';
  // the room view shown: its area, or null while a section is. Then `visible` is Home, which the header and the clock line read.
  private room: string | null = null;
  // the rooms of the house, asked of the descriptors with `shown` (ADR 0039)
  private rooms: readonly Room[] = [];
  // the config in force lists its rooms: they are in the order an admin arranged (spec 42, Install 11), not by name
  private roomsListed = false;
  // the house's custom pages (`pages` of the system data), and the id of the one shown, or null while a section or a room is
  private pages: readonly HousePage[] = [];
  private customPage: string | null = null;
  // what was last told the shown view: its section's key, or its room's `tab` string
  private toldTab: string | undefined;
  private activeEpoch = -1;
  // the view and the frame the dock was last scrolled to show: its selected button is brought into view once for each
  private revealedFor = '';
  private toldCompact = false;
  // the appearance as the last render drew it
  private drawn: Appearance | undefined;
  private phoneNow = false;
  private idleCompact = this.phone.matches; // what the idle timer was last told about the phone's shape
  // the word under each section of the More page, asked of the descriptors when the page is shown, and again after a fresh draw (a new language)
  private moreSummaries: Readonly<Partial<Record<FeatureKey, string | null>>> = {};
  private moreWasShown = false;
  private moreSummariesEpoch = -1;
  // the one timer of this panel's toast: it sends `expire` when the schedule says a done toast goes
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  /** What a descriptor may read: this panel's store and the sheet host's answers. */
  private get env(): FeatureEnv {
    return {
      store: this.store,
      sheetOpen: id => this.sheets.isOpen(id),
      sheetDetail: id => this.sheets.detail(id),
      room: this.room,
      rooms: this.rooms,
      roomCards: this.roomCards,
      features: FEATURES,
      editing: this.editing,
    };
  }

  /** The page is being arranged: edit mode is on (editing, or an item under a finger). */
  private get editing(): boolean {
    return this.edit.editing;
  }

  /** The dashboard the section shown is drawn as (spec 44), or undefined for Home, Lights, a pane drawn as it was and a room view. */
  private get dashboard(): FeatureDescriptor | undefined {
    const feature = FEATURES.find(f => f.key === this.section);
    return feature?.dashboard ? feature : undefined;
  }

  /**
   * What kind of page a view is, as far as arranging it goes (one lookup for the questions: may it be arranged, what is it called, which element holds it): a custom page, a room view, a subject drawn as a dashboard (spec 44),
   * or Home, which is its own pane; null for a page that cannot be arranged. `view` is a section's key, a room's `tab` or a page's `page:<id>`.
   */
  private kindOfView(view: string | null): EditedView | null {
    if (view === null) return null;
    const id = pageIdOf(view, this.pages);
    if (id !== null) return {kind: 'page', id};
    const parsed = parseView(view);
    if (parsed.kind === 'room') return {kind: 'room', areaId: parsed.areaId};
    const feature = FEATURES.find(f => f.key === view);
    if (feature?.dashboard) return {kind: 'dashboard', feature};
    return feature && ARRANGEABLE.includes(feature.key) ? {kind: 'own', feature} : null;
  }

  /**
   * The page is Home, a dashboard pane, a room view or a custom page, which are arrangeable, and the signed-in user may arrange it: an admin for everyone or for themselves, anyone else for themselves
   * alone (spec 41, D10). A look-only screen is not offered edit mode.
   */
  private get arrangeable(): boolean {
    return this.answered && !this.looksOnly && this.kindOfView(this.viewId) !== null;
  }

  /** The dock is being arranged: edit mode is on for the house's layout (For everyone). In Just me the dock's order, hidden sections and pages stay the house's: no wobble, no +. */
  private get dockEditing(): boolean {
    return this.editing && this.editOwner === 'house' && this.store.isAdmin;
  }

  // whose layout edit mode writes: the pages read it by context
  private setEditOwner(owner: LayoutOwner): void {
    this.editOwner = owner;
    this.layoutOwner.setValue(owner);
  }

  /**
   * The signed-in person's screens only look (spec 41, ADR 0052): their id is in the house's `look_only` and they are not an admin. Until the house's value is read, a screen
   * acts. The API client is told at each update (`willUpdate`), and the appearance reads it, so the kit's controls draw themselves as wells. An admin is never look-only, so
   * edit mode, which is an admin's, is never offered here.
   */
  private get looksOnly(): boolean {
    return lookOnly(this.store.hass?.user, this.dockData.parsed);
  }

  /** A hold may enter edit mode now: an arrangeable page is on screen with no sheet over it and the clock is not showing. */
  private get canEdit(): boolean {
    return this.arrangeable && this.sheets.shown === null && this.idleState === 'active';
  }

  /** When the history the shown pane reads was last answered, or null when that pane reads none: the header's clock line asks it each second. */
  private readonly historyAnsweredAt = (): number | null => this.statistics.answeredAt(this.tab);
  private readonly scopedPanes = new WeakSet<Element>();

  // Each pane gets its own view of the one statistics cache, so the cache can tell which pane was answered: a pane that reads no history
  // has no answer, and the header's note is about the pane on screen (#426). The section is made before its elements connect.
  private scopeStatistics(key: FeatureKey, el: Element | undefined): void {
    if (!el || this.scopedPanes.has(el)) return;
    this.scopedPanes.add(el);
    new ContextProvider(el as HTMLElement, {
      context: statisticsCacheContext,
      initialValue: this.statistics.scoped(key),
    });
  }

  constructor() {
    super();
    this.narrow = false;
    // This screen's Open on, else the last tab
    const {openOn, tab} = this.settings.get();
    this.selected = openingView(openOn, tab);
    this.moreList = false;
    this.epoch = 0;
    this.idleState = 'active';
    this.dockMenuFor = null;
    this.asleep = 'clock';
    this.settingsOpen = false;
    this.statusOpen = false;
    this.askLoaded = false;
    this.briefLoaded = false;
    this.whatsNewLoaded = false;
    this.tourSteps = [];
    this.tourOpen = false;
    this.idle.onTouch(() => (this.touchedAsleep = this.idleState === 'idle'));
    this.houseSettingsLoaded = false;
    this.houseSettingsAt = null;
    this.toastNow = null;
    this.liveKey = 0;
    this.attention = 0;
    this.announcement = '';
    this.libraryAnnouncement = '';
    this.pageEditing = null;
    this.pageDeleting = null;
    this.resetOpen = false;
    this.undoing = false;
    this.dockSaving = false;
    this.saving = false;
    // each provider adds itself to this element as a controller and answers the context requests of every element below
    new ContextProvider(this, {context: storeContext, initialValue: this.store});
    new ContextProvider(this, {context: apiContext, initialValue: this.api});
    new ContextProvider(this, {context: statisticsCacheContext, initialValue: this.statistics});
    new ContextProvider(this, {context: climateArchiveContext, initialValue: this.climateArchive});
    new ContextProvider(this, {context: settingsContext, initialValue: this.settings});
    new ContextProvider(this, {context: lookOwnersContext, initialValue: this.lookController});
    new ContextProvider(this, {context: optimisticContext, initialValue: this.optimistic});
    this.forecast = new ContextProvider(this, {context: forecastContext, initialValue: []});
    this.hourly = new ContextProvider(this, {context: hourlyForecastContext, initialValue: []});
    this.repairs = new ContextProvider(this, {context: repairsContext, initialValue: null});
    new RepairsWatch(this, this.api, this.store, this.repairs);
    this.sheetOrigin = new ContextProvider(this, {context: sheetOriginContext, initialValue: undefined});
    this.askAvailability = new ContextProvider(this, {context: askContext, initialValue: NO_ASK});
    this.editOwner = 'house';
    this.layoutOwner = new ContextProvider(this, {context: layoutOwnerContext, initialValue: 'house'});
    this.doorViewProvider = new ContextProvider(this, {context: doorViewContext, initialValue: null});
    // The store starts from the empty config, so a panel that arrives with none is no change; the store counts its
    // first config as one even then, which would make the frame draw a second time for nothing.
    this.store.setPanelConfig({}, 'none');
  }

  /** The tab shown: the one chosen, or Home when this house hides it or the settings name no tab. */
  get tab(): FeatureKey {
    return this.visible;
  }

  /** Whether the dock is drawn (ADR 0043): every design but Material, which keeps its rail and its bar. */
  private get docked(): boolean {
    return this.appearance.value.design !== 'material';
  }

  /** Whether the dock stands on the side, with or without names (ADR 0048): a tablet under Liquid Glass whose Navigation setting says so. */
  private get sideDock(): boolean {
    return this.appearance.value.dock !== 'bottom';
  }

  /** Whether the dock's tablist lies vertically: the side dock (ADR 0048) and Material's tablet rail. */
  private get railVertical(): boolean {
    return this.sideDock || (!this.compact && !this.docked);
  }

  /** Whether Home shows the rooms as cards: the dock on a screen that is not a phone. The phone and Material keep Home's Rooms row of chips; the phone's More page lists the rooms too. */
  private get roomCards(): boolean {
    return this.docked && !this.phone.matches;
  }

  /** Whether the tablet's dock ends with More, the page of every section and the rooms (ADR 0074): the docked tablet, once the house has a room. The phone's bar always has it. */
  private get tabletMore(): boolean {
    return this.roomCards && this.rooms.length > 0 && !this.sidebar;
  }

  /** Whether the dock is the tablet's sidebar (ADR 0077): either side layout, drawn full height with its headings and the rooms, so it needs no More. */
  private get sidebar(): boolean {
    return this.sideDock && this.docked && !this.compact;
  }

  /** The sidebar shows the names (`side-labels`) or the icons alone (`side`). */
  private get sidebarNames(): boolean {
    return this.appearance.value.dock === 'side-labels';
  }

  // the sidebar's button that shows or hides the names: the Navigation setting between its two side places, kept per screen as the popup keeps it
  private readonly onSidebarNames = (): void => {
    this.settings.set('dock', this.sidebarNames ? 'side' : 'side-labels');
  };

  /** The section shown, or null while a room view, a custom page or the More page is. */
  private get section(): FeatureKey | null {
    return this.ownView === null && !this.moreList ? this.visible : null;
  }

  /** The `tab` string of the room view or the custom page shown, or null while a section is: the views that are no section of the registry. */
  private get ownView(): string | null {
    return this.room !== null ? roomTab(this.room) : this.customPage !== null ? pageKey(this.customPage) : null;
  }

  /** What `toldTab` compares: the section's key, the `tab` string of the room or page, or `more` while the More page shows. */
  private get viewId(): string {
    return this.moreList ? 'more' : (this.ownView ?? this.visible);
  }

  /** The language tag the lists are collated in. */
  private get localeTag(): string {
    const {hass} = this.store;
    return this.store.isFrench && hass ? panelLocale(hass, browserDefaults()).tag : ENGLISH_TAG;
  }

  /** Under 600 px wide: the phone's shape. */
  get compact(): boolean {
    return this.phoneNow;
  }

  /** Shows a tab, a section's key, a room's `room:<area_id>` or a custom page's `page:<id>`: remembers it and draws the frame with its pane open. */
  private setTab(tab: string, swiping: SwipeDirection | null = null): void {
    const next =
      isFeatureKey(tab) || parseView(tab).kind === 'room' || pageIdOf(tab, this.dockData.parsed.pages ?? []) !== null
        ? tab
        : 'home';
    if (next !== this.selected) this.swiping = swiping;
    this.dockMenu?.close();
    this.closeSheetsOver(this.ownView, next === this.ownView);
    this.selected = next;
    this.moreList = false;
    this.settings.set('tab', this.selected);
    this.idle.arm();
    this.flush();
  }

  /** The dock's More button: the More page shows in place of the view (a tap on it again, or Back from a section it opened, returns to the list). The phone's bar has it, and the docked tablet's dock (ADR 0074). */
  private showMore(): void {
    if (!this.tabOn('more')) return;
    // Back is in the pane that goes: the focus follows it to the list (WCAG 2.4.3); the More button keeps the focus it has
    const fromBack = (this.renderRoot as ShadowRoot).activeElement?.matches('#moreback') === true;
    this.closeSheetsOver(this.ownView, false);
    this.moreList = true;
    this.idle.arm();
    this.flush();
    if (fromBack) void this.focusShownView();
  }

  /** The phone shows a section the bar does not hold, reached from More (or remembered): a Back control above its bar returns to the list. */
  private get backToMore(): boolean {
    if (!this.compact || this.moreList) return false;
    const view = this.customPage !== null ? pageKey(this.customPage) : this.section;
    return view !== null && this.moreRows.some(row => row.key === view);
  }

  /** The dock's rows in the order the bar and then More show them, without the sections the dock hides: what a swipe walks, the house's pages among them. */
  private get swipeRows(): string[] {
    return this.rows.map(row => row.key);
  }

  /** Whether the dock has begun to be read: the data controller reads the key once the panel has answered. */
  get active(): boolean {
    return this.answered;
  }

  /** The rows of the dock the bar does not hold: the phone's More page lists them, and a section among them keeps More selected. A tablet's dock holds every row. */
  private get moreRows(): readonly DockRow[] {
    return this.compact ? this.rows.slice(this.bar) : [];
  }

  /** The rows the More page lists: on the phone those its bar does not hold, on the tablet every row after Home, so the page is the same overview of the house (ADR 0074). */
  private get moreListRows(): readonly DockRow[] {
    return this.compact ? this.moreRows : this.rows.slice(1);
  }

  /** The sections the More page lists: what it says a word under. */
  private get moreFeatures(): FeatureDescriptor[] {
    return this.moreListRows.flatMap(row => (row.kind === 'feature' ? [row.feature] : []));
  }

  /** The keys the dock's drag moves, in order: the sections after Home, and on a phone only the bar's (the rest sit under More, which the dock does not draw). Home is fixed. */
  private dragKeys(): string[] {
    const rows = this.compact ? this.rows.slice(0, this.bar) : this.rows;
    return rows.slice(1).map(row => row.key);
  }

  // A swipe on the panes: the neighbouring row shows, and nothing else moves (no sheet: the swipe started on the ground, and a room's view is no row; focus moves only out of the pane that goes).
  private onSwipe(direction: SwipeDirection): void {
    if (!this.answered) return;
    const to = swipeTarget(this.swipeRows, this.viewId, direction);
    if (to === null) return;
    // focus inside the pane that goes away would be lost with it: it follows to the new pane, as after a tap on a tab; focus anywhere else stays
    const focused = (this.renderRoot as ShadowRoot).activeElement;
    const leaving = focused !== null && this.renderRoot.querySelector(`#pane-${this.visible}`)?.contains(focused);
    this.setTab(to, direction);
    if (leaving) void this.focusShownView();
  }

  /**
   * A sheet opened over a room view or a custom page (a detail sheet, a room's light sheet) belongs to that view: leaving it closes the sheet.
   * Asked by `setTab` and by the frame when the room itself went away (its last tile left) or the page was deleted.
   */
  private closeSheetsOver(view: string | null, stays: boolean): void {
    if (view !== null && !stays) this.sheets.close();
  }

  private requestFrame(): void {
    this.stale = true;
    this.requestUpdate();
  }

  // A new config or language draws the frame anew, as the legacy panel's draw did (ADR 0016): new elements, the sheets
  // and the popups closed. The update runs now, so the frame is new before anything else reads it.
  private resetFrame(): void {
    this.sheets.forget(LIBRARY_SHEET);
    this.sheets.forget(ASK_SHEET);
    this.sheets.forget(BRIEF_SHEET);
    // a frame started over takes the sheet with it, unclosed: it was seen
    if (this.sheets.isOpen(WHATS_NEW_SHEET)) this.whatsNew.markSeen();
    this.sheets.forget(WHATS_NEW_SHEET);
    // a frame started over takes the tour's targets with it: it ends, and was seen as far as it went
    if (this.tourOpen) this.endTour();
    this.statusOpen = false;
    this.settingsOpen = false;
    this.edit.send('leave'); // the items it was editing are new elements
    this.epoch++;
    this.flush();
  }

  // arrow fields, so the template hands the same functions at every render

  // The header's Ask button opens and closes the Ask sheet. The feature's code is a chunk of its own: the first tap fetches it, and the sheet is drawn once it is there
  // (a house that never taps pays nothing). The popups never stay open beside a sheet, so they close; a chunk that cannot be fetched closes the sheet and says so.
  private readonly onAskToggle = (e: AskToggleEvent): void => {
    e.stopPropagation();
    if (this.sheets.isOpen(ASK_SHEET)) return this.sheets.close(ASK_SHEET);
    this.openAsk();
  };

  // A surface asked about a sensor (spec 36): the Ask sheet opens on it, scoped, through the same path as the header's button. A house without Ask draws no button, so this is a stale event's guard.
  private readonly onAskAbout = (e: AskAboutEvent): void => {
    e.stopPropagation();
    if (!this.askAvailability.value.enabled) return;
    this.openAsk(e.detail);
  };

  // Opens the Ask sheet, with a scope when a surface named one (the host's detail, which replaces a scope already open), and fetches the feature's chunk the first time.
  private openAsk(scope?: AskAboutDetail): void {
    this.settingsOpen = false;
    this.statusOpen = false;
    this.sheets.open(ASK_SHEET, scope);
    if (this.askLoaded) return;
    import('../features/ask/index.ts').then(
      () => (this.askLoaded = true),
      () => {
        this.sheets.close(ASK_SHEET);
        this.toastAct({type: 'show', message: this.store.t('ask.loadFailed'), sticky: true});
      },
    );
  }

  // the sheet's Close button, its backdrop and its swipe
  private readonly onAskClose = (): void => this.sheets.close(ASK_SHEET);

  // The Morning brief at a touch wake (spec 34, ADR 0062): when `briefDue` says so, this screen remembers today and the brief opens. The due check reads only what the entry has
  // (the forecast the shell holds, the temperatures, whether there is a car); the sheet's own rules are in the chunk.
  private briefOnWake(): void {
    const {hass, config, fmt} = this.store;
    if (!hass) return;
    const now = Date.now();
    const today = fmt.isoDay(now);
    const {inside, outside} = readHomeTemperatures(hass.states, config);
    const due = briefDue({
      enabled: config.brief.on,
      compact: this.phone.matches,
      hour: fmt.hourNow(now),
      today,
      shownDay: this.settings.get().briefDay || null,
      subjects: briefSubjects({
        forecastToday: foldForecastDays([...this.forecast.value], at => fmt.isoDay(at)).some(
          day => day.dayKey === today && (day.hi !== null || day.lo !== null),
        ),
        temperatures: inside !== null || outside !== null,
        car: findCar(hass.states) !== null,
      }),
    });
    if (!due) return;
    this.settings.set('briefDay', today);
    this.openBrief();
  }

  // Opens the Morning brief, from a touch wake or the smart stack's card, and fetches the feature's chunk the first time. The popups close, as for every sheet; a chunk that cannot be
  // fetched closes the sheet silently: a missing brief is not worth a toast.
  private openBrief(): void {
    this.settingsOpen = false;
    this.statusOpen = false;
    this.sheets.open(BRIEF_SHEET);
    if (this.briefLoaded) return;
    import('../features/brief/index.ts').then(
      () => (this.briefLoaded = true),
      () => this.sheets.close(BRIEF_SHEET),
    );
  }

  // the brief's Close button, its backdrop, its swipe and its own thirty seconds
  private readonly onBriefClose = (): void => this.sheets.close(BRIEF_SHEET);

  // The first-run sheets wait for a quiet screen (spec 42): no sheet, popup, dialog, edit mode or idle screen
  private get quiet(): boolean {
    return quietScreen({
      sheet: this.sheets.shown !== null,
      popup: this.settingsOpen || this.statusOpen,
      dialog: this.resetOpen || this.pageEditing !== null || this.pageDeleting !== null || this.tourOpen,
      editing: this.edit.state !== 'viewing',
      idle: this.idleState !== 'active',
    });
  }

  // Asked after every draw: a first-run sheet that is due and has the quiet moment opens, one a visit, in the order `firstRunDue` holds (Welcome, What's new, Tour). The welcome is due to the first admin of a fresh install, on any screen;
  // What's new is due on Home after an update, and the tour on Home once the first two seconds are over. The changelog's chunk is fetched only when its sheet is about to show.
  private firstRun(): void {
    // the screen fell asleep under the tour: it ends for this visit (not recorded: the person did not get to it)
    if (this.tourOpen && this.idleState !== 'active') this.tourOpen = false;
    if (this.whatsNewBusy || this.savedConfig.held) return;
    const home = this.viewId === 'home';
    const due = {
      welcome: this.welcomeIsDue,
      'whats-new': this.whatsNew.due && home,
      tour: this.tour.due && home && !this.tourTried,
    };
    switch (firstRunDue(due, this.quiet, this.firstRunShown)) {
      case 'welcome':
        // offered once a visit, whether or not the write that follows its closing lands: a refused write shows it again at the next visit and never twice in one
        this.firstRunShown = true;
        this.openWelcome();
        break;
      case 'whats-new':
        this.openWhatsNew(true);
        break;
      case 'tour':
        this.tourTried = true;
        if (this.startTour()) this.firstRunShown = true;
        break;
    }
  }
  // the tour was tried this visit: a screen with nothing to point at is not tried again at every draw
  private tourTried = false;

  // The tour (spec 42, Install 15): the steps this screen has, read from what is drawn now. False when it has none (a screen with nothing to point at shows no tour, and records nothing).
  private startTour(): boolean {
    const onScreen = targetsOnScreen(this.renderRoot);
    // a look-only screen slides nothing: the slide's step is not walked
    if (this.looksOnly) onScreen.delete('slider');
    const steps = tourSteps({onScreen, arrange: this.arrangeable, t: this.store.t});
    if (steps.length === 0) return false;
    // tried, whichever way it came: a replay's Done whose write is refused does not bring the first-run tour straight back
    this.tourTried = true;
    this.settingsOpen = false;
    this.statusOpen = false;
    this.tourSteps = steps;
    this.tourOpen = true;
    return true;
  }

  // The tour's last Done, Skip or Escape, or the frame starting over: the person has been through it
  private endTour(): void {
    this.tourOpen = false;
    this.tour.markDone();
  }

  // Settings' "Show the tour": the popup closes, Home is shown and the tour walks again, whenever the person asks
  private readonly onShowTour = (e: Event): void => {
    e.stopPropagation();
    this.settingsOpen = false;
    // the dialog gives focus back to what had it when it opened: the gear, not the popup's row that is gone
    this.renderRoot.querySelector<HTMLElement>('#gear')?.focus();
    this.setTab('home');
    void this.updateComplete.then(() => this.startTour());
  };

  // where each target is drawn now, for the tour's cut-out
  private readonly resolveTourTarget = (target: TourTarget): Element | null => findTarget(this.renderRoot, target);

  private readonly onTourClose = (e: Event): void => {
    e.stopPropagation();
    this.endTour();
  };
  // a first-run sheet has shown this visit, and What's new's chunk is on its way
  private firstRunShown = false;
  private whatsNewBusy = false;

  // Opens What's new and fetches its chunk the first time: after an update (`news`: the releases the person has not seen) or from Settings (the running release). Opened by the update, nothing
  // shows when the changelog holds nothing newer than what the person saw (it is recorded as seen), and a screen no longer quiet by the time the chunk arrives waits for the next quiet moment.
  // A chunk that cannot be fetched is skipped for this visit when it came by itself, and said so when the person asked.
  private openWhatsNew(news: boolean): void {
    if (this.whatsNewBusy) return;
    this.whatsNewBusy = true;
    this.settingsOpen = false;
    this.statusOpen = false;
    import('../features/whats-new/index.ts').then(
      ({RELEASES}) => {
        this.whatsNewBusy = false;
        const releases: Release[] = news
          ? newsFor(this.whatsNew.seen, PANEL_VERSION, RELEASES)
          : releaseFor(PANEL_VERSION, RELEASES);
        if (news && releases.length === 0) return this.whatsNew.markSeen();
        // the person may have left Home, or opened something, while the chunk came: the sheet waits for the next quiet Home
        if (news && (!this.quiet || this.viewId !== 'home')) return;
        if (news) this.firstRunShown = true;
        this.whatsNewReleases = releases;
        this.whatsNewLoaded = true;
        this.sheets.open(WHATS_NEW_SHEET);
      },
      () => {
        this.whatsNewBusy = false;
        if (news) this.firstRunShown = true;
        else this.toastAct({type: 'show', message: this.store.t('whatsNew.loadFailed'), sticky: false});
      },
    );
  }
  private whatsNewReleases: readonly Release[] = [];

  // What's new's Done, Close, backdrop and swipe
  private readonly onWhatsNewClose = (): void => this.sheets.close(WHATS_NEW_SHEET);

  /** The sensor the Ask sheet is open on: the host's detail for it, which only `openAsk` gives. */
  private get askScope(): AskAboutDetail | undefined {
    return this.sheets.detail(ASK_SHEET) as AskAboutDetail | undefined;
  }

  /** The house has the Ask sheet: its config names an AI Task entity, and Home Assistant has it. */
  private get hasAsk(): boolean {
    const {ask} = this.store.config;
    return ask !== null && this.store.state(ask.entity) !== undefined;
  }

  // Ask about is offered while the house has Ask and nothing is being arranged (the tiles are the page's then); the value is replaced only when one of its two parts changed.
  private provideAskAvailability(): void {
    const enabled = this.hasAsk && !this.editing;
    const exclude = this.store.config.ask?.exclude ?? EMPTY_EXCLUDE;
    const current = this.askAvailability.value;
    if (current.enabled === enabled && this.askExclude === exclude) return;
    this.askExclude = exclude;
    this.askAvailability.setValue({enabled, excluded: new Set(exclude)});
  }
  private askExclude: readonly string[] = EMPTY_EXCLUDE;

  // The header's gear opens and closes the popup, and closes the Status checks, which never stay open beside it from the gear; its Sleep now
  // closes it and starts the idle clock. Escape reaches it through the sheet host (registered after the Status checks, so those close first),
  // and a tap outside closes it (`onTapOutside`). Arrow fields, so the template hands the same functions at every render.
  private readonly toggleSettings = (e: SettingsToggleEvent): void => {
    e.stopPropagation();
    this.settingsOpen = !this.settingsOpen;
    this.statusOpen = false;
  };

  private closeSettings(): void {
    this.settingsOpen = false;
  }

  // Done (the phone's) and Escape close the popup and give focus back to the gear, which a tap outside does not: the tap went elsewhere
  private readonly closeSettingsToGear = (): void => {
    this.closeSettings();
    this.renderRoot.querySelector<HTMLElement>('#gear')?.focus();
  };

  // the Status checks: the pill opens and closes them, a tap outside and Escape close them
  private closeStatus(): void {
    this.statusOpen = false;
  }

  private readonly onSleepNow = (): void => {
    this.settingsOpen = false;
    this.idle.sleepNow();
  };

  // the Settings popup's "Edit this page" (an admin's, on Home or Lights): the popup closes itself and the page is edited, with no hold
  private readonly onEditPage = (e: Event): void => {
    e.stopPropagation();
    this.settingsOpen = false;
    if (!this.arrangeable) return;
    this.edit.send('menuEdit');
    void this.focusShownView(false);
  };

  // The empty page's Add: edit mode begins on this page and the library opens at once, for what it will hold
  private readonly onEditStart = (e: EditStartEvent): void => {
    e.stopPropagation();
    if (!this.arrangeable || this.edit.state !== 'viewing') return;
    this.edit.send('menuEdit');
    void this.updateComplete.then(() => this.openLibrary());
  };

  // Done: edit mode ends, and focus, which was on the button, goes to the page
  private readonly onEditDone = (): void => {
    this.edit.send('done');
    void this.focusShownView(false);
  };

  // The id of the custom page whose page is being edited, or null while a section's or a room's is.
  private get editedCustomPage(): string | null {
    return this.editedView === null ? null : pageIdOf(this.editedView, this.pages);
  }

  // The title of the page being edited, which the Reset question names: a custom page's and a room's is its name.
  private editedPage(): string {
    const edited = this.kindOfView(this.editedView);
    if (edited?.kind === 'page') return this.pages.find(p => p.id === edited.id)?.name ?? edited.id;
    if (edited?.kind === 'room') return this.rooms.find(r => r.areaId === edited.areaId)?.name ?? edited.areaId;
    return this.store.t(edited?.feature.title ?? 'home.title');
  }

  // The pane of the page being edited (Home's, the Lights tab's, a dashboard's, the room view's or a custom page's), which saves what edit mode changes and takes back what Undo gives; it draws in this root's light DOM.
  private get editedPane(): ArrangedPage | null {
    const edited = this.kindOfView(this.editedView);
    if (!edited) return null;
    const selector =
      edited.kind === 'page'
        ? '#pane-page hp-custom-page'
        : edited.kind === 'room'
          ? '#pane-room hp-room-page'
          : edited.kind === 'dashboard'
            ? `#pane-${edited.feature.key} > hp-dashboard-pane`
            : `hp-${edited.feature.key}-pane`;
    const pane = this.renderRoot.querySelector<HTMLElement & Partial<ArrangedPage>>(selector);
    return pane && typeof pane.restore === 'function' && typeof pane.resetPage === 'function'
      ? (pane as ArrangedPage)
      : null;
  }

  // The edited pane, when it can take an add from the library (Home's and a dashboard's, the `ArrangedPane`s): its groups and its add
  private get libraryPane(): LibraryPage | null {
    const pane = this.editedPane as Partial<LibraryPage> | null;
    return pane && typeof pane.libraryGroups === 'function' && typeof pane.addItem === 'function'
      ? (pane as LibraryPage)
      : null;
  }

  // A change was saved: the edit controller keeps what was saved before it for Undo. A removal is also said (the live region) and offered back on a toast.
  private readonly onEditSaved = (e: EditSavedEvent): void => {
    e.stopPropagation();
    const {before, removed} = e.detail;
    this.edit.record(before);
    if (!removed) return;
    const {t} = this.store;
    this.say(t('arrange.removedLive'));
    this.toastAct({
      type: 'show',
      message: t('arrange.removed'),
      sticky: false,
      // the toast's Undo takes back this removal only: once something else was undone or changed, it does nothing
      action: {label: t('arrange.undo'), run: () => this.edit.peekUndo() === before && void this.undo()},
    });
  };

  // The live region says it even when it is the same words as the last time (two removals in a row)
  private say(message: string): void {
    this.announcement = '';
    void this.updateComplete.then(() => {
      this.announcement = message;
    });
  }

  // a save of the page is waiting on Home Assistant, or none is
  private readonly onEditBusy = (e: EditBusyEvent): void => {
    e.stopPropagation();
    this.saving = e.detail.busy;
  };

  // Undo: the layout saved before the last change is saved again; a refusal (the pane toasts it) leaves the stack as it was
  private async undo(): Promise<void> {
    const pane = this.editedPane;
    if (this.undoing || this.saving || this.dockSaving || !this.editing) return;
    const entry = this.edit.peekUndo();
    // a layout is the edited page's pane to save, the dock the shell's own
    if (!entry || (!('dock' in entry) && !pane)) return;
    this.edit.takeUndo();
    this.undoing = true;
    try {
      if (await ('dock' in entry ? this.restoreDock(entry) : pane!.restore(entry))) {
        this.say(this.store.t('arrange.undone'));
        this.toastAct({type: 'dismiss'});
      } else this.edit.putBack(entry);
    } finally {
      this.undoing = false;
    }
    await this.keepBarFocus();
  }

  // Undo is disabled while it saves and when nothing is left, and a disabled button drops the focus: it goes back to Undo, or to the next control of the bar when nothing is left to take back
  private async keepBarFocus(): Promise<void> {
    await this.updateComplete;
    const now = (this.renderRoot as ShadowRoot).activeElement as HTMLButtonElement | null;
    if (!now || now.disabled)
      this.renderRoot.querySelector<HTMLElement>(this.edit.canUndo ? '.editundo' : '.editreset')?.focus();
  }

  private readonly onEditUndo = (): void => void this.undo();

  // Add asks for the library as an element asks for its sheet (ADR 0021): the event bubbles up to the frame, which opens it
  private readonly onEditAdd = (e: Event): void => {
    e.currentTarget?.dispatchEvent(new SheetRequestEvent(LIBRARY_SHEET));
  };

  private readonly onResetAsk = (): void => {
    this.resetOpen = true;
  };

  // the dialog closes itself; focus is put back on Reset, as a browser that does not focus a button on a tap would lose it
  private readonly onResetCancel = (): void => {
    this.resetOpen = false;
    this.renderRoot.querySelector<HTMLElement>('.editreset')?.focus();
  };

  private readonly onResetConfirm = (): void => {
    this.resetOpen = false;
    this.renderRoot.querySelector<HTMLElement>('.editreset')?.focus();
    // said only when something was written: a page that already shows the panel's layout has nothing to reset
    void this.editedPane?.resetPage().then(result => {
      if (result === 'done') this.say(this.store.t('arrange.resetDone'));
    });
  };

  // an item was lifted or put down: the edit state has a `dragging` between
  private readonly onEditDrag = (e: EditDragEvent): void => {
    e.stopPropagation();
    this.edit.send(e.detail.phase === 'start' ? 'dragStart' : 'drop');
  };

  // the page worded a move or an add: the live region says it, even when it is the same words as the last time. While the library is open (a modal sheet) its own region is the one heard.
  private readonly onEditAnnounce = (e: EditAnnounceEvent): void => {
    e.stopPropagation();
    this.announce(e.detail.message);
  };

  // said in the live region the person hears: the library's while it is open (a modal sheet), the frame's otherwise
  private announce(message: string): void {
    if (this.sheets.isOpen(LIBRARY_SHEET)) this.sayInLibrary(message);
    else this.say(message);
  }

  private sayInLibrary(message: string): void {
    this.libraryAnnouncement = '';
    void this.updateComplete.then(() => {
      this.libraryAnnouncement = message;
    });
  }

  // ---- the dock in edit mode (spec 40, "The dock and custom pages") ----

  /** A section's name in the panel's language, or a custom page's own: what a screen reader hears of it. */
  private nameOf(key: string): string {
    const feature = FEATURES.find(f => f.key === key);
    return feature ? this.store.t(feature.title) : (this.pages.find(p => pageKey(p.id) === key)?.name ?? key);
  }

  // Writes the dock (the raw value is what a save merges into, so Home's layouts and a newer panel's keys stay); a refusal puts the old one back and says why, until dismissed. Never rejects.
  private async saveDock(next: (saved: SavedDock | undefined) => SavedDock): Promise<void> {
    const before: SavedDock = this.dockData.parsed.dock ?? {order: [], hidden: []};
    this.dockSaving = true;
    try {
      await this.dockData.set(fresh => ({dock: next(parseSystemData(fresh).dock)}));
      // saved: what was saved before it is what Undo gives back, on the stack the layouts' changes are on
      this.edit.record({dock: before});
    } catch (error) {
      this.dockNotSaved(error);
    } finally {
      this.dockSaving = false;
    }
  }

  // An admin turned a person's Look-only switch under People: the house's `look_only` is written (the raw value is what the save merges into); a refusal says why, until dismissed.
  private readonly onLookOnlyChange = async (e: LookOnlyChangeEvent): Promise<void> => {
    const {userId, on} = e.detail;
    try {
      await this.dockData.set(fresh => withLookOnly(fresh, userId, on));
    } catch (error) {
      this.toastAct({
        type: 'show',
        message: this.store.t('settings.people.notSaved', {reason: rejectionReason(error)}),
        sticky: true,
      });
    }
  };

  // An admin turned Hide sensitive under People (spec 41, D16): the house's `hide_sensitive` is written; a refusal says why, until dismissed.
  private readonly onHideSensitiveChange = async (e: HideSensitiveChangeEvent): Promise<void> => {
    try {
      await this.dockData.set({hide_sensitive: e.detail.on});
    } catch (error) {
      this.toastAct({
        type: 'show',
        message: this.store.t('settings.people.notSaved', {reason: rejectionReason(error)}),
        sticky: true,
      });
    }
  };

  private dockNotSaved(error: unknown): void {
    this.toastAct({
      type: 'show',
      message: this.store.t('arrange.notSaved', {reason: rejectionReason(error)}),
      sticky: true,
    });
  }

  // Undo of a change of the dock: the dock saved before it is saved again, whole; whether Home Assistant accepted it
  private async restoreDock(entry: DockSnapshot): Promise<boolean> {
    try {
      await this.dockData.set({dock: entry.dock});
      return true;
    } catch (error) {
      this.dockNotSaved(error);
      return false;
    }
  }

  /** The registry order this shape starts from, which a saved order is laid over. */
  private get dockOrder(): readonly FeatureDescriptor[] {
    return this.compact ? PHONE_ORDER : FEATURES;
  }

  // A drop or an arrow key: the order of the sections after Home that were moved is saved, and the move is said with the section's place among the rows.
  private onDockReorder(order: string[]): void {
    // a drop that lands after edit mode ended is not saved and not said
    if (!this.dockEditing) return;
    const {dock} = this.dockData.parsed;
    const moved = movedItem(this.dragKeys(), order, this.dockGrabbed);
    const next = (saved: SavedDock | undefined) => reorderedDock(saved, this.dockOrder, this.pages, this.shown, order);
    if (moved) {
      const rows = dockRows(this.dockOrder, this.pages, next(dock), this.shown);
      const position = rows.findIndex(row => row.key === moved.key) + 1;
      this.announcement = this.store.t('arrange.moved', {
        name: this.nameOf(moved.key),
        position,
        total: rows.length,
      });
    }
    void this.saveDock(next);
  }

  // The remove badge or the Delete key: the section leaves the dock, and what had focus there moves to its neighbour.
  private hideSection(key: string): void {
    const {dock} = this.dockData.parsed;
    const order = this.dockOrder;
    if (!this.dockEditing || hideFromDock(dock, order, this.pages, this.shown, key) === null) return;
    const index = this.rows.findIndex(row => row.key === key);
    const focused = (this.renderRoot as ShadowRoot).activeElement;
    const neighbour = (this.rows[index + 1] ?? this.rows[index - 1])?.key;
    this.announcement = this.store.t('arrange.dock.hiddenSaid', {name: this.nameOf(key)});
    void this.saveDock(
      saved => hideFromDock(saved, order, this.pages, this.shown, key) ?? saved ?? {order: [], hidden: []},
    );
    if (focused instanceof HTMLElement && focused.dataset.tab === key && neighbour !== undefined)
      void this.focusTab(neighbour);
  }

  // The More page's badge or Delete: the section leaves the dock from there, without being brought into the bar first.
  private readonly onMoreHide = (e: HideSectionEvent): void => {
    e.stopPropagation();
    this.hideSection(e.detail.key);
  };

  // A tap on a hidden section in the edit bar: it comes back at the end of the dock.
  private readonly onShowSection = (key: string): void => {
    const {dock} = this.dockData.parsed;
    const order = this.dockOrder;
    if (!this.dockEditing || showInDock(dock, order, this.pages, this.shown, key) === null) return;
    this.announcement = this.store.t('arrange.dock.shownSaid', {name: this.nameOf(key)});
    void this.saveDock(
      saved => showInDock(saved, order, this.pages, this.shown, key) ?? saved ?? {order: [], hidden: []},
    );
  };

  // ---- the house's pages (spec 40, "The dock and custom pages"): add, rename and delete, each one save of the system data ----

  // the page the editor is open for, and the name the delete question asks about: kept while the dialog leaves, so its words do not change as it fades
  private editorPage: HousePage | null = null;
  private deletingName = '';

  // The dock's + button: the editor opens for a new page, in edit mode and while the house has room for one
  private readonly onAddPage = (): void => {
    if (!this.dockEditing || !canAddPage(this.pages)) return;
    this.editorPage = null;
    this.pageEditing = {id: null};
  };

  // A page's dock button or More cell asks for its menu (Rename, Delete); the menu hangs from the button that asked
  private openPageMenu(anchor: HTMLElement, id: string): void {
    const page = this.pages.find(p => p.id === id);
    if (!this.dockEditing || !page) return;
    this.renderRoot.querySelector<PageMenu>('hp-page-menu')?.openFor(anchor, id, page.name);
  }

  private readonly onMoreMenu = (e: PageMenuRequestEvent): void => {
    e.stopPropagation();
    this.openPageMenu(e.detail.anchor, e.detail.id);
  };

  // A choice in the menu: Rename opens the editor on the page, Delete asks first
  // The page's editor and its delete question are drawn from the first time one opens, and stay after (so each one fades as it leaves): a panel whose pages nobody touched has no dialog of theirs in it.
  private pageDialogsMounted = false;
  // The page's name sits in the heading as text the browser's translation leaves alone, the words around it translated
  private nameInHeading(heading: string, name: string): TemplateResult {
    const [before = '', after = ''] = heading.split(NAME_MARK);
    return html`${before}<span translate="no">${name}</span>${after}`;
  }

  private pageDialogs() {
    if (this.pageEditing !== null || this.pageDeleting !== null) this.pageDialogsMounted = true;
    if (!this.pageDialogsMounted) return nothing;
    return html`<hp-page-editor
        data-modal-keep
        .open=${this.pageEditing !== null}
        .page=${this.editorPage}
        @page-save=${this.onPageSave}
        @page-cancel=${this.onPageCancel}
      ></hp-page-editor>
      <hp-dialog
        data-modal-keep
        .open=${this.pageDeleting !== null}
        .heading=${this.nameInHeading(this.store.t('pages.delete.title', {name: NAME_MARK}), this.deletingName)}
        .line=${this.store.t('pages.delete.line')}
        .confirmLabel=${this.store.t('pages.delete')}
        .cancelLabel=${this.store.t('pages.cancel')}
        @dialog-confirm=${this.onPageDeleteConfirm}
        @dialog-cancel=${this.onPageDeleteCancel}
      ></hp-dialog>`;
  }

  private readonly onPageMenuPick = (e: PageMenuPickEvent): void => {
    e.stopPropagation();
    const {id, action} = e.detail;
    const page = this.pages.find(p => p.id === id);
    if (!page) return;
    if (action === 'rename') {
      this.editorPage = page;
      this.pageEditing = {id};
    } else {
      this.deletingName = page.name;
      this.pageDeleting = id;
    }
  };

  // Save: the page is added, or renamed, in one save of the house's system data
  private readonly onPageSave = (e: PageSaveEvent): void => {
    e.stopPropagation();
    const editing = this.pageEditing;
    this.pageEditing = null;
    if (!editing) return;
    const {name, icon} = e.detail;
    if (editing.id === null) void this.addPage(name, icon);
    else void this.changePage(editing.id, name, icon);
  };

  // Cancel, Escape: the draft is dropped, and the focus goes back to what asked for the editor
  private readonly onPageCancel = (e: Event): void => {
    e.stopPropagation();
    const id = this.pageEditing?.id;
    this.pageEditing = null;
    void this.focusPageControl(id ?? null);
  };

  private readonly onPageDeleteCancel = (): void => {
    const id = this.pageDeleting;
    this.pageDeleting = null;
    void this.focusPageControl(id);
  };

  private readonly onPageDeleteConfirm = (): void => {
    const id = this.pageDeleting;
    this.pageDeleting = null;
    if (id !== null) void this.removePage(id);
  };

  // The focus goes to the page's dock button, or to the + button for no page: what a dialog gave it back to is gone (the menu's entry)
  private async focusPageControl(id: string | null): Promise<void> {
    await this.updateComplete;
    const root = this.renderRoot as ShadowRoot;
    const control =
      id === null ? root.querySelector('#addtab') : root.querySelector(`.rtab[data-tab="${CSS.escape(pageKey(id))}"]`);
    (control instanceof HTMLElement && !control.hidden ? control : null)?.focus();
  }

  // Writes the pages through the dock's one controller (the raw value is what a save merges into, so the layouts, the dock and a newer panel's keys stay); `patch` says null for a change that no longer applies (another screen added the
  // eighth page first, or deleted this one). A refusal puts the old value back and says why. Resolves whether the change was saved; never rejects.
  private async savePages(patch: (fresh: PanelSystemData | null) => Partial<PanelSystemData> | null): Promise<boolean> {
    let applied = false;
    this.dockSaving = true;
    try {
      await this.dockData.set(fresh => {
        const next = patch(fresh);
        applied = next !== null;
        return next ?? {};
      });
      return applied;
    } catch (error) {
      this.dockNotSaved(error);
      return false;
    } finally {
      this.dockSaving = false;
    }
  }

  // A new page: its id is made here, once, from a random id and never from the name. Saved, it is shown and edit mode goes on there, with the library open for what the page will hold.
  private async addPage(name: string, icon: string): Promise<void> {
    let id: string;
    try {
      // `randomUUID` is only there in a secure context, and a house is often served over plain HTTP on its address: `randomSeed` falls back to random bytes
      id = newPageId(this.pages, () => randomSeed(crypto));
    } catch (error) {
      this.dockNotSaved(error);
      this.say(this.store.t('pages.addFailed', {name}));
      return;
    }
    if (!(await this.savePages(fresh => withPageAdded(fresh, {id, name, icon})))) {
      this.say(this.store.t('pages.addFailed', {name}));
      return;
    }
    const key = pageKey(id);
    this.editedView = key; // the same edit mode, on the page it made
    this.setTab(key);
    await this.updateComplete;
    this.openLibrary();
    this.announce(this.store.t('pages.added', {name}));
  }

  private async changePage(id: string, name: string, icon: string): Promise<void> {
    this.say(
      this.store.t(
        (await this.savePages(fresh => withPageChanged(fresh, id, {name, icon})))
          ? 'pages.renamed'
          : 'pages.renameFailed',
        {name},
      ),
    );
    void this.focusPageControl(id);
  }

  // Delete, once asked: the page, its layouts and its place in the dock go in one save. The page on screen gives way to Home, in the same edit mode.
  private async removePage(id: string): Promise<void> {
    const page = this.pages.find(p => p.id === id);
    if (!page) return;
    const index = this.rows.findIndex(row => row.key === pageKey(id));
    const neighbour = (this.rows[index + 1] ?? this.rows[index - 1])?.key;
    // the flag is up from the save to the switch to Home, whichever of the two the dock's data reaches first: a delete made on this screen carries edit mode to Home, a page that went away by another road ends it
    this.deletedHere = id;
    try {
      if (!(await this.savePages(fresh => withoutPage(fresh, id)))) {
        this.say(this.store.t('pages.deleteFailed', {name: page.name}));
        return;
      }
      this.say(this.store.t('pages.deleted', {name: page.name}));
      if (this.customPage === id) this.setTab('home');
    } finally {
      this.deletedHere = null;
    }
    // the focus stays on a button that is drawn: the next page's, or the next row's when the delete was made from More (whose cell is gone with the page)
    void this.focusDockAfterDelete(neighbour);
  }

  // The id of the page this screen is deleting: set while its save and the switch to Home run
  private deletedHere: string | null = null;

  private async focusTab(key: string): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(`.rtab[data-tab="${CSS.escape(key)}"]`)?.focus();
  }

  private async focusDockAfterDelete(neighbour: string | undefined): Promise<void> {
    await this.updateComplete;
    await sheetsDrawn();
    const root = this.renderRoot as ShadowRoot;
    const drawn = (key: string | undefined) => {
      const button = key === undefined ? null : root.querySelector<HTMLElement>(`.rtab[data-tab="${CSS.escape(key)}"]`);
      return button && button.checkVisibility() ? button : null;
    };
    // More stays on screen when the page was deleted from it: the focus goes to the neighbour's cell there, or the first one
    if (this.moreList) {
      const more = root.querySelector('hp-more-page');
      await more?.updateComplete;
      if (more?.focusCell(neighbour)) return;
    }
    // the phone's bar holds a few rows: the neighbour may be one that sits under More, so the focus goes to the first button the bar draws
    const target = drawn(neighbour) ?? root.querySelector<HTMLElement>('.rtab:not([hidden])[data-ph]:not(.rmore)');
    target?.focus();
  }

  private readonly onDockFocus = (e: FocusEvent): void => {
    const on = e.target instanceof HTMLElement && e.target.matches('.rtab[data-unit]');
    // a custom page's button says its own keys: the menu key opens Rename and Delete
    const hint =
      on && e.target instanceof HTMLElement && isPageKey(e.target.dataset.tab ?? '')
        ? 'pages.dock.hint'
        : 'arrange.dock.hint';
    if (on !== this.dockFocused || hint !== this.dockHint) {
      this.dockFocused = on;
      this.dockHint = hint;
      this.requestUpdate();
    }
  };

  // The hint follows the focus from item to item without a render: a render between the focus leaving one item and reaching the next would find the document with no focus (a control that gives a lost focus back
  // would take it). Only a focus that has left the items (a moment after, when it has not arrived at another) takes the hint away.
  // A press on an item's controls (the badge, the menu button, the size handle) takes the focus on the press and leaves the hint as it is: the hint's row pads the page's end, and taking it away there would
  // shorten a page scrolled to its end between the press and its release, so the page would jump under the finger and the release land beside the control (a second Remove right after a first was lost).
  private readonly onItemFocus = (e: FocusEvent): void => {
    clearTimeout(this.itemBlurTimer);
    const path = e.composedPath();
    if (path.some(n => n instanceof HTMLElement && n.localName === 'hp-item-controls')) return;
    // a pane that draws in a shadow root of its own (Lights) retargets the event to its host: the item is the first of the path
    const target = path[0];
    const on = target instanceof HTMLElement && target.matches('hp-page-grid[data-arranging] > [data-key][tabindex]');
    if (on !== this.itemFocused) {
      this.itemFocused = on;
      this.requestUpdate();
    }
  };

  private readonly onItemBlur = (): void => {
    clearTimeout(this.itemBlurTimer);
    this.itemBlurTimer = setTimeout(() => {
      if (!this.itemFocused) return;
      this.itemFocused = false;
      this.requestUpdate();
    });
  };

  private readonly onDockBlur = (): void => {
    if (this.dockFocused) {
      this.dockFocused = false;
      this.requestUpdate();
    }
  };

  // The floating row's height goes to a custom property of the frame, plus the gap above the bar: the page pads its end and a toast rises by it.
  private watchAux(): void {
    const aux = this.renderRoot.querySelector('.editaux');
    if (aux === this.auxWatched) return;
    if (typeof ResizeObserver === 'undefined') return;
    this.auxObserver ??= new FrameResizeObserver(() => this.setAuxHeight());
    if (this.auxWatched) this.auxObserver.unobserve(this.auxWatched);
    this.auxWatched = aux;
    if (aux) this.auxObserver.observe(aux);
    this.setAuxHeight();
  }

  // The edit bar's own height goes to a custom property of the frame, which a toast clears: the bar wraps into two rows on a phone (and French wraps it on a tablet's narrower panel), so it is not a fixed 56 px.
  private watchBar(): void {
    const bar = this.renderRoot.querySelector('.editbar');
    if (bar === this.barWatched) return;
    if (typeof ResizeObserver === 'undefined') return;
    this.barObserver ??= new FrameResizeObserver(() => this.setBarHeight());
    if (this.barWatched) this.barObserver.unobserve(this.barWatched);
    this.barWatched = bar;
    if (bar) this.barObserver.observe(bar);
    this.setBarHeight();
  }

  private setBarHeight(): void {
    const height = this.barWatched?.getBoundingClientRect().height ?? 0;
    const app = this.renderRoot.querySelector<HTMLElement>('#app');
    if (height > 0) app?.style.setProperty('--editbar-h', `${Math.ceil(height)}px`);
    else app?.style.removeProperty('--editbar-h');
  }

  // The named side dock's width goes to a custom property of the frame, which the page's left inset and the edit bar's centre read; the other layouts leave it unset.
  private watchRail(): void {
    const rail = this.appearance.value.dock === 'side-labels' ? this.renderRoot.querySelector('#rail') : null;
    if (rail === this.railWatched) return;
    if (typeof ResizeObserver === 'undefined') return;
    this.railObserver ??= new FrameResizeObserver(() => this.setRailWidth());
    if (this.railWatched) this.railObserver.unobserve(this.railWatched);
    this.railWatched = rail;
    if (rail) this.railObserver.observe(rail);
    this.setRailWidth();
  }

  // The panel's distance from the window's left edge goes to a custom property of the frame, which the column, the edit bar and a toast read; only the side layouts have it (the bottom dock stays centred on the window as it was).
  private watchPanel(): void {
    const side = this.sideDock;
    if (side === (this.panelObserver !== undefined)) return;
    if (side && typeof ResizeObserver !== 'undefined') {
      this.panelObserver = new FrameResizeObserver(() => this.setPanelLeft());
      this.panelObserver.observe(this);
    } else {
      this.panelObserver?.disconnect();
      this.panelObserver = undefined;
    }
    this.setPanelLeft();
  }

  private setPanelLeft(): void {
    const app = this.renderRoot.querySelector<HTMLElement>('#app');
    if (this.sideDock)
      app?.style.setProperty('--panel-left', `${Math.max(0, Math.round(this.getBoundingClientRect().left))}px`);
    else app?.style.removeProperty('--panel-left');
  }

  // Home Assistant 2026.12 pads the element that holds the panel by the screen's safe area (ha-panel-custom); an older one pads nothing. What it took
  // is measured here (`--hp-ha-inset-top`, `--hp-ha-inset-bottom`) so that a phone's frame adds only the rest of the inset and the header does not sit a
  // second status bar's height below the clock (phone.css).
  private setHostInsets(): void {
    const host = this.parentElement;
    const style = host ? getComputedStyle(host) : undefined;
    for (const [side, value] of [
      ['top', style?.paddingTop],
      ['bottom', style?.paddingBottom],
    ] as const) {
      const px = Number.parseFloat(value ?? '') || 0;
      if (px > 0) this.style.setProperty(`--hp-ha-inset-${side}`, `${px}px`);
      else this.style.removeProperty(`--hp-ha-inset-${side}`);
    }
  }

  private setRailWidth(): void {
    const width = this.railWatched?.getBoundingClientRect().width ?? 0;
    const app = this.renderRoot.querySelector<HTMLElement>('#app');
    if (width > 0) app?.style.setProperty('--dock-w', `${Math.ceil(width)}px`);
    else app?.style.removeProperty('--dock-w');
  }

  private setAuxHeight(): void {
    const height = this.auxWatched?.getBoundingClientRect().height ?? 0;
    this.renderRoot
      .querySelector<HTMLElement>('#app')
      ?.style.setProperty('--edithidden-h', height > 0 ? `${Math.ceil(height) + 8}px` : '0px');
  }

  // A hold on a dock button (spec 50, ADR 0071): the page's dock actions, asked of its descriptor, in a menu at the button. The shell imports no feature: `FEATURES` is the registry.
  private readonly dockHold = new DockHold(this, {
    actionsOf: key => (isFeatureKey(key) ? (FEATURES.find(f => f.key === key)?.dockActions?.(this.env) ?? []) : []),
    allowed: () => !this.editing && this.idleState === 'active' && this.sheets.shown === null && !this.looksOnly,
    onHold: (button, actions) => this.openDockMenu(button, actions),
  });

  // the key of the button whose dock menu is open, for its `aria-expanded`
  private get dockMenu(): DockMenu | null {
    return this.renderRoot.querySelector('hp-dock-menu');
  }

  private openDockMenu(button: HTMLElement, actions: readonly DockAction[]): void {
    const row = this.rows.find(r => r.key === button.dataset.tab);
    this.dockMenuFor = button.dataset.tab ?? null;
    this.dockMenu?.openFor(button, row ? rowName(row, this.store.t) : '', actions);
  }

  private readonly onDockMenuToggle = (e: Event): void => {
    if (!(e as CustomEvent<{open: boolean}>).detail.open) this.dockMenuFor = null;
  };

  // The dock's pointer: a finger on a button lifts it (not on its remove badge, whose tap is a click), and the edit state has a `dragging` while it is up.
  private readonly onDockDown = (e: PointerEvent): void => {
    this.dockMoved = false;
    // outside edit mode a press on a button is the hold's (spec 50); the drag below is edit mode's
    if (!this.dockEditing) return this.dockHold.onPointerDown(e);
    if (
      e
        .composedPath()
        .some(n => n instanceof Element && (n.classList.contains('dockrm') || n.classList.contains('dockmenu')))
    )
      return;
    this.dockDownAt = {x: e.clientX, y: e.clientY};
    this.dockReorder.onPointerDown(e);
    this.dockGrabbed = this.dockReorder.lifted ?? undefined;
    if (this.dockReorder.lifted !== null) this.edit.send('dragStart');
  };

  // the tablist's pointer move: edit mode's drag, or outside it the hold's slop
  private readonly onDockMove = (e: PointerEvent): void => {
    if (this.dockEditing) this.dockReorder.onPointerMove(e);
    else this.dockHold.onPointerMove(e);
  };

  private readonly onDockUp = (e: PointerEvent): void => {
    if (!this.dockEditing) this.dockHold.onPointerUp(e);
    const lifted = this.dockReorder.lifted !== null;
    this.dockReorder.onPointerUp(e);
    if (lifted) this.edit.send('drop');
    // a press that moved was a drag, whose click (the browser sends one to the button it began on) is not a tap
    const at = this.dockDownAt;
    this.dockMoved = at !== undefined && Math.hypot(e.clientX - at.x, e.clientY - at.y) > HOLD_SLOP;
    this.dockDownAt = undefined;
  };

  // In edit mode a tap on a section's badge hides it, and the click that ends a drag is no tap; both are stopped on their way down, before the button's own click. A tap on the button itself shows its section, as it does
  // out of edit mode, and the change of section ends edit mode.
  private readonly onDockClick = {
    handleEvent: (e: Event): void => {
      const dragged = this.dockMoved;
      this.dockMoved = false;
      // the click after a completed hold goes no further (spec 50)
      if (!this.dockEditing) return this.dockHold.onClickCapture.handleEvent(e);
      const path = e.composedPath();
      const tab = path.find((n): n is HTMLElement => n instanceof HTMLElement && n.matches('.rtab[data-tab]'));
      if (!tab) return;
      const badge = path.some(n => n instanceof Element && n.classList.contains('dockrm'));
      const menu = path.some(n => n instanceof Element && n.classList.contains('dockmenu'));
      if (!badge && !menu && !dragged) return;
      e.stopPropagation();
      if (badge) this.hideSection(tab.dataset.tab!);
      else if (menu) this.openPageMenu(tab, pageIdOf(tab.dataset.tab!, this.pages) ?? '');
    },
    capture: true,
  };

  // In edit mode the menu key, Shift+F10 and a right click on a custom page's button open its menu (Rename, Delete), as the badge at its corner does for a finger.
  // The key is answered on its `keydown` (`onDockKey`), not on the `contextmenu` that Chromium makes of it: WebKit makes none, so a menu that waited for one would never open there (#1000).
  private readonly onDockContext = (e: MouseEvent): void => {
    // the `contextmenu` that follows a menu key the dock has answered is that key's own: the menu is open already (`onKeyMenuEcho` keeps the browser's away)
    if (this.keyMenuEcho()) return this.dockEditing ? undefined : e.preventDefault();
    // outside edit mode a right click opens the button's dock menu, where its page has one (spec 50); the browser's own menu stays on any other
    if (!this.dockEditing) return this.dockHold.onContextMenu(e);
    const tab = e
      .composedPath()
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.matches('.rtab[data-tab]'));
    const id = tab ? pageIdOf(tab.dataset.tab!, this.pages) : null;
    if (!tab || id === null) return;
    e.preventDefault();
    this.openPageMenu(tab, id);
  };

  // when the menu key (or Shift+F10) last opened a page's menu from the dock, so that the `contextmenu` Chromium makes of the same key does not open it again
  private dockMenuKeyAt = Number.NEGATIVE_INFINITY;

  private keyMenuEcho(): boolean {
    return Date.now() - this.dockMenuKeyAt < KEY_MENU_MS;
  }

  // That `contextmenu` goes to wherever the focus is when Chromium makes it: on Windows it comes with the key's keyup, when the page's menu may have the focus already, out of the dock.
  // The host hears it wherever it lands in the panel, and the browser's own menu does not open over the page's.
  private readonly onKeyMenuEcho = (e: Event): void => {
    if (this.keyMenuEcho()) e.preventDefault();
  };

  // The dock's keys: in edit mode an arrow key moves the focused button and Delete hides it, as the kit's drag lets Lights' tiles move; otherwise the tabs' keys (`onTabsKey`).
  private readonly onDockKey = (e: KeyboardEvent): void => {
    // outside edit mode the menu key and Shift+F10 on a button with dock actions open its menu (spec 50); the arrows, Home, End, Enter and Space stay the tabs'
    if (!this.dockEditing && this.dockHold.onKeyDown(e)) {
      this.dockMenuKeyAt = Date.now();
      return;
    }
    if (this.dockEditing) {
      const tab = e
        .composedPath()
        .find((n): n is HTMLElement => n instanceof HTMLElement && n.matches('.rtab[data-tab]'));
      this.dockGrabbed = tab?.dataset.tab;
      this.dockMoved = false;
      if ((e.key === 'Delete' || e.key === 'Backspace') && tab && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        return this.hideSection(tab.dataset.tab!);
      }
      const page = tab ? pageIdOf(tab.dataset.tab!, this.pages) : null;
      if (isMenuKey(e) && tab && page !== null) {
        e.preventDefault();
        this.dockMenuKeyAt = Date.now();
        return this.openPageMenu(tab, page);
      }
      this.dockReorder.onKeyDown(e);
      if (e.defaultPrevented) return;
    }
    this.onTabsKey(e);
  };

  // edit mode began or ended: it is said, and the popups give way to it. A drag and its drop change nothing the household hears.
  private onEditChange(state: EditState, before: EditState): void {
    const {t} = this.store;
    if (before === 'viewing') {
      this.dockMenu?.close();
      this.editedView = this.viewId;
      // the edit bar starts on whose layout is shown: someone who is not an admin arranges for themselves alone (spec 41, D10)
      this.setEditOwner(this.store.isAdmin ? (this.editedPane?.ownerShown?.() ?? 'house') : 'person');
      this.settingsOpen = false;
      this.statusOpen = false;
      this.announcement = t('arrange.editMode');
    } else if (state === 'viewing') {
      this.announcement = t('arrange.done');
      this.resetOpen = false;
      // the sheet goes with edit mode (three minutes, idle, a section): focus was to return to the Add button, which is gone with the bar, so it goes to the page
      if (this.sheets.isOpen(LIBRARY_SHEET)) {
        this.sheets.close(LIBRARY_SHEET);
        void this.focusShownView();
      }
    }
  }

  // the panes' pointer: a swipe between sections on a phone, and the hold that enters edit mode; each hears every press and says for itself whether it is one
  private readonly onPanesDown = (e: PointerEvent): void => {
    this.sectionSwipe.onPointerDown(e);
    this.hold.onPointerDown(e);
  };

  private readonly onPanesUp = (e: PointerEvent): void => {
    this.sectionSwipe.onPointerUp(e);
    this.hold.onPointerUp(e);
  };

  private readonly onPanesCancel = (e: PointerEvent): void => {
    this.sectionSwipe.onPointerCancel();
    this.hold.onPointerUp(e);
  };

  // a tile or a room of the More page, a room card or the Home card's header asks for a tab: the tab shows
  private readonly onTabSelect = (e: TabSelectEvent): void => {
    const {detail} = e;
    this.setTab('room' in detail ? roomTab(detail.room) : 'page' in detail ? pageKey(detail.page) : detail.key);
    // the button that asked was in the pane that is now hidden: focus goes to the view that shows (WCAG 2.4.3)
    void this.focusShownView();
  };

  // Focus goes to the room's heading, or to the pane of the section shown (a tabpanel with tabindex -1), once the frame and the room pane have drawn. Entering and leaving edit mode pass `scroll: false`: the person is
  // where they were, and a page that jumps by the header's height moves what they were looking at.
  // A sheet that closed with it lets the page go once it has drawn (focus-containment.ts): until then the view is inert and would not take the focus.
  private async focusShownView(scroll = true): Promise<void> {
    await this.updateComplete;
    await sheetsDrawn();
    const options = {preventScroll: !scroll};
    if (this.moreList) return this.renderRoot.querySelector<HTMLElement>('#pane-more')?.focus(options);
    // a section that More opened has its Back above it: the focus brings the view's top into sight, not the pane's, which would scroll Back away
    const top = () => {
      if (scroll && this.backToMore) this.renderRoot.querySelector('#app')?.scrollIntoView({block: 'start'});
    };
    if (this.customPage !== null) {
      this.renderRoot.querySelector('hp-custom-page')?.focusHeading();
      return top();
    }
    if (this.room === null) {
      this.renderRoot.querySelector<HTMLElement>(`#pane-${this.visible}`)?.focus(options);
      return top();
    }
    const pane = this.renderRoot.querySelector('hp-room-pane');
    await pane?.updateComplete;
    await pane?.focusHeading(options);
  }

  // an element asked upward for a sheet, or for the toast; the event stops here, it is the panel's business
  private readonly onSheetRequest = (e: SheetRequestEvent): void => {
    e.stopPropagation();
    const {id, detail} = e.detail;
    // the Status checks are a popup the shell keeps, not a sheet: a sheet opened after them leaves them open beneath it
    if (id === STATUS_SHEET) this.statusOpen = true;
    // the library is the page's, so it opens only while the page is edited (a stale tap on Add, after Done, does nothing)
    else if (id === LIBRARY_SHEET) this.openLibrary();
    else if (id === HOUSE_SETTINGS_SHEET) this.openHouseSettings(detail);
    // the smart stack's Morning brief card: the brief's chunk may not be there yet
    else if (id === BRIEF_SHEET) this.openBrief();
    // Settings' What's new: the running release's, whenever the person asks
    else if (id === WHATS_NEW_SHEET) this.openWhatsNew(false);
    else {
      // the camera's sheet plays the stream now, whatever asked for it: the door view ends, so two streams never play (spec 32)
      if (id === CAMERA_SHEET) this.doorView.dismiss();
      this.sheets.open(id, detail);
    }
  };

  // the Home card's Hide: the door view ends at once (spec 32)
  private readonly onDoorViewDismiss = (e: DoorViewDismissEvent): void => {
    e.stopPropagation();
    this.doorView.dismiss();
  };

  // The edit bar's Add: the library sheet is over the page, and the edit state is `library` while it is open
  private openLibrary(): void {
    if (this.edit.state !== 'editing' || !this.libraryPane) return;
    this.statusOpen = false;
    this.settingsOpen = false;
    this.libraryAnnouncement = '';
    this.sheets.open(LIBRARY_SHEET);
    this.edit.send('openLibrary');
  }

  // A tap in the library: the page takes the item at the end of its layout and says so (the sheet stays open)
  private readonly onLibraryAdd = (e: LibraryAddEvent): void => {
    e.stopPropagation();
    void this.libraryPane?.addItem(e.detail.key);
  };

  // What the library lists: the page's own answer, asked while the sheet is open (a closed one reads nothing)
  private get libraryGroups(): readonly LibraryGroup[] {
    return this.sheets.isOpen(LIBRARY_SHEET) ? (this.libraryPane?.libraryGroups() ?? []) : [];
  }

  // the library's Close button, its backdrop and its swipe
  private readonly onLibraryClose = (): void => this.sheets.close(LIBRARY_SHEET);

  /** The signed-in user is an admin, read from the hass being drawn: the store takes a new hass only after the draw (`updated`), so a draw reading the store would be one hass behind. */
  private get isAdminNow(): boolean {
    return this.hass?.user?.is_admin === true;
  }

  // The settings popup's House settings (spec 42): an admin's only, whatever asks for it. The popups close; the code is a lazy chunk, fetched the first time, and the sheet is drawn once it is there
  // (a chunk that cannot be fetched closes the sheet and says so, as Ask's does). The config card's link names the place of a problem, which the sheet opens on.
  private openHouseSettings(detail?: unknown): void {
    if (!this.isAdminNow) return;
    const at = (detail as Partial<HouseSettingsAt> | undefined)?.at;
    this.houseSettingsAt = typeof at === 'string' ? at : null;
    this.settingsOpen = false;
    this.statusOpen = false;
    this.sheets.open(HOUSE_SETTINGS_SHEET);
    if (this.houseSettingsLoaded) return;
    import('./house-settings.ts').then(
      () => (this.houseSettingsLoaded = true),
      () => {
        this.sheets.close(HOUSE_SETTINGS_SHEET);
        this.toastAct({type: 'show', message: this.store.t('houseSettings.loadFailed'), sticky: true});
      },
    );
  }

  // its Close, backdrop and swipe, once it has asked about a change: the host closes it
  private readonly onHouseSettingsClose = (): void => this.sheets.close(HOUSE_SETTINGS_SHEET);

  // The welcome (spec 42, Install 14): the first admin of a fresh install is told what the panel found and what it has no source for, once for the house, at the first quiet moment (`firstRun` asks when, `welcomeDue` whether it is the house's).
  // what the welcome says, as the house was when it opened: the lists do not move while the sheet is up
  private welcomeLines: Discovery = {found: [], missing: []};
  // the saved config's source has been worked out at least once, so a house with a YAML block is never taken for one with none
  private configApplied = false;

  // whether the welcome is the house's to see, read from the shell's state (the rule is `welcomeDue`'s)
  private get welcomeIsDue(): boolean {
    return (
      !!this.store.hass &&
      welcomeDue({
        admin: this.isAdminNow,
        source: this.store.configSource,
        sourceKnown: this.configApplied && this.savedConfig.known,
        welcomed: this.dockData.parsed.welcomed,
        dataKnown: this.dockData.settled && !this.dockData.failed,
      })
    );
  }

  private openWelcome(): void {
    this.welcomeLines = discovery(this.env);
    this.sheets.open(WELCOME_SHEET);
  }

  // The welcome closed: the house is welcomed, at this version of the panel (the key merges into what Home Assistant holds). A write that fails is only said to the console: the sheet shows again at the next visit.
  private onWelcomeClosed(): void {
    this.dockData
      .set({welcomed: PANEL_VERSION})
      .catch((error: unknown) => console.warn('home-panel: the welcome was not saved', error));
  }

  // its Done, Close, backdrop and swipe
  private readonly onWelcomeClose = (): void => this.sheets.close(WELCOME_SHEET);

  // House settings saved the options: this screen takes them at once, without reading the key again, and every pane follows (the store resolves from them)
  private readonly onHouseConfigSaved = (e: HouseConfigSavedEvent): void => {
    e.stopPropagation();
    this.savedConfig.take(e.detail.value);
  };

  // An element asks to change one option of the saved config outside House settings (the Thread sheet's Name button, spec 56): an admin's only, written one at a time by the shell's writer, which reads the key
  // first so a change made elsewhere is not written over (ADR 0079). The outcome is a toast; what was written is taken at once, as House settings' own saves are.
  private configWrites: Promise<void> = Promise.resolve();
  private readonly onConfigEdit = (e: ConfigEditEvent): void => {
    e.stopPropagation();
    if (!this.isAdminNow) return;
    const {path, value} = e.detail;
    this.configWrites = this.configWrites.then(() => this.writeConfig(path, value));
  };

  private async writeConfig(path: string, value: unknown): Promise<void> {
    const result = await editSavedConfig({
      api: this.api,
      yaml: this.panel?.config,
      known: this.savedConfig.value,
      path,
      value,
    });
    const say = (message: string, sticky = false): void => this.toastAct({type: 'show', message, sticky});
    if (result.done === 'unchanged') return;
    if (result.done === 'saved') {
      this.savedConfig.take(result.value);
      say(this.store.t('houseSettings.saved'));
    } else if (result.done === 'conflict') {
      this.savedConfig.take(result.value);
      say(this.store.t('houseSettings.conflict'), true);
    } else say(this.store.t('houseSettings.notSaved', {reason: result.reason}), true);
  }

  // A pane whose detail sheet is open while another tab is shown (Home's Air tile opens Air's, on a phone, or from a room view on a tablet),
  // or one of the sheets it draws over the screen (a tile's history, opened from that detail, or a room's sheet opened from a room view),
  // stays in the page, behind the sheet, so the sheet is drawn and the tab is not changed; the pane draws only its sheets then.
  private sheetBehind(f: FeatureDescriptor): boolean {
    if (this.section === f.key) return false;
    const detail =
      f.detailSheet !== undefined && (this.compact || this.ownView !== null) && this.sheets.isOpen(f.detailSheet);
    return detail || (f.overSheets ?? []).some(id => this.sheets.isOpen(id));
  }

  // an element's sheet asks to close (its Close button, its backdrop, its swipe)
  private readonly onSheetDismiss = (e: SheetDismissEvent): void => {
    e.stopPropagation();
    if (e.detail.id === STATUS_SHEET) this.closeStatus();
    else this.sheets.close(e.detail.id);
  };

  // The live pill counts what runs and what needs attention: the header's weather chip slims while an activity shows, drawn anew at each
  // change (`liveKey`), and the Home pane's heading says the count.
  // a tab's alert read more than the states (the Review's "new" dot): the descriptors are asked again, as on a change of state
  private readonly onAlertChange = (e: Event): void => {
    e.stopPropagation();
    this.onAvailability();
  };

  private readonly onLiveActivities = (e: LiveActivitiesEvent): void => {
    e.stopPropagation();
    this.liveRunning = e.detail.count > 0;
    this.attention = e.detail.attention;
    this.liveKey++;
  };

  // A tap outside the Status checks closes them (a tap on the pill stops at the pill), and one outside the settings popup and its gear
  // closes that, as the legacy panel's listener on the root did (deleted in #269).
  private readonly onTapOutside = (e: MouseEvent): void => {
    const path = e.composedPath();
    // the tap that asked for them leaves them open: the smart stack's Status tile (ADR 0076), whose request came before its tap reached here (the pill stops its own)
    const opener = (n: EventTarget) => n instanceof HTMLElement && n.dataset.go === STATUS_SHEET;
    if (!path.some(n => (n instanceof Element && n.localName === 'hp-status-popup') || opener(n))) this.closeStatus();
    if (this.settingsOpen && !path.some(n => n instanceof Element && (n.id === 'setpop' || n.id === 'gear')))
      this.closeSettings();
  };

  // the Weather pane's controller owns the forecast: the shell hands the daily one on to the elements that read tomorrow (ADR 0030)
  private readonly onForecast = (e: ForecastEvent): void => {
    e.stopPropagation();
    // the entries are the API client's, which the weather provider's type only widens (`datetime` may be a number there)
    const forecast = e.detail.forecast as readonly ForecastEntry[];
    if (e.detail.type === 'daily') this.forecast.setValue(forecast);
    else this.hourly.setValue(forecast);
  };

  // Each panel draws its own toast from the events of its own root, so two panels on one page never show each other's.
  private readonly onToast = (e: ToastEvent): void => {
    e.stopPropagation();
    this.toastAct({type: 'show', message: e.detail.message, sticky: e.detail.sticky, action: e.detail.action});
  };

  // a tap on the toast's action (Undo): what it offered runs, and the toast is done
  private readonly onToastAction = (e: Event): void => {
    e.stopPropagation();
    const action = this.toastNow?.action;
    this.toastAct({type: 'dismiss'});
    action?.run();
  };

  private readonly onToastDismiss = (e: Event): void => {
    e.stopPropagation();
    this.toastAct({type: 'dismiss'});
  };

  // the schedule decides; the shell keeps the one timer it asks for, a new toast's in place of the old one's
  private toastAct(action: ToastAction): void {
    this.toastNow = nextToast(this.toastNow, action, Date.now());
    clearTimeout(this.toastTimer);
    const at = expiry(this.toastNow);
    this.toastTimer = at === null ? undefined : setTimeout(() => this.toastAct({type: 'expire'}), at - Date.now());
  }

  // Lit renders in a microtask. A tab's pane and a fresh frame are drawn at once, through the hook Lit documents for taking
  // over the timing of an update, so the pane told it is active is the one in the page.
  private flush(): void {
    if (!this.hasUpdated) return;
    this.requestUpdate();
    this.performUpdate();
  }

  private tellTab(): void {
    const prev = this.toldTab;
    this.toldTab = this.viewId;
    this.syncActive();
    // on a phone each section starts at the top, as an app's tabs do (the legacy panel's tabChanged)
    if (this.compact && prev !== undefined && prev !== this.viewId)
      this.renderRoot.querySelector('#app')?.scrollIntoView({block: 'start'});
  }

  // A pane whose element has an `active` property is told whether it is the one on screen; it pauses its store
  // controller while it is not.
  private syncActive(): void {
    this.activeEpoch = this.epoch;
    for (const f of FEATURES) {
      const first = this.renderRoot.querySelector(`#pane-${f.key}`)?.firstElementChild as {active?: boolean} | null;
      if (first && 'active' in first) first.active = f.key === this.section;
    }
  }

  protected override willUpdate(): void {
    // a dock menu gives way to the idle screen and to a sheet (spec 50)
    if (this.dockMenuFor !== null && (this.idleState !== 'active' || this.sheets.shown !== null))
      this.dockMenu?.close();
    // the one guard (ADR 0052): the client refuses every command while the screen only looks
    this.api.lookOnly = this.looksOnly;
    // the sensitive kinds kept from a person who is not an admin when the house says so (spec 41, D16): a new generation, and the frame drawn anew from it
    if (this.store.setSensitiveHidden(hidesSensitive(this.store.hass?.user, this.dockData.parsed))) {
      this.statistics.clear();
      this.stale = true;
      void this.updateComplete.then(() => this.drawIfNew());
    }
    this.provideAskAvailability();
    this.phoneNow = this.phone.matches;
    // the shape or the design moved to one with no More (a tablet without the dock, or a house with no room): the view that was under the page shows again
    if (!this.phoneNow && !this.tabletMore) this.moreList = false;
    // told here and not in `updated`: the timer's change lands in this very update
    if (this.phoneNow !== this.idleCompact) {
      this.idleCompact = this.phoneNow;
      this.idle.compactChanged(this.phoneNow);
    }
    if (this.answered && this.stale) {
      this.stale = false;
      const {env} = this;
      this.shown = Object.fromEntries(FEATURES.map(f => [f.key, f.available?.(env) ?? true]));
      this.alerts = alertsOf(env);
      this.rooms = roomList(FEATURES, env, this.store.names, this.localeTag, this.roomOrderNow);
    }
    // the dock: the saved order over this shape's registry order, with the house's pages, without what the house does not show and what the admin hid
    const dock = this.dockData.parsed.dock;
    this.pages = this.dockData.parsed.pages ?? [];
    this.rows = dockRows(this.phoneNow ? PHONE_ORDER : FEATURES, this.pages, dock, this.shown);
    this.bar = barSize(this.rows, dock);
    this.hiddenInDock = hiddenRows(FEATURES, this.pages, dock, this.shown);
    this.reach = reachable(this.shown, dock);
    const before = this.viewId;
    // a custom page shows while the dock has its row (a page that was deleted or hidden shows Home, as a section the house hides does)
    const page = pageIdOf(
      this.selected,
      this.rows.flatMap(row => (row.kind === 'page' ? [row.page] : [])),
    );
    const view = page === null ? visibleView(this.selected, this.reach, this.rooms) : null;
    this.visible = view?.kind === 'feature' ? view.key : 'home';
    const was = this.ownView;
    // the More page shows over the view: no room and no custom page is on screen (`selected` keeps which was)
    this.room = !this.moreList && view?.kind === 'room' ? view.areaId : null;
    this.customPage = this.moreList ? null : page;
    // the page that was being arranged was deleted on this screen: edit mode goes on, on Home. Hidden from the dock, or deleted on another screen, it ends edit mode as another tab does
    if (
      this.edit.editing &&
      before === this.editedView &&
      this.viewId === 'home' &&
      this.deletedHere !== null &&
      before === pageKey(this.deletedHere)
    )
      this.editedView = 'home';
    // what was changed on a page that is gone cannot be taken back: its entries leave the stack, so Undo does not stay enabled for nothing
    const gone = (entry: UndoEntry) =>
      !('dock' in entry) && isPageKey(entry.page) && pageIdOf(entry.page, this.pages) === null;
    if (this.edit.peekUndo() !== undefined) {
      this.edit.forget(gone);
      void this.keepBarFocus();
    }
    // another section, a room or a page ends edit mode: only the page that was entered is arranged (nothing is discarded)
    // (More shows while the dock is arranged: its cells carry the remove badges, and a tile that opens a section ends it)
    if (this.edit.editing && this.viewId !== this.editedView && !(this.moreList && this.dockEditing))
      this.edit.send('leave');
    // a room that went away, or a page that was deleted, with a sheet open over it takes the sheet with it, as leaving it by a tab does
    this.closeSheetsOver(was, this.ownView === was);
    // More shows with the words under its sections as they are now, and again after a fresh draw (a new language)
    const more = this.moreList;
    if (more && (!this.moreWasShown || this.moreSummariesEpoch !== this.epoch)) {
      this.moreSummariesEpoch = this.epoch;
      const {env} = this;
      this.moreSummaries = Object.fromEntries(this.moreFeatures.map(f => [f.key, f.summary?.(env) ?? null]));
    }
    this.moreWasShown = more;
  }

  // `.app#app` sits outside `keyed`: it is the one frame element a fresh draw keeps; the wrap inside is new at each draw. `mc`
  // turns the Mercury drop on (glass.css), whose filter is `lens`, drawn once and kept through every draw (#198).
  // It is the scope of a modal sheet (`data-modal-scope`, ui/controllers/focus-containment.ts): what is behind an open sheet is inert up to here and never above, in Home Assistant's page; the live region, the toast,
  // the idle overlay and the page's menu and dialogs say `data-modal-keep` and stay live.
  protected override render() {
    const a = (this.drawn = this.appearance.value);
    const lang = this.localeTag;
    return html`<div
      class="app ${classMap({
        narrow: this.narrow,
        cp: this.compact,
        wide: a.wide,
        tabsv: true,
        // the panel fades out behind the clock and the black screen; dimmed, it stays drawn under the veil
        idle: this.idleState === 'idle' && this.asleep !== 'dim',
        editing: this.editing,
        dragging: this.edit.state === 'dragging',
        dk: this.docked,
        dks: a.dock === 'side',
        dkn: a.dock === 'side-labels',
        gl: a.glass.on,
        gc: a.glass.cards,
        txl: a.largeText,
        live: a.live,
        // the house is in Night mode: the idle overlay's StandBy rules read it while the clock shows (spec 46, ADR 0060)
        standby: a.standby,
        mc: a.glass.on && LENS_OK && a.blur === 'live',
      })}"
      id="app"
      ?data-config-held=${this.savedConfig.held}
      data-modal-scope
      lang=${lang}
      data-theme=${a.theme}
      data-design=${a.design}
      data-wp=${ifDefined(a.glass.wallpaper ?? undefined)}
      data-blur=${a.blur}
      data-house=${ifDefined(this.wallpaper.picture === null ? undefined : '')}
      @sheet-request=${this.onSheetRequest}
      @sheet-dismiss=${this.onSheetDismiss}
      @door-view-dismiss=${this.onDoorViewDismiss}
      @tab-select=${this.onTabSelect}
      @toast=${this.onToast}
      @config-edit=${this.onConfigEdit}
      @weather-forecast=${this.onForecast}
      @live-activities=${this.onLiveActivities}
      @alert-change=${this.onAlertChange}
      @settings-toggle=${this.toggleSettings}
      @ask-toggle=${this.onAskToggle}
      @ask-about=${this.onAskAbout}
      @sleep-now=${this.onSleepNow}
      @settings-close=${this.closeSettingsToGear}
      @edit-page=${this.onEditPage}
      @show-tour=${this.onShowTour}
      @edit-start=${this.onEditStart}
      @page-menu-pick=${this.onPageMenuPick}
      @edit-drag=${this.onEditDrag}
      @edit-announce=${this.onEditAnnounce}
      @edit-saved=${this.onEditSaved}
      @edit-busy=${this.onEditBusy}
      @click=${this.onTapOutside}
    >
      ${keyed(this.epoch, this.savedConfig.held ? nothing : this.renderWrap())} ${lens}
      <div class="sr" role="status" aria-live="polite" aria-atomic="true" data-modal-keep>${this.announcement}</div>
      <hp-toast
        data-modal-keep
        .open=${this.toastNow !== null}
        .message=${this.toastNow?.message ?? ''}
        .sticky=${this.toastNow?.sticky === true}
        .dismissLabel=${this.store.t('common.dismiss')}
        .actionLabel=${this.toastNow?.action?.label ?? ''}
        @toast-dismiss=${this.onToastDismiss}
        @toast-action=${this.onToastAction}
      ></hp-toast>
      <hp-welcome-sheet
        .lines=${this.welcomeLines}
        .open=${this.sheets.isOpen(WELCOME_SHEET)}
        @sheet-close=${this.onWelcomeClose}
      ></hp-welcome-sheet>
      <hp-tour
        .steps=${this.tourSteps}
        .open=${this.tourOpen}
        .resolve=${this.resolveTourTarget}
        @tour-close=${this.onTourClose}
      ></hp-tour>
      <hp-library-sheet
        .groups=${this.libraryGroups}
        .open=${this.sheets.isOpen(LIBRARY_SHEET)}
        .announcement=${this.libraryAnnouncement}
        @library-add=${this.onLibraryAdd}
        @sheet-close=${this.onLibraryClose}
      ></hp-library-sheet>
      ${this.pageDialogs()}
      <hp-page-menu data-modal-keep .side=${this.sideDock}></hp-page-menu>
      <hp-dock-menu
        data-modal-keep
        .vertical=${this.railVertical}
        @dock-menu-toggle=${this.onDockMenuToggle}
      ></hp-dock-menu>
      ${
        this.askLoaded
          ? html`<hp-ask-sheet
              .open=${this.sheets.isOpen(ASK_SHEET)}
              .scope=${this.askScope}
              @sheet-close=${this.onAskClose}
            ></hp-ask-sheet>`
          : nothing
      }
      ${
        this.briefLoaded
          ? html`<hp-brief-sheet
              .open=${this.sheets.isOpen(BRIEF_SHEET)}
              @sheet-close=${this.onBriefClose}
            ></hp-brief-sheet>`
          : nothing
      }
      ${
        this.whatsNewLoaded
          ? html`<hp-whats-new
              .open=${this.sheets.isOpen(WHATS_NEW_SHEET)}
              .releases=${this.whatsNewReleases}
              @sheet-close=${this.onWhatsNewClose}
            ></hp-whats-new>`
          : nothing
      }
      ${
        this.houseSettingsLoaded && this.isAdminNow
          ? html`<hp-house-settings
              .open=${this.sheets.isOpen(HOUSE_SETTINGS_SHEET)}
              .yaml=${this.panel?.config}
              .saved=${this.savedConfig.value}
              .at=${this.houseSettingsAt}
              @sheet-close=${this.onHouseSettingsClose}
              @house-config-saved=${this.onHouseConfigSaved}
            ></hp-house-settings>`
          : nothing
      }
      ${this.renderIdle()}
      <span
        id="txprobe"
        aria-hidden="true"
        style="position:absolute;left:-9999px;visibility:hidden;font-size:17px;font:-apple-system-body"
      ></span>
    </div>`;
  }

  // The asleep screen's overlay, a child of `.app` so the frame fades behind it (`.app.idle > :not(.idle)`). It is visible while
  // idle and while waking, when it fades out and swallows the tap that woke the panel. While asleep as `clock` it shows <hp-idle-screen> (#276);
  // as `dim` it is a veil over the panel, which stays drawn and live; as `black` it is black with nothing on it. Under the last two the idle
  // screen is not drawn, so the clock, the smart stack and the drift against burn-in do not run (spec 41, D12).
  private renderIdle(): TemplateResult {
    const asleep = this.idleState === 'active' ? 'clock' : this.asleep;
    // StandBy's token scope is the kit's `.idle-dark`, on this overlay while the house is in Night mode and the clock shows (spec 46; one list with spec 47's scene)
    const standby = this.appearance.value.standby && asleep === 'clock';
    return html`<div
      class="idle ${classMap({
        wake: this.idleState === 'waking',
        dim: asleep === 'dim',
        black: asleep === 'black',
        'idle-dark': standby,
      })}"
      id="idle"
      data-modal-keep
      data-asleep=${asleep}
      ?hidden=${this.idleState === 'active'}
      aria-hidden="true"
    >
      ${
        asleep === 'clock'
          ? html`<hp-idle-screen
              .state=${this.idleState}
              .nowPlaying=${this.settings.get().nowPlaying === 'on'}
            ></hp-idle-screen>`
          : nothing
      }
    </div>`;
  }

  // The header (<hp-header>, #269) and the tabs: the rail and one pane per feature, each its element. The live pill and the Status popup
  // are the live feature's elements (#256), the popup one the shell keeps open (`statusOpen`); so is the settings popup (`settingsOpen`).
  // A pane behind a sheet has no tabpanel role: its tab is not the selected one, and the sheet it holds is the dialog on screen.
  private renderWrap(): TemplateResult {
    return html`<div class="wrap">
      ${this.dashboard || this.room !== null ? nothing : this.renderHeader()}
      <div class="tabview" id="tabview">
        ${this.renderRail()}
        <div
          class="panes"
          data-swipe=${ifDefined(this.swiping ?? undefined)}
          ?data-pending=${isPageKey(this.selected) && !this.dockData.settled && !this.dockWaited}
          @pointerdown=${this.onPanesDown}
          @pointermove=${this.hold.onPointerMove}
          @pointerup=${this.onPanesUp}
          @pointercancel=${this.onPanesCancel}
          @contextmenu=${this.hold.onContextMenu}
          @keydown=${this.hold.onKeyDown}
          @click=${this.hold.onClickCapture}
          @focusin=${this.onItemFocus}
          @focusout=${this.onItemBlur}
        >
          ${this.backToMore ? this.renderBack() : nothing}${repeat(
            FEATURES,
            f => f.key,
            f =>
              html`<section
                class="pane pane-${f.key} ${f.dashboard ? 'pane-dash' : ''} ${this.sheetBehind(f) ? 'behind' : ''}"
                id="pane-${f.key}"
                tabindex="-1"
                role=${ifDefined(this.sheetBehind(f) ? undefined : 'tabpanel')}
                aria-labelledby=${ifDefined(this.sheetBehind(f) ? undefined : `tab-${f.key}`)}
                ?hidden=${this.section !== f.key && !this.sheetBehind(f)}
                ${ref(el => this.scopeStatistics(f.key, el))}
              >
                ${f.dashboard ? this.renderDashboard(f) : f.pane({...this.env, editing: this.editing && this.section === f.key})}
              </section>`,
          )}${this.renderRoom()}${this.renderPage()}${this.renderMore()}
        </div>
      </div>
      ${this.renderEditBar()}
    </div>`;
  }

  // The shell's header row. On a dashboard pane or a room view (spec 44) it is not drawn as a row: the bar of the pane on screen carries it (`folded`: the weather chip and the live pill with the bar's chips, the clock and Settings at its end,
  // and the popups at its foot, all but the chips that bar says itself, `covers`), so there is one header's worth and one `h1` in the page.
  private renderHeader(folded?: {covers: readonly ShellChip[]}): TemplateResult {
    const covers = folded?.covers ?? [];
    const part = (fold?: 'chips' | 'end' | 'popups') =>
      html`<hp-header
        slot=${ifDefined(fold)}
        .folded=${fold}
        .covers=${covers}
        .statusOpen=${this.statusOpen}
        .settingsOpen=${this.settingsOpen}
        .live=${this.liveRunning}
        .ask=${this.hasAsk}
        .askOpen=${this.sheets.isOpen(ASK_SHEET)}
        .liveKey=${this.liveKey}
        .historyAt=${this.statistics.lastLoadedAt}
        .historyAnsweredAt=${this.historyAnsweredAt}
        .tab=${this.customPage !== null ? 'page' : this.tab}
        .attention=${this.attention}
        .arrange=${this.arrangeable && !this.editing}
        .admin=${this.isAdminNow}
        .screen=${this.screenInfo()}
        .lookOnly=${this.dockData.parsed.look_only ?? []}
        .hideSensitive=${this.dockData.parsed.hide_sensitive === true}
        .diagnostics=${this.diagnosticsPort}
        @look-only-change=${this.onLookOnlyChange}
        @hide-sensitive-change=${this.onHideSensitiveChange}
      ></hp-header>`;
    return folded ? html`${part('chips')}${part('end')}${part('popups')}` : part();
  }

  // Copy diagnostics (spec 42, Install 17): what the panel shows of itself, read when the button is pressed; the clipboard and the share function are the browser's, passed as they are so a test fakes both
  private readonly diagnosticsPort: DiagnosticsPort = {
    text: version => {
      const {store, settings, shown} = this;
      const {design, theme, blur} = settings.get();
      return diagnostics({
        version,
        haVersion: store.hass?.config.version,
        moduleUrl: import.meta.url,
        userAgent: navigator.userAgent,
        viewport: {width: window.innerWidth, height: window.innerHeight},
        pixelRatio: window.devicePixelRatio,
        design,
        theme,
        surface: blur,
        language: store.language,
        admin: store.isAdmin,
        subjects: FEATURES.map(f => ({key: f.key, shown: shown[f.key] !== false})),
        configSource: store.configSource,
        problems: store.configProblems,
      });
    },
    // asked at the press: a page that gains or loses the clipboard (a permission, an address that became https) is read as it is then
    get out() {
      return {
        clipboard: navigator.clipboard?.writeText ? (text: string) => navigator.clipboard.writeText(text) : undefined,
        share: typeof navigator.share === 'function' ? (text: string) => navigator.share({text}) : undefined,
        handheld: handheld({userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints}),
      };
    },
  };

  // what This screen offers and reports: the pages it may open on (the dock's rows, then the rooms) and Kiosk's real state
  private screenInfo(): ScreenInfo {
    const {t} = this.store;
    return {
      openOn: [
        ...this.rows.map(row => ({key: row.key, name: rowName(row, t), room: false})),
        ...this.rooms.map(room => ({key: roomTab(room.areaId), name: room.name, room: true})),
      ],
      kiosk: this.kiosk.state,
    };
  }

  // A subject drawn as a dashboard: its pane is the bar over the page grid, the header folded into the bar of the one that is on screen.
  private renderDashboard(f: FeatureDescriptor): TemplateResult {
    return html`<hp-dashboard-pane
      .feature=${f}
      .env=${this.env}
      .editing=${this.editing && this.section === f.key}
      .shown=${this.section === f.key}
      .end=${this.section === f.key ? this.renderHeader({covers: f.dashboard?.header(this.env).covers ?? []}) : nothing}
    ></hp-dashboard-pane>`;
  }

  // The edit bar floats above the dock while the page is edited: Add, Undo, Reset this page and Done. A toolbar with a name, as the controls of a page being arranged are. Reset asks first, in the kit's dialog.
  private renderEditBar(): TemplateResult {
    const {t} = this.store;
    // the person's own layout is being arranged: Reset this page is Use the house's (spec 41, D10)
    const mine = this.editOwner === 'person';
    return html`<div class="editbar" role="toolbar" aria-label=${t('arrange.bar')} ?hidden=${!this.editing}>
        ${
          this.libraryPane
            ? html`<button type="button" class="editbtn editadd" @click=${this.onEditAdd}>${t('arrange.add')}</button>`
            : nothing
        }
        ${this.renderEditAux()}
        <button
          type="button"
          class="editbtn editundo"
          ?disabled=${!this.edit.canUndo || this.undoing || this.saving || this.dockSaving}
          @click=${this.onEditUndo}
        >
          ${t('arrange.undo')}
        </button>
        <button type="button" class="editbtn editreset" @click=${this.onResetAsk}>
          ${t(mine ? 'arrange.owner.useHouse' : 'arrange.reset')}
        </button>
        <button type="button" class="editdone" @click=${this.onEditDone}>${t('arrange.done')}</button>
        ${this.renderEditOwner()}
      </div>
      <hp-dialog
        .open=${this.resetOpen}
        .heading=${t(mine ? 'arrange.owner.useHouseTitle' : 'arrange.reset.title', {page: this.editedPage()})}
        .line=${t(mine ? 'arrange.owner.useHouseLine' : 'arrange.reset.line')}
        .confirmLabel=${t(mine ? 'arrange.owner.useHouse' : 'arrange.reset.confirm')}
        .cancelLabel=${t('arrange.reset.cancel')}
        @dialog-confirm=${this.onResetConfirm}
        @dialog-cancel=${this.onResetCancel}
      ></hp-dialog>`;
  }

  // Whose layout the edit writes (spec 41, D10): For everyone or Just me, the kit's segmented control, for an admin; someone who is not an admin arranges for themselves alone, which the bar says
  private renderEditOwner(): TemplateResult {
    const {t} = this.store;
    if (!this.store.isAdmin) return html`<span class="editowner" role="note">${t('arrange.owner.person')}</span>`;
    return html`<div class="editowner">
      <hp-seg
        local
        .options=${[
          {value: 'house', label: t('arrange.owner.house')},
          {value: 'person', label: t('arrange.owner.person')},
        ]}
        .value=${this.editOwner}
        .label=${t('arrange.owner.label')}
        @change=${this.onEditOwner}
      ></hp-seg>
    </div>`;
  }

  // the other owner chosen: the page shows that owner's layout, and each edit from now on is saved there; the dock wobbles only for everyone's
  private readonly onEditOwner = (e: CustomEvent<SegChangeDetail>): void => {
    const owner = e.detail.value === 'person' ? 'person' : 'house';
    if (owner !== this.editOwner) this.setEditOwner(owner);
  };

  // What floats above the edit bar's buttons, out of the bar's flow: the keys' hint while a dock button or an item has focus, and the "Hidden sections" row while the dock hides some. Its height is measured (`watchAux`) so the page and a toast clear it.
  private renderEditAux(): TemplateResult | typeof nothing {
    if (
      !this.editing ||
      ((!this.dockEditing || this.hiddenInDock.length === 0) && !this.dockFocused && !this.itemFocused)
    )
      return nothing;
    const {t} = this.store;
    return html`<div class="editaux">
      ${this.dockFocused ? html`<span class="edithint" aria-hidden="true">${t(this.dockHint)}</span>` : nothing}
      ${this.itemFocused ? html`<span class="edithint" aria-hidden="true">${t('arrange.itemHint')}</span>` : nothing}
      ${this.renderHiddenSections()}
    </div>`;
  }

  // The "Hidden sections" row: a button for each, whose tap shows the section again in the dock. It is the only way back to a hidden section.
  private renderHiddenSections(): TemplateResult | typeof nothing {
    if (!this.dockEditing || this.hiddenInDock.length === 0) return nothing;
    const {t} = this.store;
    return html`<div class="edithidden" role="group" aria-labelledby="edithidden-h">
      <span class="edithidden-h" id="edithidden-h">${t('arrange.dock.hidden')}</span>
      ${repeat(
        this.hiddenInDock,
        row => row.key,
        row => {
          const name = rowName(row, t);
          return html`<button
            type="button"
            class="edithidden-show"
            data-show=${row.key}
            translate=${row.kind === 'page' ? 'no' : 'yes'}
            aria-label=${t('arrange.dock.show', {name})}
            @click=${() => this.onShowSection(row.key)}
          >
            ${ico(rowIcon(row), 18)}<span>${name}</span>
          </button>`;
        },
      )}
    </div>`;
  }

  // A custom page of the house: one pane for every page, drawn only while one shows and keyed on it, so a hidden page listens to nothing and two pages never share an edit state. It is named by the page.
  private renderPage(): TemplateResult {
    const page = this.pages.find(p => p.id === this.customPage);
    return html`<section
      class="pane pane-page pane-dash"
      id="pane-page"
      tabindex="-1"
      role="tabpanel"
      aria-labelledby=${ifDefined(page ? `tab-${pageKey(page.id)}` : undefined)}
      ?hidden=${!page}
      ${ref(el => this.scopeStatistics('home', el))}
    >
      ${
        page
          ? keyed(
              page.id,
              html`<hp-custom-page
                .pageId=${page.id}
                .name=${page.name}
                .icon=${page.icon}
                .color=${roomColor(FEATURES)}
                .env=${this.env}
                .seed=${this.seed}
                .active=${true}
                .editing=${this.editing}
                @system-data=${this.onSystemData}
              ></hp-custom-page>`,
            )
          : nothing
      }
    </section>`;
  }

  // The phone's More page (ADR 0069): one pane, drawn only while it shows, so a hidden page holds no tiles. It is the tabpanel of the bar's More button.
  private renderMore(): TemplateResult {
    return html`<section
      class="pane pane-more"
      id="pane-more"
      tabindex="-1"
      role="tabpanel"
      aria-labelledby="moretab"
      ?hidden=${!this.moreList}
    >
      ${
        this.moreList
          ? html`<hp-more-page
              .rows=${this.moreListRows}
              .editing=${this.dockEditing}
              @hide-section=${this.onMoreHide}
              @page-menu-request=${this.onMoreMenu}
              .shown=${this.shown}
              .rooms=${this.rooms}
              .roomColor=${roomColor(FEATURES)}
              .summaries=${this.moreSummaries}
              .current=${this.selected}
            ></hp-more-page>`
          : nothing
      }
    </section>`;
  }

  // Back above the bar of a section that More opened, as a room view's Back above its bar: a text button with a chevron, named for the page it returns to
  private renderBack(): TemplateResult {
    const {t} = this.store;
    return html`<button type="button" class="moreback" id="moreback" @click=${() => this.showMore()}>
      ${ico('chevl', 20)}<span>${t('nav.more')}</span>
    </button>`;
  }

  // What the shell has read of the house's system data, for a page it builds: undefined until it has read it.
  private get seed(): PanelSystemData | null | undefined {
    return this.dockData.settled ? this.dockData.value : undefined;
  }

  // A page says what it holds of the house's system data (what it read, or saved): the shell keeps it, so that the next page opens settled from what the house has.
  private readonly onSystemData = (e: SystemDataEvent): void => {
    // while the dock's own save is in flight a page built by it (a page shown again, or just added) may have read the house's value before the write landed: that older value is not adopted over the one being saved
    if (this.dockData.busy) return;
    this.dockData.adopt(e.detail.value);
  };

  // The room view (ADR 0039): one pane for every room, drawn only while a room shows, so a hidden room listens to nothing. It is named by the room.
  private renderRoom(): TemplateResult {
    const room = this.rooms.find(r => r.areaId === this.room);
    return html`<section
      class="pane pane-room pane-dash"
      id="pane-room"
      tabindex="-1"
      role="tabpanel"
      aria-label=${ifDefined(room?.name)}
      ?hidden=${!room}
      ${ref(el => this.scopeStatistics('home', el))}
    >
      ${
        room
          ? html`<hp-room-pane .areaId=${room.areaId} .name=${room.name} .features=${FEATURES} .env=${this.env}>
              ${this.renderHeader({covers: []})}<hp-room-page
                slot="grid"
                .areaId=${room.areaId}
                .env=${this.env}
                .seed=${this.seed}
                .active=${true}
                .editing=${this.editing}
                @system-data=${this.onSystemData}
              ></hp-room-page>
            </hp-room-pane>`
          : nothing
      }
    </section>`;
  }

  // The rail on a tablet, the bar on a phone: under Material what they were, and otherwise the dock (ADR 0043), the same nav and tablist drawn as a floating pill of icons.
  // Before the first answer about the house, every button is hidden: a tab that shows for a moment is a tab a frame can catch. The dock's buttons carry
  // their name in their text (CSS clips it, so a screen reader reads it and nothing is drawn) and as a tooltip. The dock's More, which a tablet's has once the
  // house has a room, shows the More page as the phone's bar does (ADR 0074). The tabs sit in their own tablist,
  // since a button is not a tab; `.rtabs` takes no box of its own under Material.
  private renderRail(): TemplateResult {
    const {t} = this.store;
    // the button that is selected: a section's, or a custom page's (a room view selects none)
    const tab = this.customPage !== null ? pageKey(this.customPage) : this.section;
    const dock = this.docked;
    const editing = this.dockEditing;
    // The buttons in the dock's order: the rows (Home, then the rest as a drag has it), then the sections the house does not show or the dock hides, which stay in the page, hidden.
    const [home, ...rest] = this.rows;
    const arranged = [...(home ? [home] : []), ...this.dockReorder.arrange(rest, row => row.key)];
    const rowKeys = new Set(this.rows.map(row => row.key));
    const buttons: readonly DockRow[] = [
      ...arranged,
      ...FEATURES.filter(f => !rowKeys.has(f.key)).map(feature => ({
        kind: 'feature' as const,
        key: feature.key,
        feature,
      })),
    ];
    const bar = new Set(arranged.slice(0, this.bar).map(row => row.key));
    const units = new Set(this.dragKeys());
    // the fifth button is the way to the other tabs, so it says More whichever tab shows; it is selected while one of them does
    // on a tablet the dock has no button for a room, so More, the way to the rooms, is the selected one while a room view shows (ADR 0074)
    const roomUnderMore = !this.compact && this.tabletMore && this.room !== null;
    const underMore = this.moreList || roomUnderMore || this.moreRows.some(row => row.key === tab);
    // the alert dot of a section under More: on the tablet every section has its own button, which carries it
    const moreAlert = this.moreRows.some(row => row.kind === 'feature' && this.alerts[row.feature.key] !== undefined);
    // in edit mode the dock ends with a + button, which adds a page, while the house has fewer than eight
    const adding = this.tabOn('add');
    // roving tabindex: the list is one tab stop, the selected tab's; the arrow keys move focus inside it (`onTabsKey`). In edit mode every button that can be moved is a stop, as an arrow key moves it
    const ids = [...buttons.map(row => row.key), 'add', 'more'];
    const stop = stopAt([
      ...buttons.map(row => ({disabled: !this.tabOn(row.key), checked: tab === row.key})),
      {disabled: !adding, checked: false},
      {disabled: !this.tabOn('more'), checked: underMore},
    ]);
    const stopKey = stop === null ? null : ids[stop];
    // the tablet's sidebar (ADR 0077): a button that shows or hides the names, then a small heading over the sections and one over the rooms
    const sidebar = this.sidebar;
    const names = sidebar && this.sidebarNames;
    return html`<nav class="rail" id="rail" ?data-sidebar=${sidebar}>
      ${sidebar ? this.renderSidebarTop(names) : nothing}
      ${sidebar ? this.renderSidebarHead('sections', t('nav.sections'), names) : nothing}
      <div
        class="rtabs"
        role="tablist"
        aria-label=${t('nav.sections')}
        aria-orientation=${this.railVertical ? 'vertical' : 'horizontal'}
        ?data-arranging=${editing}
        ?data-unsettled=${!this.dockData.settled && !this.dockWaited}
        @focusin=${this.onDockFocus}
        @focusout=${this.onDockBlur}
        @keydown=${this.onDockKey}
        @pointerdown=${this.onDockDown}
        @pointermove=${this.onDockMove}
        @pointerup=${this.onDockUp}
        @pointercancel=${this.onDockUp}
        @click=${this.onDockClick}
        @contextmenu=${this.onDockContext}
      >
        ${repeat(
          buttons,
          row => row.key,
          row => {
            const unit = editing && units.has(row.key);
            // a custom page is drawn by its own name, as text and untranslated, and by the icon it was given; its one pane is `pane-page`
            const page = row.kind === 'page' ? row.page : null;
            const name = rowName(row, t);
            const alert = row.kind === 'feature' ? this.alerts[row.feature.key] : undefined;
            // a button whose page has dock actions now says it has a menu (spec 50); in edit mode the dock is the arrangement's, and says its own hint
            const quick = !editing && row.kind === 'feature' && this.answered && this.dockHold.hasActions(row.key);
            // the phone's dock draws the name under the icon, short where the long one does not fit; the whole name is still the accessible name
            const drawn = dock && this.compact ? rowShortName(row, t) : name;
            const label = alert ? `${name}, ${alert}` : drawn !== name ? name : undefined;
            return html`<button
              type="button"
              class="rtab"
              role="tab"
              id="tab-${row.key}"
              data-tab=${row.key}
              ?data-ph=${bar.has(row.key)}
              ?data-unit=${unit}
              ?data-lifted=${this.dockReorder.lifted === row.key}
              ?hidden=${!this.answered || !rowKeys.has(row.key)}
              translate=${page ? 'no' : 'yes'}
              aria-selected=${tab === row.key}
              aria-controls=${page ? ifDefined(tab === row.key ? 'pane-page' : undefined) : `pane-${row.key}`}
              aria-haspopup=${ifDefined(quick ? 'menu' : undefined)}
              aria-expanded=${ifDefined(quick ? String(this.dockMenuFor === row.key) : undefined)}
              aria-describedby=${ifDefined(unit ? (page ? 'dockhintpage' : 'dockhint') : quick ? 'dockquick' : undefined)}
              tabindex=${unit || stopKey === row.key ? 0 : -1}
              title=${ifDefined(dock ? name : undefined)}
              ?data-alert=${alert !== undefined}
              aria-label=${ifDefined(label)}
              @click=${() => this.setTab(row.key)}
            >
              ${ico(rowIcon(row), 24)}<span>${drawn}</span>${unit ? html`<i class="dockrm" aria-hidden="true">${ico('minus', 14)}</i>` : nothing}${
                unit && page
                  ? html`<i class="dockmenu" aria-hidden="true" title=${t('arrange.itemMenu', {name})}
                      >${ico('dots', 14)}</i
                    >`
                  : nothing
              }
            </button>`;
          },
        )}${
          adding
            ? html`<button
                type="button"
                class="rtab radd"
                role="tab"
                id="addtab"
                data-ph
                aria-selected="false"
                tabindex="0"
                aria-haspopup="dialog"
                aria-label=${t('pages.add')}
                title=${t('pages.add')}
                @click=${this.onAddPage}
              >
                ${ico('plus', 24)}<span aria-hidden="true">${t('arrange.add')}</span>
              </button>`
            : nothing
        }<button
          type="button"
          class="rtab rmore"
          role="tab"
          id="moretab"
          aria-selected=${underMore}
          aria-controls=${ifDefined(this.moreList ? 'pane-more' : roomUnderMore ? 'pane-room' : undefined)}
          tabindex=${stopKey === 'more' ? 0 : -1}
          title=${ifDefined(dock ? t('nav.more') : undefined)}
          ?hidden=${!this.tabOn('more')}
          ?data-alert=${moreAlert}
          @click=${() => this.showMore()}
        >
          ${ico('more', 24)}<span>${t('nav.more')}</span>
        </button>
      </div>
      ${sidebar && this.rooms.length > 0 ? this.renderSidebarRooms(names) : nothing}
      <span id="dockquick" hidden>${t('dock.holdHint')}</span>
      <span id="dockhint" hidden>${t('arrange.dock.hint')}</span>
      <span id="dockhintpage" hidden>${t('pages.dock.hint')}</span>
    </nav>`;
  }

  // The sidebar's top row: the button that shows or hides the names, as the sidebar button of a Mac app's toolbar. It says what it does and whether the names show (`aria-pressed`).
  private renderSidebarTop(names: boolean): TemplateResult {
    const {t} = this.store;
    const label = t(names ? 'nav.hideNames' : 'nav.showNames');
    return html`<div class="sbtop">
      <button
        type="button"
        class="sbnames"
        id="sbnames"
        aria-pressed=${names}
        aria-label=${t('nav.names')}
        title=${label}
        @click=${this.onSidebarNames}
      >
        ${ico('sidebar', 20)}
      </button>
    </div>`;
  }

  // A small heading of the sidebar (Sections, Rooms), as Apple Home's Categories and Rooms. Without the names it is a hairline between the groups. It does not fold.
  private renderSidebarHead(which: 'sections' | 'rooms', title: string, names: boolean): TemplateResult {
    if (!names) return html`<div class="sbhead sbline" aria-hidden="true"></div>`;
    return html`<h2 class="sbhead" id="sbhead-${which}">${title}</h2>`;
  }

  // The sidebar's rooms (ADR 0077), under their heading: a row each, its icon and its name, in the order the room cards have. A tap opens the room view; the open one is the current page.
  private renderSidebarRooms(names: boolean): TemplateResult {
    const {t} = this.store;
    return html`${this.renderSidebarHead('rooms', t('nav.rooms'), names)}
      <div class="sbrooms" id="sbrooms" role="group" aria-label=${t('nav.rooms')}>
        ${repeat(
          this.rooms,
          room => room.areaId,
          room => {
            const open = this.room === room.areaId;
            return html`<button
              type="button"
              class="rtab sbroom"
              data-room=${room.areaId}
              aria-current=${ifDefined(open ? 'page' : undefined)}
              title=${room.name}
              @click=${() => this.setTab(roomTab(room.areaId))}
            >
              ${ico(roomIcon(room.name), 24)}<span>${room.name}</span>
            </button>`;
          },
        )}
      </div>`;
  }

  // Whether a tab is on screen: the house shows it (and has answered) and the dock does not hide it, and on the phone the bar holds it; More is the phone's, and the docked tablet's once the house has a room.
  // The roving tabindex and the arrow keys pass over a tab that is not, as CSS does (`.cp .rtab`).
  private tabOn(key: string): boolean {
    if (key === 'more') return this.compact || (this.tabletMore && this.answered);
    // the + button is there in edit mode, while the house has room for one more page
    if (key === 'add') return this.answered && this.dockEditing && canAddPage(this.pages);
    const at = this.rows.findIndex(row => row.key === key);
    return this.answered && at >= 0 && (!this.compact || at < this.bar);
  }

  // The WAI-ARIA tabs keys (tabs-keys.ts decides where): an arrow, Home or End moves focus, and Enter or Space, the button's own click, selects.
  private readonly onTabsKey = (e: KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // Alt+Left (back), Cmd+Up and the like are the browser's and the system's
    const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('.rtab')];
    // a section's tab is on screen when the registry says so, + when edit mode has it and More's when the phone or the docked tablet is
    const on = (b: HTMLElement) => this.tabOn(b.dataset.tab ?? (b.id === 'addtab' ? 'add' : 'more'));
    const from = buttons.findIndex(b => b === this.shadowRoot?.activeElement);
    if (from < 0) return;
    const to = focusTo(
      buttons.map(b => ({disabled: !on(b)})),
      from,
      e.key,
      // the bottom dock lies on one line and leaves Up and Down to the page; the side dock is a column that takes all four arrows
      this.sideDock ? 'all-arrows' : this.docked ? 'sideways' : this.compact ? 'all-arrows' : 'vertical',
    );
    if (to === null) return;
    e.preventDefault();
    buttons[to]?.focus();
  };

  // the frame is in the page now: the fonts go into the document, the popups register, and the house is asked about
  protected override firstUpdated(): void {
    this.connectFrame();
  }

  private connectFrame(): void {
    if (!this.isConnected) return;
    ensureFonts(); // Manrope and JetBrains Mono from the panel's own fonts/ folder, declared in the document once
    registerGlassProperties(); // the glass recipe's four knobs, registered in the document (@property is ignored in a shadow root), once
    // Escape tries the popups in the order they registered: the Status checks close first, then the settings
    this.statusOff?.();
    this.statusOff = this.sheets.registerPopup({isOpen: () => this.statusOpen, close: () => this.closeStatus()});
    this.sleepAfterOff?.();
    let seen = this.settings.get();
    this.sleepAfterOff = this.settings.subscribe(() => {
      const next = this.settings.get();
      const before = seen;
      seen = next;
      if (next.sleepAfter !== before.sleepAfter) this.idle.delayChanged();
      // a new night window: its one timer runs to the new next end
      if (next.nightFrom !== before.nightFrom || next.nightTo !== before.nightTo) this.nightWindow.reschedule();
      // new sensors to wake on: an update asks the presence watch for its ids again
      if (next.wakeOn.join() !== before.wakeOn.join()) this.requestUpdate();
      // Kiosk turned on or off: the update that follows hides or gives back the sidebar and takes or lets go the wake lock
      if (next.kiosk !== before.kiosk) this.requestUpdate();
      // Now Playing on the idle clock turned on or off: the idle screen is handed the new choice (spec 47)
      if (next.nowPlaying !== before.nowPlaying) this.requestUpdate();
    });
    this.settingsOff?.();
    this.settingsOff = this.sheets.registerPopup({
      isOpen: () => this.settingsOpen,
      close: () => this.closeSettingsToGear(),
    });
    // and then edit mode, which Escape leaves once no sheet or popup is open; the focus was on an item or on the bar, both gone with it, so it goes to the page, as Done and entering put it there (not to the top of the document)
    this.editOff?.();
    this.editOff = this.sheets.registerPopup({
      isOpen: () => this.editing,
      close: () => {
        this.edit.send('escape');
        void this.focusShownView(false);
      },
    });
    this.answered = true;
    this.dockWaited = false;
    clearTimeout(this.dockTimer);
    this.dockTimer = setTimeout(() => {
      this.dockWaited = true;
      this.requestUpdate();
    }, 500);
    this.phoneNow = this.phone.matches;
    this.toldCompact = this.phoneNow;
    this.toldTab = this.viewId;
    // the first draw waits for the saved config; a panel put back on the page reads it again, as a panel shown again does
    this.savedConfig.hold();
    if (this.store.hass) this.savedConfig.load();
    this.requestFrame(); // the descriptors answer about the house from here on
    this.availabilityOff?.();
    this.availabilityOff = this.store.subscribe('*', this.onAvailability);
  }

  /** The areas of the rooms the config lists, in its order: the room cards, the room views' list and the phone's More follow it. */
  private get roomOrderNow(): string[] {
    return roomOrder(this.roomsListed, this.store.config.rooms, id => this.store.areaOf(id));
  }

  // A tab a descriptor's `available` gates (Climate, Car) appears when its entity does, and a room appears when a subject first has a tile in it:
  // every change asks those descriptors, and the rail is drawn again only when an answer moved, as the legacy tiles' check asked the shell
  // until the Home move (#268). The rooms moved when their ids or their names did (ADR 0039).
  private readonly onAvailability = (): void => {
    const {env} = this;
    if (FEATURES.some(f => f.available && f.available(env) !== (this.shown[f.key] ?? true))) return this.requestFrame();
    const alerts = alertsOf(env);
    if (FEATURES.some(f => alerts[f.key] !== this.alerts[f.key])) return this.requestFrame();
    const rooms = roomList(FEATURES, env, this.store.names, this.localeTag, this.roomOrderNow);
    if (
      rooms.length !== this.rooms.length ||
      rooms.some((r, i) => r.areaId !== this.rooms[i].areaId || r.name !== this.rooms[i].name)
    )
      this.requestFrame();
  };

  // The store takes each value in the order the properties were set (Lit keeps the changed properties in the order they were
  // first set), and the frame is drawn anew after each when the config or the language it was drawn for changed. Home Assistant
  // sets `panel` before `hass`, so there the frame draws once with the config; the harness sets `hass` first, so there it draws
  // once without it and again with it, as the legacy panel did (ADR 0016). The frame exists only after `firstUpdated`, so the
  // store is fed here: feeding it before would turn the harness's two draws into one.
  protected override updated(changed: PropertyValues<this>): void {
    this.watchAux();
    this.watchBar();
    this.watchRail();
    this.watchPanel();
    if (!this.answered) return;
    for (const key of changed.keys()) {
      if (key === 'hass' && this.hass) {
        const first = this.store.hass === null;
        this.store.setHass(this.hass);
        this.drawIfNew();
        // the API client needs a hass to read with: the saved config is asked for as soon as there is one
        if (first) this.savedConfig.load();
      }
      if (key === 'panel') this.applyConfig();
    }
    // the frame already follows the phone's shape (`cp`): the open sheet closes and the panels move
    if (this.compact !== this.toldCompact) {
      this.toldCompact = this.compact;
      this.sheets.compactChanged();
    }
    // a tab the house does not show gives way to Home, and comes back when the house shows it again
    // (while the first draw waits there are no panes to tell: they are told when it is drawn)
    if (!this.savedConfig.held) {
      if (this.viewId !== this.toldTab) this.tellTab();
      else if (this.epoch !== this.activeEpoch) this.syncActive();
    }
    this.revealSelectedTab();
    this.firstRun();
  }

  // The tablet's dock scrolls sideways on a screen too narrow for all its buttons (ADR 0043): the view shown, chosen from Home's cards or a remembered one, must not sit out of sight.
  // Once for each view and frame, and only once its button is drawn (they are hidden until the house has answered).
  private revealSelectedTab(): void {
    const key = `${this.epoch}|${this.viewId}|${this.appearance.value.dock}`;
    if (key === this.revealedFor || !this.docked || this.compact) return;
    const selected = this.renderRoot.querySelector<HTMLElement>('#rail .rtab[aria-selected="true"]');
    if (!selected || selected.hidden) return;
    this.revealedFor = key;
    selected.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }

  // The store's config is the source's (spec 42): the saved options when there are some, else the YAML block, else none. Nothing is resolved while the first draw waits for the saved key, so the YAML options never show first.
  private applyConfig(): void {
    if (!this.answered || this.savedConfig.held) return;
    const {source, config} = configSource(this.panel?.config, this.savedConfig.value, version =>
      this.savedConfig.sayOnce(
        `the saved config has a version this panel does not read (${String(version)}), so it is ignored`,
      ),
    );
    this.roomsListed = isRecord(config) && config.rooms !== undefined;
    // a new config is a new generation, and the replies cached under the old one go (StatisticsCache.clear)
    if (this.store.setPanelConfig(config, source)) {
      this.statistics.clear();
      // what the house shows (a tab, a room, an alert) is asked of the descriptors again: they answer by the config
      this.requestFrame();
    }
    this.configApplied = true;
    this.drawIfNew();
  }

  // A draw counts as a touch, as it did: the five minutes start over, and an idle panel wakes. Nothing draws before the first hass, nor while the first draw waits for the saved config.
  private drawIfNew(): void {
    if (!this.store.hass || this.savedConfig.held) return;
    const key = `${this.store.generation}|${this.store.isFrench}`;
    if (key === this.drawnFor) return;
    if (this.drawnFor !== undefined) this.resetFrame();
    this.drawnFor = key;
    this.idle.arm();
  }

  // Lit calls this on the first connection too, before the first update; `firstUpdated` connects the frame then. A later
  // connection is a reconnect.
  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.onWindowResize);
    document.addEventListener('visibilitychange', this.onVisible);
    this.addEventListener('contextmenu', this.onKeyMenuEcho);
    this.setHostInsets();
    if (this.hasUpdated) this.connectFrame();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.statusOff?.();
    this.statusOff = undefined;
    this.availabilityOff?.();
    this.availabilityOff = undefined;
    this.settingsOff?.();
    this.settingsOff = undefined;
    this.sleepAfterOff?.();
    this.sleepAfterOff = undefined;
    this.editOff?.();
    this.editOff = undefined;
    // a panel put back on the page starts with no sheet open: the edit state went with its controller
    this.sheets.forget(LIBRARY_SHEET);
    this.libraryAnnouncement = '';
    clearTimeout(this.dockTimer);
    this.auxObserver?.disconnect();
    this.barObserver?.disconnect();
    this.auxWatched = null;
    this.barWatched = null;
    this.railObserver?.disconnect();
    this.railWatched = null;
    this.panelObserver?.disconnect();
    this.panelObserver = undefined;
    window.removeEventListener('resize', this.onWindowResize);
    this.removeEventListener('contextmenu', this.onKeyMenuEcho);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.savedConfig.stop();
    // the toast goes with the panel: no timer runs for a panel off the page
    clearTimeout(this.toastTimer);
    this.toastTimer = undefined;
    this.toastNow = null;
  }
}
