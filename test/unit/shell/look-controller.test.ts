// LookController at the controller seam (ADR 0005): a Map-backed browser storage and the fake `hass` behind the real API client, so the person's user data is
// the fake's memory. What is read is the look the settings give and what was saved, never the controller's fields.
import type {ReactiveController} from 'lit';
import {describe, expect, test} from 'vitest';
import {createApi} from '../../../src/core/api.ts';
import {resolveConfig} from '../../../src/core/config.ts';
import type {Look} from '../../../src/core/look.ts';
import {createSettings} from '../../../src/core/settings.ts';
import {createStore} from '../../../src/core/store.ts';
import {LookController} from '../../../src/shell/look-controller.ts';
import {fakeHass} from '../fake-hass.ts';

function setup(
  options: {
    browser?: Record<string, string>;
    person?: Partial<Look> | null;
    house?: Partial<Look> | null;
    failRead?: boolean;
  } = {},
) {
  const map = new Map(Object.entries(options.browser ?? {}));
  const browser = createSettings({getItem: k => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v)});
  const hass = fakeHass({userData: options.person ? {home_panel: {look: options.person}} : {}});
  if (options.failRead) hass.replies.set('frontend/get_user_data', () => Promise.reject(new Error('offline')));
  const store = createStore({defaultTimeZone: 'UTC', resolve: resolveConfig});
  store.setHass(hass);
  const api = createApi(store);
  const controllers: ReactiveController[] = [];
  const host = {
    active: true,
    addController: (c: ReactiveController) => void controllers.push(c),
    removeController: () => {},
    requestUpdate: () => {},
    updateComplete: Promise.resolve(true),
  };
  const saved: Look[] = [];
  const look = new LookController(host, {
    browser,
    deps: () => ({api, store}),
    house: () => options.house ?? null,
    saveHouse: l => {
      saved.push(l);
      return Promise.resolve();
    },
    deviceDesign: 'apple',
  });
  // what Lit does: connect, then an update; the user data's answer is a promise, and the update after it settles
  const update = async () => {
    for (const c of controllers) c.hostConnected?.();
    await new Promise(resolve => setTimeout(resolve, 0));
    for (const c of controllers) c.hostUpdate?.();
    await new Promise(resolve => setTimeout(resolve, 0));
    for (const c of controllers) c.hostUpdate?.();
  };
  const person = () => (hass.userData.home_panel as {look?: Partial<Look>} | undefined)?.look;
  return {look, settings: look.settings, map, hass, update, person, saved};
}

describe('the first frame', () => {
  test("is the browser's copy, before the person's look is read", () => {
    const {settings} = setup({browser: {'home-panel-theme': 'dark'}, person: {theme: 'light'}});
    expect(settings.get().theme).toBe('dark');
  });
});

describe('the migration, once per browser', () => {
  test("a browser that never stored a scope gives its look to a person who has none, and the scope becomes the person's", async () => {
    const {settings, map, update, person} = setup({browser: {'home-panel-theme': 'dark', 'home-panel-glass': 'lake'}});
    await update();
    expect(person()).toEqual({theme: 'dark', glass: 'lake'});
    expect(map.get('home-panel-scope')).toBe('person');
    expect(settings.get().theme).toBe('dark');
  });

  test("a person who has a look keeps it: the browser's is dropped, and its copy becomes the person's", async () => {
    const {settings, map, update, person} = setup({
      browser: {'home-panel-theme': 'dark'},
      person: {theme: 'light', text: 'large'},
    });
    await update();
    expect(person()).toEqual({theme: 'light', text: 'large'});
    expect(settings.get()).toMatchObject({theme: 'light', text: 'large'});
    expect(map.get('home-panel-theme')).toBe('light');
    expect(map.get('home-panel-scope')).toBe('person');
  });

  test("a read that fails keeps the browser's own look, and the migration waits for a load that reads", async () => {
    const {settings, map, update} = setup({browser: {'home-panel-theme': 'dark'}, failRead: true});
    await update();
    expect(settings.get().theme).toBe('dark');
    expect(map.has('home-panel-scope')).toBe(false);
  });
});

describe('a choice', () => {
  test("follows the person: it is written to their user data and to the browser's copy", async () => {
    const {settings, map, update, person} = setup({browser: {'home-panel-scope': 'person'}, person: {theme: 'dark'}});
    await update();
    settings.set('text', 'larger');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(person()).toEqual({theme: 'dark', text: 'larger'});
    expect(map.get('home-panel-text')).toBe('larger');
  });

  test("a setting that is not the look stays the browser's", async () => {
    const {settings, update, person} = setup({browser: {'home-panel-scope': 'person'}, person: {theme: 'dark'}});
    await update();
    settings.set('tab', 'climate');
    settings.set('sleepAfter', '1');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(person()).toEqual({theme: 'dark'});
    expect(settings.get()).toMatchObject({tab: 'climate', sleepAfter: '1'});
  });

  test("Only on this screen: the look in force is copied first, then a choice is the browser's alone and wins", async () => {
    const {settings, map, update, person} = setup({browser: {'home-panel-scope': 'person'}, person: {theme: 'dark'}});
    await update();
    settings.set('scope', 'device');
    expect(settings.get().theme).toBe('dark');
    settings.set('theme', 'light');
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(settings.get().theme).toBe('light');
    expect(person()).toEqual({theme: 'dark'});
    expect(map.get('home-panel-scope')).toBe('device');
    settings.set('scope', 'person');
    expect(settings.get().theme).toBe('dark');
  });
});

describe("the house's look", () => {
  test('is the look of a person who has chosen nothing, key by key under their own', async () => {
    const {settings, update} = setup({
      browser: {'home-panel-scope': 'person'},
      person: {text: 'large'},
      house: {theme: 'dark', text: 'smaller', glass: 'meadow'},
    });
    await update();
    expect(settings.get()).toMatchObject({theme: 'dark', text: 'large', glass: 'meadow'});
  });

  test("Use the house's look drops the person's own", async () => {
    const {look, settings, update, person} = setup({
      browser: {'home-panel-scope': 'person'},
      person: {theme: 'light'},
      house: {theme: 'dark'},
    });
    await update();
    expect(look.personal()).toBe(true);
    await look.useHouse();
    expect(person()).toEqual({});
    expect(look.personal()).toBe(false);
    expect(settings.get().theme).toBe('dark');
  });

  test("an admin's save is the look in force", async () => {
    const {look, update, saved} = setup({browser: {'home-panel-scope': 'person'}, person: {theme: 'dark'}});
    await update();
    await look.saveAsHouse();
    expect(saved.at(-1)).toMatchObject({theme: 'dark', text: 'auto'});
  });
});
