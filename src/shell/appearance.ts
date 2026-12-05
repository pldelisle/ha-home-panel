// AppearanceController: the shell's theme (by the device, the sun or the clock: spec 41, D7, with one timer to the next end of Between two times), design, seed, glass, text size, where the dock sits, document background, `live` class and StandBy (the house's Night mode, spec 46), gathered into one frozen Appearance.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) wrapping what were six methods of the legacy class; it
// provides its value by context (ADR 0018, after the Context Protocol) and the pure rules of appearance-rules.ts decide.
// Must not: read localStorage (the settings module does), hold a rule (the rules do), or write into the frame beyond `.app`'s inline custom properties.
import {ContextProvider} from '@lit/context';
import type {LitElement, ReactiveController} from 'lit';
import {parseBlur, resolveBlur} from '../core/blur.ts';
import {createFormatters} from '../core/i18n/format.ts';
import {englishLocale} from '../core/i18n/locale.ts';
import type {PanelSettings} from '../core/settings.ts';
import type {PanelStore} from '../core/store.ts';
import {sunTimes} from '../core/sun.ts';
import {nightModeIds, nightModeOn} from '../providers/night-mode.ts';
import {appearanceContext, type Appearance} from '../ui/contexts.ts';
import type {InlineSizeController} from '../ui/controllers/inline-size.ts';
import type {MediaQueryController} from '../ui/controllers/media-query.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {parseSeed, seedHex} from '../core/seeds.ts';
import {safeAccent} from '../core/accent.ts';
import {materialScheme} from './material-scheme.ts';
import {
  dockInset,
  dockLayout,
  glassDensity,
  glassWallpaper,
  isDark,
  isLargeText,
  nextThemeChange,
  textScale,
} from './appearance-rules.ts';
import {claimDocument, type DocumentClaim} from './document-background.ts';
import {skyWallpaper, type SunDay} from './sky.ts';

/** The element that hosts the controller: Home Assistant's `narrow` is one of its properties. */
export type AppearanceHost = LitElement & {narrow: boolean};

export interface AppearanceOptions {
  store: PanelStore;
  settings: PanelSettings;
  /** Under 600 px: the shell's own query, so the frame and the appearance cannot disagree. */
  compact: MediaQueryController;
  /** The panel's own inline size is 1500 px or more: the wide layout. */
  wide: InlineSizeController;
  dark: MediaQueryController;
  reducedTransparency: MediaQueryController;
  /** `prefers-contrast: more`: Material's scheme is built at its high contrast level. */
  moreContrast: MediaQueryController;
  /** The engine is WebKit (`core/blur.ts`): the Automations pane then draws Light glass in place of Live. Asked once: the engine does not change. */
  webkit: boolean;
  /** The section shown (a descriptor's key), or null while a room view is: where the Blur setting may give way. */
  section: () => string | null;
  /** The signed-in person's screens only look (`lookOnly` of core/system-data.ts): the shell decides, from the user and the house's system data. */
  lookOnly: () => boolean;
  /** Calls the listener on every touch of the panel (the idle timer's four listeners); returns the way out. */
  touches: (listener: () => void) => () => void;
}

// A touch keeps the `live` class for a minute: the frame shows what it shows only while somebody is there.
const LIVE_MS = 60000;
// The sky wallpaper follows the clock, and the sun entity says so only every few minutes: look again once a minute.
const CLOCK_MS = 60000;
// Where the sun does not rise or set, or before any hass: the sky is Lake.
const NO_SUN: SunDay = {rise: null, set: null, dawn: null, dusk: null};

const same = (a: Appearance, b: Appearance): boolean =>
  a.theme === b.theme &&
  a.design === b.design &&
  a.compact === b.compact &&
  a.wide === b.wide &&
  a.narrow === b.narrow &&
  a.glass.wallpaper === b.glass.wallpaper &&
  a.glass.chosen === b.glass.chosen &&
  a.glass.density === b.glass.density &&
  a.glass.cards === b.glass.cards &&
  a.textScale === b.textScale &&
  a.largeText === b.largeText &&
  a.reducedTransparency === b.reducedTransparency &&
  a.blur === b.blur &&
  a.seed === b.seed &&
  a.accent === b.accent &&
  a.moreContrast === b.moreContrast &&
  a.dock === b.dock &&
  a.lookOnly === b.lookOnly &&
  a.live === b.live &&
  a.standby === b.standby;

// the person's accent under Liquid Glass: the kit's accent token (`--c-home`, which the focus ring and the chosen glyphs read), `--accent` and the text on it
function accentTokens(accent: string | null, dark: boolean): Record<string, string> {
  if (accent === null) return {};
  const {color, on} = safeAccent(accent, dark);
  return {'--c-home': color, '--accent': color, '--on-accent': on};
}

export class AppearanceController implements ReactiveController {
  private current: Appearance;
  private readonly provider: ContextProvider<typeof appearanceContext>;
  private readonly options: AppearanceOptions;
  private touched = false;
  private liveTimer: ReturnType<typeof setTimeout> | undefined;
  private probePx = Number.NaN; // the text probe's size; NaN is "not read", which the rule takes as the body size
  private staleProbe = true;
  private applied: Appearance | undefined;
  private backgroundKey: string | undefined;
  private schemeKey: string | undefined;
  private schemeNames: string[] = []; // the custom properties the Material scheme has written on the frame
  private background: DocumentClaim | undefined;
  private stops: (() => void)[] = [];
  private clock: ReturnType<typeof setInterval> | undefined;
  private isoDayZone = '';
  private isoDayOf: ((t: number) => string) | undefined;
  private themeTimer: ReturnType<typeof setTimeout> | undefined;
  private themeKey = '';

  constructor(
    private readonly host: AppearanceHost,
    options: AppearanceOptions,
  ) {
    this.options = options;
    host.addController(this);
    this.current = this.compute();
    this.provider = new ContextProvider(host, {context: appearanceContext, initialValue: this.current});
    // The sun and the weather decide the sky wallpaper, and the Night mode entity StandBy (spec 46); the ids are asked again when the config changes, so a house
    // that names its own sun entity is followed. The value is made at once, so the frame's first draw finds it right.
    new StoreController(host, {
      store: options.store,
      onChange: () => this.refresh(),
      ids: ({config}) => [
        ...[config.entities.sun, config.entities.weather].filter((id): id is string => id !== null),
        ...nightModeIds(config),
      ],
    });
  }

  /** How the panel looks now. Replaced, never changed, so a holder compares it by reference. */
  get value(): Appearance {
    return this.current;
  }

  hostConnected(): void {
    const {settings} = this.options;
    document.addEventListener('visibilitychange', this.onVisible);
    this.clock = setInterval(() => this.refresh(), CLOCK_MS);
    this.stops = [
      settings.subscribe(() => this.refresh()),
      // the idle timer hears the four touches (pointer, wheel, key and scroll) once, and tells every listener
      this.options.touches(this.onTouch),
      () => document.removeEventListener('visibilitychange', this.onVisible),
    ];
    // what the document was given is gone if the panel was off the page; and a setting or the device may have moved
    this.applied = undefined;
    this.backgroundKey = undefined;
    this.schemeKey = undefined;
    this.background = claimDocument(document, this.host);
    this.refresh();
    this.host.requestUpdate();
  }

  hostDisconnected(): void {
    for (const stop of this.stops) stop();
    this.stops = [];
    clearInterval(this.clock);
    clearTimeout(this.liveTimer);
    clearTimeout(this.themeTimer);
    this.themeKey = '';
    this.touched = false;
    this.background?.release();
    this.background = undefined;
  }

  // The inputs may all have changed (a media query, the store, a setting, `narrow`): ask them once, just before the
  // host renders, so what it draws is what they say now.
  hostUpdate(): void {
    this.refresh();
  }

  // The frame is drawn: the properties a template cannot bind without rewriting the whole style attribute, and the document's background.
  hostUpdated(): void {
    const app = this.app();
    if (!app) return;
    if (this.staleProbe) this.refresh(); // the probe is in the DOM now; reading it may change the scale
    const a = this.current;
    if (a === this.applied) return;
    this.applied = a;
    app.style.setProperty('--g-m', a.glass.density.toFixed(3));
    app.style.setProperty('--tx', a.textScale.toFixed(3));
    this.paintScheme(app, a);
    const key = `${a.theme}/${a.glass.wallpaper}`;
    if (key === this.backgroundKey) return;
    this.backgroundKey = key;
    this.background?.paint(this.backgroundColour(app));
  }

  // Under Material the frame's colour tokens are the scheme's, written inline so they win over the stylesheet's (Increase Contrast
  // included: its rules are written without !important); under Apple only the person's own accent is written (spec 41, D8), made readable
  // in the theme (core/accent.ts), and with none the stylesheet's tokens stand. What was written before and is not now is taken away.
  private paintScheme(app: HTMLElement, a: Appearance): void {
    const material = a.design === 'material';
    const key = material
      ? `material/${a.theme}/${seedHex(a.seed, a.accent)}/${a.moreContrast}`
      : `apple/${a.theme}/${a.accent ?? ''}`;
    if (key === this.schemeKey) return;
    this.schemeKey = key;
    const tokens = material
      ? materialScheme(seedHex(a.seed, a.accent), a.theme === 'dark', a.moreContrast ? 1 : 0)
      : accentTokens(a.accent, a.theme === 'dark');
    for (const name of this.schemeNames) if (!(name in tokens)) app.style.removeProperty(name);
    for (const [name, value] of Object.entries(tokens)) app.style.setProperty(name, value);
    this.schemeNames = Object.keys(tokens);
  }

  // Lit makes the root when the host first connects, so the controller built in the host's constructor finds none yet
  private root(): ShadowRoot | undefined {
    return this.host.renderRoot as ShadowRoot | undefined;
  }

  private app(): HTMLElement | null {
    return this.root()?.getElementById('app') ?? null;
  }

  // Compares against what is held and replaces it only if something differs: the context's consumers hear of a change
  // once, and the host renders once for it. Called by every input's notification and before every render.
  private refresh(): void {
    this.armTheme();
    const next = this.compute();
    if (same(next, this.current)) return;
    this.current = next;
    this.provider.setValue(next);
    this.host.requestUpdate();
  }

  private compute(): Appearance {
    const {settings, store, compact, wide, dark, reducedTransparency, moreContrast, webkit, section} = this.options;
    const set = settings.get();
    if (this.staleProbe) this.readProbe();
    const design = set.design === 'material' ? 'material' : 'apple';
    const wallpaper = glassWallpaper(set.glass, () => this.sky(), design);
    const scale = textScale(set.text, this.probePx);
    const dock = dockLayout(set.dock, design, compact.matches);
    return Object.freeze({
      theme: isDark(set, {
        deviceDark: dark.matches,
        sunBelow: this.sunBelow(),
        now: Date.now(),
        timeZone: store.timeZone,
      })
        ? 'dark'
        : 'light',
      design,
      compact: compact.matches,
      // the pane is measured, not the window: what the side dock takes on the left is not the pane's, and the hysteresis holds for what is left
      wide: wide.isAtLeast(dockInset(dock, scale)),
      narrow: Boolean(this.host.narrow), // Lit sets the property after the controllers are built
      glass: Object.freeze({
        on: wallpaper !== null,
        wallpaper,
        chosen: set.wallpaperChoice,
        density: glassDensity(set.glassLevel),
        cards: wallpaper !== null && set.cards === 'glass',
      }),
      textScale: scale,
      largeText: isLargeText(scale),
      reducedTransparency: reducedTransparency.matches,
      blur: resolveBlur(parseBlur(set.blur), {
        reducedTransparency: reducedTransparency.matches,
        webkit,
        section: section(),
      }),
      seed: parseSeed(set.seed),
      accent: set.accent === '' ? null : set.accent,
      moreContrast: moreContrast.matches,
      live: this.touched,
      standby: nightModeOn(this.options.store.hass?.states ?? {}, this.options.store.config),
      dock,
      lookOnly: this.options.lookOnly(),
    });
  }

  // A hidden probe in the shell's template, set in the system body font, reports the size chosen in Settings (17 px at
  // the default). Read once the template has rendered and again when the page comes back into view, not on every update.
  private readProbe(): void {
    const probe = this.root()?.getElementById('txprobe');
    if (!probe) return;
    this.probePx = parseFloat(getComputedStyle(probe).fontSize);
    this.staleProbe = false;
  }

  // the sun as the house says it: below the horizon, above it, or null where the house has no sun entity (Sunset to sunrise is then the device's)
  private sunBelow(): boolean | null {
    const {store} = this.options;
    const sun = store.config.entities.sun;
    const state = sun === null ? undefined : store.state(sun)?.state;
    return state === 'below_horizon' ? true : state === 'above_horizon' ? false : null;
  }

  // Between two times: one timer to the window's next end, armed again when the window or the time zone moves it; the sun's changes come with its state
  private armTheme(): void {
    const {settings, store} = this.options;
    const at = nextThemeChange(settings.get(), Date.now(), store.timeZone);
    const key = at === null ? '' : String(at.getTime());
    if (key === this.themeKey) return;
    this.themeKey = key;
    clearTimeout(this.themeTimer);
    if (at === null) return;
    this.themeTimer = setTimeout(
      () => {
        this.themeKey = '';
        this.refresh();
      },
      Math.max(0, at.getTime() - Date.now()),
    );
  }

  private sky(): string {
    const {store} = this.options;
    const {hass, config} = store;
    const now = Date.now();
    const day = hass ? sunTimes(hass.config.latitude ?? 0, hass.config.longitude ?? 0, this.isoDay(now)) : NO_SUN;
    return skyWallpaper(store.state(config.entities.weather)?.state, day, now);
  }

  // the local day in the house's zone, as the legacy class asked of its English formatters; one set per zone
  private isoDay(t: number): string {
    const {timeZone} = this.options.store;
    if (!this.isoDayOf || this.isoDayZone !== timeZone) {
      this.isoDayZone = timeZone;
      const formatters = createFormatters(englishLocale(timeZone));
      this.isoDayOf = t => formatters.isoDay(t);
    }
    return this.isoDayOf(t);
  }

  // The document behind the panel (what shows in the overscroll bounce on iOS) takes the wallpaper's base colour, so the
  // bounce never shows a dark band; with glass off it is the document's own. The stylesheet is adopted before the first
  // render, so the colour is there to read as soon as the frame is drawn.
  private backgroundColour(app: HTMLElement): string | null {
    return this.current.glass.on ? getComputedStyle(app).getPropertyValue('--wbase').trim() || null : null;
  }

  private readonly onTouch = (): void => {
    clearTimeout(this.liveTimer);
    this.liveTimer = setTimeout(() => {
      this.touched = false;
      this.refresh();
    }, LIVE_MS);
    if (this.touched) return;
    this.touched = true;
    this.refresh();
  };

  private readonly onVisible = (): void => {
    if (document.hidden) return;
    this.staleProbe = true;
    this.refresh();
  };
}
