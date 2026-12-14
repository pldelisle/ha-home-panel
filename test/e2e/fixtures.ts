// The `house` fixture: opens the made-up house the way Home Assistant would hand it to the panel, records what the panel
// sends back (service calls, system-data writes, page errors) and fails the test on any page error.
// Tests drive the panel through what a person touches and what Home Assistant does (a new `hass`, time passing): never
// through the element's methods.
import {test as base, expect, type Locator, type Page} from '@playwright/test';
import path from 'node:path';
import {PHONE_TABS, TABLET_TABS} from './houses';
import {QUARANTINE, quarantinedFor} from './quarantine';
import {GOOGLE_FONT_HOSTS} from '../google-font-hosts.mjs';

// what harness.html reads before the panel loads, and the helper it exposes afterwards
declare global {
  interface Window {
    PANEL_CFG: object | null;
    SYSDATA: object | null;
    /** the signed-in person's frontend user data, by key (spec 41) */
    USERDATA: object | null;
    /** milliseconds each read of the system data waits before it is answered: a test sets it once the panel is up, to see a page before the reply */
    SYSDATA_DELAY?: number;
    AUTOMATIONS: object[] | null;
    CHARGES: HouseOpts['charges'] | null;
    /** the days of the recorder's daily statistics a test bends (`houseOpts.bend`) */
    BEND: HouseOpts['bend'] | null;
    /** the recorder reaches back two years (`houseOpts.longRecorder`) */
    LONG_RECORDER: boolean;
    /** what `energy/get_prefs` answers (`houseOpts.energyPrefs`) */
    ENERGY_PREFS: object | null;
    AI_TASK: HouseOpts['aiTask'] | null;
    /** the house has not been welcomed: the welcome sheet may show (`houseOpts.welcome`); every other house answers that it was */
    WELCOME: boolean;
    /** the person has not been through the tour: the tour may start on Home (`houseOpts.tour`); every other house answers that they have */
    TOUR: boolean;
    /** the harness-only subject that declares a dashboard (`houseOpts.dash`, test/e2e/dash-feature.mjs) */
    dashFeature: {
      key: string;
      /** what its bar says: how many chips, and which of the shell's header chips they cover (`HeaderBarView.covers`) */
      set(patch: {chips?: number; covers?: Array<'weather' | 'peak'>}): void;
      /** asks for its tab, as a card of another page does */
      open(): void;
    };
    house: {
      setState(entityId: string, patch: object): void;
      removeState(entityId: string): void;
      setAreaName(areaId: string, name: string): void;
      removeArea(areaId: string): void;
      register(entityId: string, row: object): void;
      /** a device is registered in Home Assistant (its device registry row): what a player is comes from its `manufacturer` and `model` (ADR 0078) */
      registerDevice(deviceId: string, row: object): void;
      setLanguage(lang: string): void;
      /** delivers a forecast to the live `weather/subscribe_forecast` subscriptions of that type */
      forecast(type: 'daily' | 'hourly', entries: object[]): void;
      /** delivers a to-do list's items to the live `todo/item/subscribe` subscriptions of that list, as Home Assistant pushes them when they change */
      todoItems(entityId: string, items: object[]): void;
      /** replaces the repairs Home Assistant has waiting and fires `repairs_issue_registry_updated` to the live subscriptions (spec 49) */
      repairs(issues: object[]): void;
      /** how many subscriptions with this message `type` the panel holds now */
      subscribed(type: string): number;
      /** the recorder answers every statistics request of this period ('all': of every period) with an error (null: it answers again) */
      failStatistics(period: '5minute' | 'hour' | 'day' | 'all' | null): void;
      /** the recorder answers every statistics request with no row at all (false: it answers as the house's curves again) */
      emptyStatistics(on: boolean): void;
      /** the recorder answers every state-history request (`history/history_during_period`) with an error (false: it answers again) */
      failHistory(on: boolean): void;
      /**
       * the next `callService` whose `domain.service` contains the pattern (`'media_player.turn_on'`, `'light.'`) rejects once with
       * `{code: 'unknown_error', message: 'the service call failed on purpose'}`, as Home Assistant's socket does; the rejected call is
       * not recorded in `House.calls`, and the call after it works again (null: cancels a pattern that has not matched yet); `'set_system_data'`
       * refuses the next write of the system data instead, and `'set_user_data'` the next write of the person's user data (it is listed in `House.ws`, and nothing is stored)
       */
      failNext(pattern: string | null): void;
      /** the messages of this `type` the panel has sent with `callWS` */
      asked(type: string): Array<{type: string; [field: string]: unknown}>;
      /** the `ai_task.generate_data` calls the panel has made, as sent */
      readonly generated: Array<{
        domain: string;
        service: string;
        data: {[field: string]: unknown};
        notifyOnError?: boolean;
        returnResponse?: boolean;
      }>;
      /** every read message the panel has sent with `callWS`, in order, as `"type {json of the other fields}"` (`"history/history_during_period {...}"`) */
      readonly reads: string[];
      /** every `hass-dock-sidebar` value the panel dispatched, in order; the harness keeps the last in `hass.dockedSidebar`, as Home Assistant does */
      readonly dockSidebar: string[];
      /** every picture the panel sent to Home Assistant's image upload (spec 41, D9), as measured: the id it was answered, its type, bytes and size in pixels */
      readonly uploads: Array<{id: string; type: string; size: number; width: number; height: number}>;
    };
    /** installed by the fixture with `houseOpts.wakeLock`: the fake screen wake lock's counts, and the page hidden or shown as a tab switch would */
    wakeLocks: {
      requests: number;
      released: number;
      /** the page is hidden: the browser lets every lock go, then says `visibilitychange` */
      hide(): void;
      /** the page is visible again: `visibilitychange` */
      show(): void;
    };
    /** installed by the fixture: the DOM mutations seen in the shadow roots (see `House.mutations`) */
    mutationCount: {
      count(hostSelector: string): number;
      reset(): void;
    };
  }
}

/** where Vite puts the lazy chunks in the served panel (dist/chunks/, served under /panel/) */
export const CHUNK_URL = /\/panel\/chunks\//;
/** the chunk Mermaid's formula typesetter (KaTeX) is in: asked for only by a label with `$$…$$`, never by the panel's own flows */
export const KATEX_CHUNK_URL = /\/panel\/chunks\/katex-/;

/** a chunk the panel fetched from dist/chunks/: its URL and its source text */
export type Chunk = {url: string; body: string};

/** where the build puts Manrope in the served panel (dist/fonts/, served under /panel/) */
export const FONT_URL = /\/panel\/fonts\//;

/** the weights the panel's stylesheet uses, which src/ui/fonts.ts declares, as `document.fonts` writes them */
export const FONT_WEIGHTS = ['400', '500', '600', '700'];

// a request to Google's font hosts fails the test (spec 08)
const isGoogleFont = (url: string | URL) => GOOGLE_FONT_HOSTS.includes(new URL(url).hostname);

/** One day of one entity's daily statistics, multiplied (`HouseOpts.bend`). */
export type Bend = {id: string; daysAgo: number; factor: number};

export type HouseOpts = {
  /** which made-up house: everything, only the sun, one weather entity and one light, the connection map's (a UniFi network and a device of every link type; `-plain` without the UniFi network, `-one` with Zigbee alone, `-offline` with every device offline), the Thread signal's (the connection map's with the Thread RSSI integration), or the Québec grid's (the bare house with the package's sensors and two days of feeds) */
  house?:
    | 'full'
    | 'bare'
    | 'connections'
    | 'thread'
    | 'connections-plain'
    | 'connections-one'
    | 'connections-offline'
    | 'quebec-grid';
  /** the panel's `config:` block */
  cfg?: object | null;
  lang?: 'en' | 'fr';
  /** a named outage of test/houses/outages.mjs, applied to the full house before the panel loads */
  outage?: string;
  /** the areas carry the French names a French-speaking household gives them (Salon, Cuisine, Bureau) */
  frenchAreas?: boolean;
  theme?: 'light' | 'dark' | 'auto';
  /** the design language (`home-panel-design`), set before the page loads; the panel's default is Apple */
  design?: 'apple' | 'material';
  /** This screen's "Now Playing on the idle clock" on (`home-panel-now-playing`), set before the page loads; the panel's default is off (spec 47) */
  nowPlaying?: boolean;
  /** where the dock sits (`home-panel-dock`: `bottom`, `side` or `side-labels`), set before the page loads; the panel's default is the bottom */
  dock?: string;
  /** under Material, the seed (`home-panel-seed`: `house`, `dawn`, `lake`, `meadow`, ...), set before the page loads; the panel's default is House */
  seed?: string;
  /** the device's own appearance (`prefers-color-scheme`), set before the page loads; the browser's default is light */
  colorScheme?: 'light' | 'dark';
  /** whether the signed-in user is an admin */
  admin?: boolean;
  /** an ISO instant; when set, the page's clock is faked at it before the panel loads */
  time?: string;
  /**
   * with `time`: also stop `Date` from moving, so anything drawn from "now" (chart axes, history curves) is the same pixels on every run.
   * Timers still run, and clock.runFor / fastForward still fire them, but `Date` stays at `time` throughout: do not use it for a test
   * that needs "now" to advance (the idle clock, "ago" texts).
   */
  frozen?: boolean;
  /** the frontend's system data to start from, e.g. {home_panel: {light_order: [...]}} */
  sysdata?: object;
  /** milliseconds every read of the system data waits before it is answered, from the first one: a slow connection (the saved config's read is the first thing the panel asks) */
  sysdataDelay?: number;
  /** the signed-in person's frontend user data to start from, e.g. {home_panel: {look: {theme: 'dark'}}} */
  userdata?: object;
  /** the full house's automations ({entity_id, config} each), in place of the `automations` of test/houses/full.mjs */
  automations?: object[];
  /** a daily forecast for today and the next five days, which the weather subscription delivers (spec 11, day names) */
  forecast?: boolean;
  /** Home Assistant refuses the first N forecast subscriptions, as a weather entity that is not ready does at start-up (`&refuse_forecast=N`) */
  refuseForecast?: number;
  /** a harness-only subject that declares a dashboard joins the panel (`dash-feature.mjs`, spec 44): its tab is `dash` and `window.dashFeature` is the test's side of it */
  dash?: boolean;
  /** a second panel on the same page (`page.locator('home-panel').nth(1)`), with two rooms and one person (spec 10) */
  two?: boolean;
  /**
   * what the AI Task answers (test/houses/ai-task.mjs): `replies` keyed by a substring of the question, with `{form: 'unsupported'}` for
   * a question not in the table; `delayMs` holds the reply back, `fail` rejects it as the socket does
   */
  aiTask?: {replies: Record<string, unknown>; delayMs?: number; fail?: boolean};
  /** one charger's hours of charging, for the recorder's hourly rows of that sensor: 0 kW outside each run, the run's power inside it (`hoursAgo` is when it began) */
  charges?: {id: string; runs: Array<{hoursAgo: number; hours: number; kw: number}>};
  /**
   * one day of one entity's daily statistics bent (spec 37's anomaly notes): the row `daysAgo` rows from the end of the id's daily rows (1 is yesterday: the last is today's) has its
   * `mean`, `min`, `max` and `change` multiplied by `factor`, in every daily read of the id. A list bends several.
   */
  bend?: Bend | Bend[];
  /**
   * the recorder reaches back two years, as a house that has had it that long (the Review, spec 45): an hourly read with an end is answered hour by hour over its whole window, and a `month` read by calendar month,
   * each power a curve of the hour of the day that is a tenth higher in an even year than in an odd one
   */
  longRecorder?: boolean;
  /**
   * the energy dashboard's settings `energy/get_prefs` answers, as Home Assistant sends them; the long recorder then answers the `sensor.review_*` statistics they name with an invented
   * house's panels and battery (harness.html, `energyCurve`)
   */
  energyPrefs?: object;
  /**
   * a fake `navigator.wakeLock` before the panel loads (`window.wakeLocks`): `grant` hands a lock at each request, `refuse` rejects each one as a
   * browser that will not keep the screen awake does, `none` takes the API away, as on a plain `http://` address. Absent: the browser's own.
   */
  wakeLock?: 'grant' | 'refuse' | 'none';
  /**
   * whose the look is on this browser (`home-panel-scope`, spec 41), set before every load: `device` is "Only on this screen", whose look is this browser's
   * storage alone, as every look was before spec 41; `person` follows the person's user data. Absent: never stored, so the first load migrates.
   */
  scope?: 'person' | 'device';
  /** the house has not been welcomed (spec 42, Install 14): the welcome sheet shows to an admin with no options. Absent: the harness answers that it was, so no other test meets the sheet. */
  welcome?: boolean;
  /** the person has not been through the tour (spec 42, Install 15): it starts on Home two seconds after the panel's first frame. Absent: the harness answers that they have, so no other test meets it. */
  tour?: boolean;
};

export type House = {
  page: Page;
  /** service calls the panel made: "domain.service {json}" */
  calls: string[];
  /** frontend/set_system_data and frontend/set_user_data messages the panel sent (and the subscriptions it opened) */
  ws: Array<{type: string; key: string; value: unknown}>;
  /** page errors and console errors; the fixture asserts this is empty after the test */
  errors: string[];
  /** the URLs the panel asked for under /panel/chunks/ (lazy chunks), in the order it asked, whether or not they arrived */
  chunkRequests: string[];
  /** the lazy chunks that arrived, with their text, in the order their bodies arrived */
  chunks: Chunk[];
  /** the URLs of the fetched chunks whose body contains `needle` (a string, or a pattern) */
  chunksWith: (needle: string | RegExp) => string[];
  /** every font file the page received, wherever it came from (the bundled Manrope is under /panel/fonts/), in order */
  fonts: Array<{url: string; status: number}>;
  /** the panel element */
  root: () => Locator;
  /** taps the tab's button (rail or phone bar) and waits for its pane */
  tab: (name: string) => Promise<void>;
  /** what Home Assistant does on a state change: a new state object inside a new hass object */
  setState: (entityId: string, patch: object) => Promise<void>;
  /** an entity is removed from Home Assistant: a new states object without it inside a new hass object (`window.house.removeState`) */
  removeState: (entityId: string) => Promise<void>;
  /** an area is renamed in Home Assistant: a new areas registry inside a new hass object */
  setAreaName: (areaId: string, name: string) => Promise<void>;
  /** an area is deleted in Home Assistant: gone from the areas registry and cleared from its devices and entities (`window.house.removeArea`) */
  removeArea: (areaId: string) => Promise<void>;
  /** an entity is registered in Home Assistant, with its registry row (`{platform, area_id, ...}`): later setState calls keep it */
  register: (entityId: string, row: object) => Promise<void>;
  /** registers a device row (`{manufacturer, model, area_id}`), which an entity's `device_id` points at */
  registerDevice: (deviceId: string, row: object) => Promise<void>;
  /** the next service call matching the pattern fails once (`window.house.failNext`): a command's failure path, as Home Assistant sends it */
  failNext: (pattern: string | null) => Promise<void>;
  /** Home Assistant pushes the list's items (`{uid, summary, status, due?}`) to the panel's `todo/item/subscribe` subscription of that list (`window.house.todoItems`) */
  todoItems: (entityId: string, items: object[]) => Promise<void>;
  /** Home Assistant's repairs change (`window.house.repairs`): the list is replaced and `repairs_issue_registry_updated` is fired (spec 49) */
  repairs: (issues: object[]) => Promise<void>;
  /** the signed-in user's profile language changes ('fr' draws the panel again in French); later setState calls keep it */
  setLanguage: (lang: 'en' | 'fr') => Promise<void>;
  /** setState, with last_changed set `agoMs` before now on the page's own clock (faked or not) */
  setStateSince: (entityId: string, patch: object, agoMs: number) => Promise<void>;
  clock: Page['clock'];
  /**
   * DOM mutations counted inside the shadow roots whose host matches a selector, since the page loaded or the last `reset`
   * (spec 14, "Testing Decisions"). It flushes the observers first, so a change that has happened has been counted.
   */
  mutations: {
    count: (hostSelector: string) => Promise<number>;
    reset: () => Promise<void>;
  };
  /** the subscriptions of a message type that are live now (a forecast, `weather/subscribe_forecast`) */
  subscribed: (type: string) => Promise<number>;
  /** the messages of a type the panel has sent (`recorder/statistics_during_period`): what it cost, not what it drew */
  asked: (type: string) => Promise<Array<{type: string; [field: string]: unknown}>>;
  /**
   * every read the panel has sent so far (`window.house.reads`), in order, as `"type {json of the other fields}"`: what a test
   * counts to say "one request per range" or "a cache hit" (`reads.filter(r => r.startsWith('history/'))`)
   */
  reads: () => Promise<string[]>;
  /** the `ai_task.generate_data` calls the panel has made so far (`window.house.generated`): what was sent, whatever the answer */
  generated: () => Promise<Window['house']['generated']>;
};

const DEFAULTS: Required<Pick<HouseOpts, 'house' | 'lang' | 'theme' | 'admin'>> = {
  house: 'full',
  lang: 'en',
  theme: 'light',
  admin: true,
};

export const test = base.extend<{houseOpts: HouseOpts; house: House; quarantine: void}>({
  // the WebKit quarantine (ADR 0066): applied before the test's body, from its project and its title, so no spec file carries an engine conditional
  quarantine: [
    async ({browserName}, use, testInfo) => {
      const entry = quarantinedFor(QUARANTINE, {
        browserName,
        project: testInfo.project.name,
        file: path.relative(testInfo.project.testDir, testInfo.file),
        title: testInfo.titlePath.slice(1).join(' › '),
      });
      if (entry?.kind === 'fails') testInfo.fail(true, `quarantined: #${entry.issue}`);
      if (entry?.kind === 'flaky') testInfo.fixme(true, `quarantined: #${entry.issue}`);
      await use();
    },
    {auto: true},
  ],
  houseOpts: [{}, {option: true}],
  house: async ({page, houseOpts, browserName}, use) => {
    const o = {...DEFAULTS, ...houseOpts};
    const calls: string[] = [],
      ws: House['ws'] = [],
      errors: string[] = [],
      chunkRequests: string[] = [],
      chunks: Chunk[] = [],
      fonts: House['fonts'] = [];
    await page.addInitScript(
      ([
        cfg,
        sysdata,
        automations,
        theme,
        charges,
        design,
        seed,
        aiTask,
        dock,
        userdata,
        longRecorder,
        sysdataDelay,
        energyPrefs,
        bend,
        nowPlaying,
        scope,
        welcome,
        tour,
      ]) => {
        window.PANEL_CFG = cfg;
        window.SYSDATA = sysdata;
        if (sysdataDelay) window.SYSDATA_DELAY = sysdataDelay;
        // the person's user data outlives a reload, as Home Assistant keeps it: the harness writes each save to the session (harness.html)
        const kept = sessionStorage.getItem('hp-userdata');
        window.USERDATA = kept ? (JSON.parse(kept) as object) : userdata;
        window.AUTOMATIONS = automations;
        window.CHARGES = charges;
        window.BEND = bend;
        window.LONG_RECORDER = longRecorder;
        window.ENERGY_PREFS = energyPrefs;
        window.AI_TASK = aiTask;
        window.WELCOME = welcome;
        window.TOUR = tour;
        try {
          localStorage.setItem('home-panel-theme', theme);
          if (design) localStorage.setItem('home-panel-design', design);
          if (seed) localStorage.setItem('home-panel-seed', seed);
          if (dock) localStorage.setItem('home-panel-dock', dock);
          if (nowPlaying) localStorage.setItem('home-panel-now-playing', 'on');
          if (scope) localStorage.setItem('home-panel-scope', scope);
        } catch {
          // storage is blocked: the panel keeps its default theme
        }
      },
      [
        o.cfg ?? null,
        o.sysdata ?? null,
        o.automations ?? null,
        o.theme,
        o.charges ?? null,
        o.design ?? null,
        o.seed ?? null,
        o.aiTask ?? null,
        o.dock ?? null,
        o.userdata ?? null,
        o.longRecorder ?? false,
        o.sysdataDelay ?? 0,
        o.energyPrefs ?? null,
        o.bend ?? null,
        o.nowPlaying ?? false,
        o.scope ?? null,
        o.welcome ?? false,
        o.tour ?? false,
      ] as const,
    );
    // a Google Fonts request fails the test; it is also aborted, so that a run never depends on the internet
    page.on('request', r => {
      if (isGoogleFont(r.url())) errors.push(`Google Fonts request: ${r.url()}`);
    });
    await page.route(isGoogleFont, r => r.abort());
    // the harness has no network, and a house has a place: ECCC's climate archive (#447) finds no station, so the archive is off and the charts
    // read the recorder alone, as the baselines were recorded
    await page.route(/^https:\/\/api\.weather\.gc\.ca\//, r =>
      r.fulfill({
        contentType: 'application/json',
        headers: {'access-control-allow-origin': '*'},
        body: JSON.stringify({type: 'FeatureCollection', features: []}),
      }),
    );
    // and Open-Meteo, the Review's weather outside Canada (spec 45), is answered with no days, so the Review's weather card reads none
    await page.route(/^https:\/\/(archive-)?api\.open-meteo\.com\//, r =>
      r.fulfill({contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: '{}'}),
    );
    page.on('response', r => {
      if (r.request().resourceType() === 'font') fonts.push({url: r.url(), status: r.status()});
    });
    // the body is read as the response arrives, so a test can tell the chunk that holds a library from one that does not
    page.on('request', r => {
      if (CHUNK_URL.test(r.url())) chunkRequests.push(r.url());
    });
    page.on('response', r => {
      if (CHUNK_URL.test(r.url()))
        r.text().then(
          body => chunks.push({url: r.url(), body}),
          (e: Error) => {
            // the page closed or reloaded before the body arrived; any other failure is the fixture's to report
            if (!/closed|navigated away/i.test(e.message)) errors.push(`reading ${r.url()}: ${e.message}`);
          },
        );
    });
    page.on('pageerror', e => errors.push(e.message));
    // WebKit reports a ResizeObserver loop as a page error; Chromium raises the same event on the window and Playwright does not report it, so it is made an error here (#988)
    if (browserName === 'chromium')
      await page.addInitScript(() => {
        window.addEventListener('error', e => {
          if (/^ResizeObserver loop/.test(e.message)) console.error(e.message);
        });
      });
    page.on('console', m => {
      const t = m.text();
      if (t.startsWith('SERVICE ')) calls.push(t.slice(8));
      else if (t.startsWith('WS ')) ws.push(JSON.parse(t.slice(3)) as House['ws'][number]);
      else if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(t);
    });
    // counts mutations per shadow root: attachShadow is wrapped before the panel defines its elements, as tabs.spec.ts's observer is
    await page.addInitScript(() => {
      const observers: Array<{observer: MutationObserver; host: Element}> = [];
      const counts = new Map<Element, number>();
      const attach = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow')!
        .value as Element['attachShadow'];
      Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) {
        const root = attach.call(this, init);
        const host = root.host;
        const observer = new MutationObserver(records => counts.set(host, (counts.get(host) ?? 0) + records.length));
        observer.observe(root, {childList: true, subtree: true, attributes: true, characterData: true});
        observers.push({observer, host});
        return root;
      };
      window.mutationCount = {
        count(hostSelector) {
          // records still queued are counted before the answer
          for (const {observer, host} of observers) {
            const queued = observer.takeRecords().length;
            if (queued) counts.set(host, (counts.get(host) ?? 0) + queued);
          }
          return [...counts].filter(([host]) => host.matches(hostSelector)).reduce((sum, [, n]) => sum + n, 0);
        },
        reset() {
          for (const {observer} of observers) observer.takeRecords();
          counts.clear();
        },
      };
    });
    if (o.wakeLock)
      await page.addInitScript(mode => {
        let visibility: DocumentVisibilityState = 'visible';
        Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => visibility});
        const held = new Set<() => void>();
        const log = {
          requests: 0,
          released: 0,
          hide() {
            visibility = 'hidden';
            for (const release of [...held]) release();
            document.dispatchEvent(new Event('visibilitychange'));
          },
          show() {
            visibility = 'visible';
            document.dispatchEvent(new Event('visibilitychange'));
          },
        };
        window.wakeLocks = log;
        const api = {
          request() {
            log.requests++;
            if (mode === 'refuse')
              return Promise.reject(new DOMException('The request was refused.', 'NotAllowedError'));
            const listeners: Array<() => void> = [];
            const release = () => {
              if (!held.delete(release)) return;
              log.released++;
              for (const listener of listeners) listener();
            };
            held.add(release);
            return Promise.resolve({
              release: () => Promise.resolve(release()),
              addEventListener: (_type: string, listener: () => void) => void listeners.push(listener),
            });
          },
        };
        if (mode === 'none') delete (Navigator.prototype as {wakeLock?: unknown}).wakeLock;
        else Object.defineProperty(Navigator.prototype, 'wakeLock', {configurable: true, get: () => api});
      }, o.wakeLock);
    if (o.colorScheme) await page.emulateMedia({colorScheme: o.colorScheme});
    if (o.time) await page.clock.install({time: new Date(o.time)});
    if (o.time && o.frozen) await page.clock.setFixedTime(new Date(o.time));
    await page.goto(
      `/?house=${o.house}&lang=${o.lang}&admin=${o.admin ? 1 : 0}${o.frenchAreas ? '&french_areas=1' : ''}${o.two ? '&two=1' : ''}${o.dash ? '&dash=1' : ''}${o.outage ? `&outage=${o.outage}` : ''}${o.forecast ? '&forecast=1' : ''}${o.refuseForecast ? `&refuse_forecast=${o.refuseForecast}` : ''}`,
    );
    const root = () => page.locator('home-panel');
    await root().locator('#rail').first().waitFor({state: 'attached'});
    const house: House = {
      page,
      calls,
      ws,
      errors,
      chunkRequests,
      chunks,
      fonts,
      chunksWith: needle =>
        chunks
          .filter(c => (typeof needle === 'string' ? c.body.includes(needle) : needle.test(c.body)))
          .map(c => c.url),
      root,
      clock: page.clock,
      tab: async name => {
        // an open settings popup can reach over the dock and the bar, so the tap would land on it: a person closes it
        // before choosing a tab, as Escape does here
        if (await root().locator('#setpop').isVisible()) {
          await page.keyboard.press('Escape');
          await expect(root().locator('#setpop')).toBeHidden();
        }
        // a phone's bar holds four tabs; More holds the rest, as the household reaches them
        if (page.viewportSize()!.width < 600 && !PHONE_TABS.includes(name)) {
          await root().locator('#moretab').click();
          await root().locator(`#morelist hp-stat-tile[key="${name}"] button`).click();
        } else await root().locator(`[data-tab="${name}"]`).first().click();
        await expect(root().locator(`#pane-${name}`)).toBeVisible();
      },
      setState: (id, patch) => page.evaluate(([id, patch]) => window.house.setState(id, patch), [id, patch] as const),
      removeState: id => page.evaluate(id => window.house.removeState(id), id),
      register: (id, row) => page.evaluate(([id, row]) => window.house.register(id, row), [id, row] as const),
      registerDevice: (id, row) =>
        page.evaluate(([id, row]) => window.house.registerDevice(id, row), [id, row] as const),
      setAreaName: (areaId, name) =>
        page.evaluate(([areaId, name]) => window.house.setAreaName(areaId, name), [areaId, name] as const),
      removeArea: areaId => page.evaluate(areaId => window.house.removeArea(areaId), areaId),
      setLanguage: lang => page.evaluate(lang => window.house.setLanguage(lang), lang),
      failNext: pattern => page.evaluate(pattern => window.house.failNext(pattern), pattern),
      todoItems: (entityId, items) =>
        page.evaluate(([entityId, items]) => window.house.todoItems(entityId, items), [entityId, items] as const),
      mutations: {
        count: hostSelector => page.evaluate(selector => window.mutationCount.count(selector), hostSelector),
        reset: () => page.evaluate(() => window.mutationCount.reset()),
      },
      subscribed: type => page.evaluate(type => window.house.subscribed(type), type),
      asked: type => page.evaluate(type => window.house.asked(type), type),
      repairs: issues => page.evaluate(issues => window.house.repairs(issues), issues),
      reads: () => page.evaluate(() => window.house.reads),
      generated: () => page.evaluate(() => window.house.generated),
      setStateSince: (id, patch, agoMs) =>
        page.evaluate(
          ([id, patch, agoMs]) =>
            window.house.setState(id, {...patch, last_changed: new Date(Date.now() - agoMs).toISOString()}),
          [id, patch, agoMs] as const,
        ),
    };
    await use(house);
    expect(errors, 'page errors').toEqual([]);
  },
});

/** whether the page is the phone's narrow screen (the bar holds four tabs and More holds the rest) */
export const isPhone = (house: House) => house.page.viewportSize()!.width < 600;

// opens each tab the screen offers (a tab button hidden on purpose, no car say, is skipped; one that is merely invisible is not)
// and runs `each` on it; returns the tabs it opened, in order
export async function eachShownTab(
  house: House,
  each?: (tab: string, pane: Locator) => Promise<void>,
): Promise<string[]> {
  const tabs = isPhone(house) ? PHONE_TABS : TABLET_TABS;
  const opened: string[] = [];
  for (const t of tabs) {
    const button = house.root().locator(`[data-tab="${t}"]`).first();
    if (!(await button.count()) || (await button.evaluate(e => (e as HTMLElement).hidden))) continue;
    await house.tab(t);
    opened.push(t);
    if (each) await each(t, house.root().locator(`#pane-${t}`));
  }
  return opened;
}

/**
 * The weights of Manrope the document has loaded, sorted. Not `document.fonts.check()`: in Chromium it is true for a
 * family no rule declares at all, so it would pass with the font gone. A loaded face is one whose file arrived.
 */
export const loadedFontWeights = (house: House) =>
  house.page.evaluate(() =>
    [...document.fonts]
      .filter(f => f.family.replaceAll(/["']/g, '') === 'Manrope' && f.status === 'loaded')
      .map(f => f.weight)
      .sort(),
  );

// Waits until Manrope is loaded in all four weights (and JetBrains Mono in its one). The font is declared with font-display: swap, so text is drawn
// in the fallback until a weight arrives; a screenshot must never catch that, and a chart or a flow drawn later must
// measure its labels in the real font (ApexCharts and Mermaid size boxes and axes from the text). document.fonts.load
// fetches a weight the page has not used yet and resolves when it is there; it rejects when a file cannot be fetched.
export async function fontsLoaded(house: House) {
  await house.page.evaluate(async weights => {
    // and JetBrains Mono, the config card's code face, in its one weight
    await Promise.all([
      ...weights.map(w => document.fonts.load(`${w} 16px Manrope`)),
      document.fonts.load('400 16px "JetBrains Mono"'),
      // the Material design is set in Roboto Flex, one variable file for every weight; the Apple design never asks for it
      ...(localStorage.getItem('home-panel-design') === 'material'
        ? [document.fonts.load('400 16px "Roboto Flex"')]
        : []),
    ]);
    await document.fonts.ready;
  }, FONT_WEIGHTS);
  expect(await loadedFontWeights(house), 'Manrope weights loaded').toEqual(FONT_WEIGHTS);
}

// Waits until the panel has drawn Home as a person sees it. A new page is held unseen (`visibility: hidden`) while it waits for the house's layout, dock and saved
// config (at most half a second, a second and a half for the config; home-pane.css), and its items and the cards inside them take a frame or more each to follow
// (WebKit, on a loaded runner, took over two seconds). A button named by its text has no name while it is hidden, to a screen reader as to axe, which then reports
// `button-name` on whatever Home draws: a scan waits for this first. It is settled when no element of the Home pane is `visibility: hidden`, three frames running.
export async function panelSettled(house: House) {
  await house.page.waitForFunction(
    () => {
      const w = window as unknown as {settledFrames?: number};
      const hidden = (el: Element): boolean =>
        getComputedStyle(el).visibility === 'hidden' ||
        [...(el.shadowRoot?.children ?? []), ...el.children].some(hidden);
      const home = document.querySelector('home-panel')?.shadowRoot?.querySelector('.pane-home');
      w.settledFrames = home && home.querySelector('#hhome') && !hidden(home) ? (w.settledFrames ?? 0) + 1 : 0;
      return w.settledFrames >= 3;
    },
    undefined,
    {polling: 'raf'},
  );
}

/**
 * Navigates the page the fixture opened to the harness's kit page (`?kit=<name>`, kit.mjs) over the bare house, keeping its language and admin flag.
 * It first waits for the network to be quiet: the fixture's page has fired `load` while its modules and lazy chunks are still arriving, and a navigation
 * made in the middle of that sometimes never finished in Playwright's WebKit (its requests for the new page's modules stayed pending): the `goto` waited
 * out its 30 seconds in 2 or 3 tests of a hundred in the kit specs, and in none of 810 once it waits. A person does not leave a page that is still opening.
 */
export async function gotoKit(house: House, kit: string): Promise<void> {
  await house.page.waitForLoadState('networkidle');
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', kit);
  await house.page.goto(url.pathname + url.search);
}

// skip a test (or a describe's tests, as a beforeEach) on the wrong project, for checks about one layout
export const tabletOnly = () => test.skip(test.info().project.name.startsWith('phone'), 'tablet layout');
export const phoneOnly = () => test.skip(!test.info().project.name.startsWith('phone'), 'phone layout');
// skip a test that needs a Chromium-only protocol (CDP), and say why; the one place an engine is named in a spec (ADR 0066)
export const chromiumOnly = (reason: string) => test.skip(test.info().project.use.browserName === 'webkit', reason);
// give a test that WebKit runs slowly more time, in WebKit alone, and say why: the one other place an engine is named in a spec's setup (ADR 0066). It multiplies the time the test has, so a test that
// is `test.slow()` already (Chromium's own allowance) keeps that and gets the factor on top of it
export const slowerInWebKit = (factor: number, reason: string) => {
  const info = test.info();
  if (info.project.use.browserName !== 'webkit') return;
  test.setTimeout(info.timeout * factor);
  info.annotations.push({type: 'slower in WebKit', description: reason});
};

// the panel shows its idle clock after this long without a touch
export const IDLE_AFTER_MS = 5 * 60_000;

// asserts the panel sent a service call ("domain.service {json}") matching `re`; on failure the report lists the calls it did
// send, and the boxed step points at the spec's line rather than this one
export const expectCall = (house: House, re: RegExp) =>
  test.step(
    `the panel sent a service call matching ${re}`,
    () => expect.poll(() => house.calls).toContainEqual(expect.stringMatching(re)),
    {box: true},
  );

/**
 * The interactive elements that sit inside another one (a button in a button, a switch in a `role=button`), through every shadow
 * root: each one as a line (the inner's tag and name, then the outer's) for a report. A screen reader reads one or the other, and
 * the two hit areas fight. Empty is the goal.
 */
export const nestedInteractive = (house: House): Promise<string[]> =>
  house.page.evaluate(() => {
    const INNER =
      'button, a[href], input, select, textarea, [role=button], [role=switch], [role=link], [role=checkbox]';
    const OUTER = 'button, a[href], [role=button], [role=link]';
    const found: string[] = [];
    const parentOf = (e: Element): Element | null => e.parentElement ?? (e.getRootNode() as ShadowRoot).host ?? null;
    const name = (e: Element) =>
      `${e.localName}${e.getAttribute('role') ? `[role=${e.getAttribute('role')}]` : ''}("${e.getAttribute('aria-label') ?? (e.textContent ?? '').trim().slice(0, 30)}")`;
    const walk = (root: Document | ShadowRoot | Element) => {
      for (const e of root.querySelectorAll('*')) {
        if (e.shadowRoot) walk(e.shadowRoot);
        if (!e.matches(INNER)) continue;
        for (let up = parentOf(e); up; up = parentOf(up))
          if (up.matches(OUTER)) {
            found.push(`${name(e)} inside ${name(up)}`);
            break;
          }
      }
    };
    walk(document);
    return found;
  });

export {expect};

/**
 * Clicks a text box that lives in a shadow root (the entity picker's, a field's). WebKit's `elementsFromPoint` answers the page's host
 * first, so Playwright's hit-target check ends on `<home-panel>` and says it "intercepts pointer events" (#996): in WebKit the box is
 * checked to be visible and enabled, then clicked with the real mouse and no hit-target check; Chromium keeps the whole check.
 */
export const clickTextBox = async (box: Locator): Promise<void> => {
  const webkit = box.page().context().browser()?.browserType().name() === 'webkit';
  if (webkit) {
    await expect(box).toBeVisible();
    await expect(box).toBeEnabled();
  }
  await box.click({force: webkit});
};

/**
 * Counts, in every shadow root made from now on, the elements with a class that are added to it: what a draw writes, so a second
 * draw (a chart made twice, a radar mounted twice) shows as a second count. Returns the function that reads the count.
 */
export async function countAdded(house: House, className: string): Promise<() => Promise<number>> {
  await house.page.evaluate(className => {
    const counts = ((window as unknown as {added?: Record<string, number>}).added ??= {});
    counts[className] = 0;
    const attach = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow')!.value as Element['attachShadow'];
    Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) {
      const root = attach.call(this, init);
      new MutationObserver(records => {
        for (const r of records)
          for (const n of r.addedNodes)
            if (n instanceof Element && n.classList.contains(className)) counts[className]++;
      }).observe(root, {subtree: true, childList: true});
      return root;
    };
  }, className);
  return () =>
    house.page.evaluate(
      className => (window as unknown as {added: Record<string, number>}).added[className],
      className,
    );
}
