// mountMap and loadMap: Home Assistant's map element, asked for through the frontend's card helpers and put in a container, or the line that says the map is unavailable.
// The page is a fake: a registry that defines `ha-map` when the map card is made (or never), helpers that are there or not, elements as plain objects and a clock the test runs.
import {describe, expect, test, vi} from 'vitest';
import type {PanelHass} from '../../../../src/core/hass.ts';
import {
  browserMapEnv,
  HOME_ZONE,
  loadMap,
  MAP_TAG,
  MAP_WAIT_MS,
  MAP_ZOOM,
  mapEntities,
  mountMap,
  type MapEnv,
} from '../../../../src/features/car/map.ts';

const TRACKER = 'device_tracker.fordpass_test_tracker';

interface FakeElement {
  tag: string;
  removed: boolean;
  remove(): void;
  [property: string]: unknown;
}

/** A page whose frontend defines the map when the map card is made (`defines`), or never; `helpers: false` is a page with no helpers at all. */
function page({defined = false, helpers = true, defines = true, fails = false} = {}) {
  const tags = new Set<string>(defined ? [MAP_TAG] : []);
  const waiting: (() => void)[] = [];
  const timers: (() => void)[] = [];
  const cards: object[] = [];
  const env: MapEnv = {
    loadCardHelpers: helpers
      ? () =>
          fails
            ? Promise.reject(new Error('the helpers did not load'))
            : Promise.resolve({
                createCardElement: (config: object) => {
                  cards.push(config);
                  if (defines) {
                    tags.add(MAP_TAG);
                    waiting.splice(0).forEach(resolve => resolve());
                  }
                  return {};
                },
              })
      : undefined,
    registry: {
      get: (tag: string) => (tags.has(tag) ? (class {} as unknown as CustomElementConstructor) : undefined),
      whenDefined: (tag: string) =>
        new Promise<CustomElementConstructor>(resolve => {
          const done = () => resolve(class {} as unknown as CustomElementConstructor);
          if (tags.has(tag)) done();
          else waiting.push(done);
        }),
    },
    createElement: tag => {
      const element: FakeElement = {
        tag,
        removed: false,
        remove() {
          element.removed = true;
        },
      };
      return element as unknown as HTMLElement;
    },
    setTimeout: callback => timers.push(callback),
  };
  return {env, cards, fire: () => timers.splice(0).forEach(callback => callback())};
}

/** A container that keeps what was put in it. */
const box = () => {
  const host = {children: [] as unknown[], replaceChildren: (...nodes: unknown[]) => (host.children = nodes)};
  return host;
};

const hass = (states: string[] = [TRACKER, HOME_ZONE]) =>
  ({
    states: Object.fromEntries(states.map(id => [id, {entity_id: id, state: 'home', attributes: {}}])),
  }) as unknown as PanelHass;

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('mapEntities', () => {
  test('the car’s tracker, and the home zone where the house has one', () => {
    expect(mapEntities(TRACKER, hass())).toEqual([{entity_id: TRACKER}, {entity_id: HOME_ZONE}]);
    expect(mapEntities(TRACKER, hass([TRACKER]))).toEqual([{entity_id: TRACKER}]);
    expect(mapEntities(TRACKER, null)).toEqual([{entity_id: TRACKER}]);
  });
});

describe('loadMap', () => {
  test('a map the frontend has already defined is not asked for again', async () => {
    const {env, cards} = page({defined: true});
    await loadMap(env);
    expect(cards).toEqual([]);
  });

  test('else a map card is made through the helpers, and the load waits for the element', async () => {
    const {env, cards} = page();
    await loadMap(env);
    expect(cards).toEqual([{type: 'map', entities: ['zone.home']}]);
  });

  test('a page with no helpers, helpers that fail, or a frontend that never defines the element within the wait, rejects', async () => {
    await expect(loadMap(page({helpers: false}).env)).rejects.toThrow(/card helpers/);
    await expect(loadMap(page({fails: true}).env)).rejects.toThrow('the helpers did not load');
    const never = page({defines: false});
    const load = loadMap(never.env);
    await settle();
    never.fire();
    await expect(load).rejects.toThrow(`${MAP_TAG} was not defined within ${MAP_WAIT_MS} ms`);
  });
});

describe('mountMap', () => {
  test('puts the map in the box with the car, the home zone, the theme and a still map for a tile; a new hass reaches it, and destroy removes it', async () => {
    const {env} = page();
    const host = box();
    const first = hass();
    const mount = mountMap(
      host,
      {hass: first, trackerId: TRACKER, dark: true, interactive: false, failed: 'Map unavailable'},
      env,
    );
    await settle();
    const [map] = host.children as FakeElement[];
    expect(map).toMatchObject({
      tag: MAP_TAG,
      hass: first,
      entities: [{entity_id: TRACKER}, {entity_id: HOME_ZONE}],
      themeMode: 'dark',
      autoFit: true,
      fitZones: false,
      zoom: MAP_ZOOM,
      renderPassive: true,
    });
    const next = hass();
    mount.update(next);
    expect(map.hass).toBe(next);
    mount.destroy();
    expect(map.removed).toBe(true);
  });

  test('a sheet’s map is light or dark as asked and takes a finger; a hass handed over before the load is the one it starts with', async () => {
    const {env} = page();
    const host = box();
    const mount = mountMap(host, {hass: null, trackerId: TRACKER, dark: false, interactive: true, failed: ''}, env);
    const later = hass([TRACKER]);
    mount.update(later);
    await settle();
    expect(host.children[0]).toMatchObject({themeMode: 'light', renderPassive: false, hass: later});
  });

  test('a map that does not load says so in one line', async () => {
    const {env} = page({helpers: false});
    const host = box();
    mountMap(host, {hass: hass(), trackerId: TRACKER, dark: false, interactive: false, failed: 'Map unavailable'}, env);
    await settle();
    expect(host.children).toMatchObject([{tag: 'p', className: 'mnote', textContent: 'Map unavailable'}]);
  });

  test('a mount destroyed before the load ends puts nothing in the box, loaded or failed', async () => {
    for (const env of [page().env, page({helpers: false}).env]) {
      const host = box();
      const mount = mountMap(
        host,
        {hass: hass(), trackerId: TRACKER, dark: false, interactive: false, failed: 'x'},
        env,
      );
      mount.destroy();
      await settle();
      expect(host.children).toEqual([]);
    }
  });
});

describe('browserMapEnv', () => {
  test('reads the page’s helpers, registry and clock', () => {
    const helpers = vi.fn();
    const registry = {get: vi.fn(), whenDefined: vi.fn()};
    const created = {};
    const timeout = vi.fn();
    vi.stubGlobal('window', {loadCardHelpers: helpers, setTimeout: timeout});
    vi.stubGlobal('customElements', registry);
    vi.stubGlobal('document', {createElement: vi.fn(() => created)});
    try {
      const env = browserMapEnv();
      expect(env.loadCardHelpers).toBe(helpers);
      expect(env.registry).toBe(registry);
      expect(env.createElement('ha-map')).toBe(created);
      const callback = () => undefined;
      env.setTimeout(callback, 5);
      expect(timeout).toHaveBeenCalledWith(callback, 5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
