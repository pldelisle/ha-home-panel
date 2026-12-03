// mountMap: puts Home Assistant's own map element (`ha-map`) in a container to show where the car is parked, and gives back the two things a caller does with it, update and destroy.
// Pattern: a mount function returning a disposable handle, as the weather's `mountRadar` (radar.ts, ADR 0016): the map is the frontend's element, which the panel does not bundle; its chunk is asked for through the frontend's
// `loadCardHelpers` (the helpers custom cards use), by making a map card, whose module defines `ha-map`. A frontend before 2026.12 puts the helpers on the window only once a dashboard's module has loaded, which a phone that opens
// the panel first never did: then the dashboards' module is loaded through the frontend's own panel router (`dashboardsLoader`), which defines them. A window with neither (the harness, a page opened outside Home Assistant), a frontend that never defines the element
// within the wait, or a load that fails, gives the caller's one line ("Map unavailable") and nothing else. The element draws OpenStreetMap's tiles itself; with no network it stays a grey field with its markers.
// Must not: import Leaflet or the map at build time, word a string (the caller passes the failure's line), read an entity but the tracker and the home zone's ids it is given, or touch the container after destroy.
import type {PanelHass} from '../../core/hass.ts';

/** Home Assistant's map element. */
export const MAP_TAG = 'ha-map';
/** The home zone, which the frontend draws as a circle where the house is. */
export const HOME_ZONE = 'zone.home';
/** How long the frontend has to define the element once its chunk was asked for. */
export const MAP_WAIT_MS = 10_000;
/** The zoom a map with the car alone opens at: a few streets around it. */
export const MAP_ZOOM = 15;

/** The frontend's helpers, as far as the map needs them. */
export interface CardHelpers {
  createCardElement(config: object): unknown;
}

/** What the mount reads of the page: the frontend's helpers, the element registry and the clock's timeout; the browser's by default, fakes in a test. */
export interface MapEnv {
  loadCardHelpers: (() => Promise<CardHelpers>) | undefined;
  registry: Pick<CustomElementRegistry, 'get' | 'whenDefined'>;
  createElement(tag: string): HTMLElement;
  setTimeout(callback: () => void, ms: number): unknown;
}

/** The container the map is put in: only its children are replaced. */
export interface MapHost {
  replaceChildren(...nodes: Node[]): void;
}

export interface MapOptions {
  /** The house: its states hold the tracker's and the home zone's coordinates. */
  hass: PanelHass | null;
  /** The car's tracker, `device_tracker.fordpass_<name>_tracker`. */
  trackerId: string;
  /** The map's colours follow the panel's theme. */
  dark: boolean;
  /** A sheet's map takes a drag and a pinch; a tile's is a picture under the tile's own tap. */
  interactive: boolean;
  /** The one line shown when the map did not load, in the panel's language. */
  failed: string;
}

export interface MapMount {
  update(hass: PanelHass): void;
  destroy(): void;
}

/** The map element's properties the panel sets (the frontend's `HaMap`: `entities`, `themeMode`, `autoFit`, `fitZones`, `zoom`, `renderPassive`). */
interface HaMap extends HTMLElement {
  hass: PanelHass | null;
  entities: {entity_id: string; color?: string}[];
  themeMode: 'light' | 'dark';
  autoFit: boolean;
  fitZones: boolean;
  zoom: number;
  renderPassive: boolean;
}

/** What the map marks: the car's tracker, and the home zone where the house has one, so the map fits both. */
export function mapEntities(trackerId: string, hass: Pick<PanelHass, 'states'> | null): {entity_id: string}[] {
  return [{entity_id: trackerId}, ...(hass?.states[HOME_ZONE] ? [{entity_id: HOME_ZONE}] : [])];
}

/** Rejects after `ms`, so a frontend that never defines the element does not hold the card's place for ever. */
function within<T>(promise: Promise<T>, ms: number, env: Pick<MapEnv, 'setTimeout'>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    env.setTimeout(() => reject(new Error(`${MAP_TAG} was not defined within ${ms} ms`)), ms);
    promise.then(resolve, reject);
  });
}

/**
 * Has the frontend define `ha-map`: at once when it already has (a dashboard with a map card was opened), else by making a map card through its helpers, whose
 * module imports the element, then waiting for the definition. No helpers, an error, or no element within the wait rejects.
 */
export async function loadMap(env: MapEnv): Promise<void> {
  if (env.registry.get(MAP_TAG)) return;
  if (typeof env.loadCardHelpers !== 'function') throw new Error('Home Assistant’s card helpers are not on this page');
  const helpers = await env.loadCardHelpers();
  // a config the card accepts (it refuses one with no entities), so the frontend builds the card and not its error card; the card is never attached, nor given a hass
  helpers.createCardElement({type: 'map', entities: [HOME_ZONE]});
  await within(env.registry.whenDefined(MAP_TAG), MAP_WAIT_MS, env);
}

/** A panel's route in the frontend's router: the element it draws and the loader of its module. */
interface PanelRoute {
  tag?: string;
  load?: () => Promise<unknown>;
}

/** The frontend's panel router: its routes by the panel's address. */
type PanelRouter = Element & {routerOptions?: {routes?: Record<string, PanelRoute>}};

/** The dashboards' panel: its module puts `loadCardHelpers` on the window before 2026.12. */
const DASHBOARD_PANEL = 'ha-panel-lovelace';

/**
 * The loader of the dashboards' module, from the frontend's panel router (`home-assistant` > `home-assistant-main` > `partial-panel-resolver`, whose `routerOptions.routes` hold a `load` for each panel);
 * undefined outside Home Assistant or when the router has no dashboard.
 */
export function dashboardsLoader(doc: Pick<Document, 'querySelector'>): (() => Promise<unknown>) | undefined {
  const main = doc.querySelector('home-assistant')?.shadowRoot?.querySelector('home-assistant-main');
  const resolver = main?.shadowRoot?.querySelector<PanelRouter>('partial-panel-resolver');
  const route = Object.values(resolver?.routerOptions?.routes ?? {}).find(
    ({tag, load}) => tag === DASHBOARD_PANEL && typeof load === 'function',
  );
  return route?.load;
}

/**
 * The frontend's card helpers: the window's own, else a loader that has the dashboards' module loaded first (which puts them on the window) and then reads them; undefined when the page has neither.
 * The window is read when the helpers are asked for, not before, since the dashboards' module sets them later.
 */
export function cardHelpersOf(
  page: {loadCardHelpers?: () => Promise<CardHelpers>},
  loadDashboards: (() => Promise<unknown>) | undefined,
): (() => Promise<CardHelpers>) | undefined {
  if (typeof page.loadCardHelpers === 'function') return page.loadCardHelpers;
  if (!loadDashboards) return undefined;
  return async () => {
    await loadDashboards();
    if (typeof page.loadCardHelpers !== 'function')
      throw new Error('Home Assistant’s dashboards did not put their card helpers on this page');
    return page.loadCardHelpers();
  };
}

/** The browser's page, read when the mount is made. */
export function browserMapEnv(): MapEnv {
  const page = window as unknown as {loadCardHelpers?: () => Promise<CardHelpers>};
  return {
    loadCardHelpers: cardHelpersOf(page, dashboardsLoader(document)),
    registry: customElements,
    createElement: tag => document.createElement(tag),
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  };
}

/** Mounts the map in `host` once it is defined; the handle works at once, and `destroy` before the load finishes mounts nothing. */
export function mountMap(host: MapHost, options: MapOptions, env: MapEnv = browserMapEnv()): MapMount {
  let map: HaMap | null = null;
  let hass = options.hass;
  let gone = false;
  loadMap(env).then(
    () => {
      if (gone) return;
      map = env.createElement(MAP_TAG) as HaMap;
      map.hass = hass;
      map.entities = mapEntities(options.trackerId, hass);
      map.themeMode = options.dark ? 'dark' : 'light';
      map.autoFit = true;
      map.fitZones = false;
      map.zoom = MAP_ZOOM;
      map.renderPassive = !options.interactive;
      host.replaceChildren(map);
    },
    () => {
      if (gone) return;
      const note = env.createElement('p');
      note.className = 'mnote';
      note.textContent = options.failed;
      host.replaceChildren(note);
    },
  );
  return {
    update(next) {
      hass = next;
      if (map) map.hass = next;
    },
    destroy() {
      gone = true;
      map?.remove();
      map = null;
    },
  };
}
