// loadCard: how the Radar waits for the HACS card (the owner's page said "didn't load" with the card installed). A fake registry stands in for `customElements`, and the card's script is a `data:` module that defines (or does not
// define) its element in it, so the import, the wait and the failure are the real ones.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {PanelApi} from '../../../../src/core/api.ts';
import {loadCard} from '../../../../src/features/weather/radar.ts';

const CARD = 'weather-radar-card';

/** The registry of the page: what is defined, and the promises `whenDefined` hands out. */
function registry() {
  const defined = new Set<string>();
  const waiting = new Map<string, Array<() => void>>();
  const define = (name: string) => {
    defined.add(name);
    for (const resolve of waiting.get(name) ?? []) resolve();
  };
  const fake = {
    get: (name: string) => (defined.has(name) ? {} : undefined),
    define,
    whenDefined: (name: string) =>
      defined.has(name)
        ? Promise.resolve()
        : new Promise<void>(resolve => waiting.set(name, [...(waiting.get(name) ?? []), resolve])),
  };
  return {fake, define};
}

let pageRegistry: ReturnType<typeof registry>;
let unique = 0;
beforeEach(() => {
  pageRegistry = registry();
  (globalThis as unknown as {customElements: unknown}).customElements = pageRegistry.fake;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  delete (globalThis as unknown as {customElements?: unknown}).customElements;
  vi.restoreAllMocks();
});

/** A module at a Lovelace resource URL: a `data:` URL whose path names the card's file, running `body` when it is imported. */
const resource = (body: string) =>
  `data:text/javascript,//weather-radar-card.js?${unique++}%0A${encodeURIComponent(body)}`;
const DEFINES = `globalThis.customElements.define('${CARD}', {});`;
const api = (urls: string[]) =>
  ({lovelaceResources: vi.fn(() => Promise.resolve(urls.map(url => ({url, type: 'module'}))))}) as unknown as Pick<
    PanelApi,
    'lovelaceResources'
  >;

describe('loadCard', () => {
  test('a card that is already defined is used, and nothing is loaded', async () => {
    pageRegistry.define(CARD);
    const client = api([]);
    await loadCard(client);
    expect(client.lovelaceResources).not.toHaveBeenCalled();
  });

  test('the resource’s own script is imported and the card is waited for until it is defined', async () => {
    // the script defines its element a moment after it has been imported, as a bundle that registers in a promise does
    await loadCard(api([resource(`setTimeout(() => globalThis.customElements.define('${CARD}', {}), 5);`)]), 1_000);
    expect(pageRegistry.fake.get(CARD)).toBeTruthy();
  });

  test('a script that throws after the card was defined (the dashboard loaded it too) is not a failure', async () => {
    await loadCard(api([resource(`${DEFINES} throw new Error('the name has already been used');`)]), 1_000);
    expect(pageRegistry.fake.get(CARD)).toBeTruthy();
  });

  test('a resource that cannot be imported falls back to the next, and a resource that is not the card’s is left alone', async () => {
    const broken = `data:text/javascript,//weather-radar-card.js?${unique++}%0Athrow new Error('nope')`;
    await loadCard(api(['/local/other-card.js', broken, resource(DEFINES)]), 1_000);
    expect(pageRegistry.fake.get(CARD)).toBeTruthy();
  });

  test('a card that is not installed is reported once nothing defines it: the failure note’s one case', async () => {
    await expect(loadCard(api([]), 20)).rejects.toThrow(/did not define/);
  });

  test('a script that loads and never defines the card is given its time, then reported', async () => {
    await expect(loadCard(api([resource('/* it registers nothing */')]), 20)).rejects.toThrow(/did not define/);
  });

  test('a list of resources that cannot be read is no reason to give up before HACS’s own path was tried', async () => {
    const client = {lovelaceResources: vi.fn(() => Promise.reject(new Error('admin only')))} as unknown as Pick<
      PanelApi,
      'lovelaceResources'
    >;
    await expect(loadCard(client, 20)).rejects.toThrow(/did not define/);
    expect(client.lovelaceResources).toHaveBeenCalledOnce();
  });
});
