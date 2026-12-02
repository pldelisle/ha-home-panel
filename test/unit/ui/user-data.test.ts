// UserDataController at the controller seam (ADR 0005): the fake `hass` behind the real API client, so the person's user data is the fake's memory;
// the shared body's every rule is tested once through SystemDataController (system-data.test.ts), and here what the user data's port adds.
import {describe, expect, test, vi} from 'vitest';
import {createApi} from '../../../src/core/api.ts';
import {resolveConfig} from '../../../src/core/config.ts';
import {createStore} from '../../../src/core/store.ts';
import {USER_DATA_KEY} from '../../../src/core/system-data.ts';
import {UserDataController} from '../../../src/ui/controllers/user-data.ts';
import {fakeHass} from '../fake-hass.ts';

function setup(userData: Record<string, unknown> = {}) {
  const hass = fakeHass({userData});
  const store = createStore({defaultTimeZone: 'UTC', resolve: resolveConfig});
  store.setHass(hass);
  const api = createApi(store);
  const host = {
    active: true,
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const controller = new UserDataController(host, () => ({api, store}), USER_DATA_KEY);
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  return {hass, host, controller, settle};
}

describe('UserDataController', () => {
  test("reads the person's value on connect, parsed: a bad key of the look is absent, an unknown key kept", async () => {
    const {hass, host, controller, settle} = setup({
      home_panel: {look: {theme: 'dark', text: 'huge'}, later: 1},
    });
    expect(host.addController).toHaveBeenCalledWith(controller);
    expect(controller.settled).toBe(false);
    controller.hostConnected();
    await settle();
    expect(hass.calls.ws).toEqual([{type: 'frontend/get_user_data', key: 'home_panel'}]);
    expect(controller.settled).toBe(true);
    expect(controller.value).toEqual({look: {theme: 'dark', text: 'huge'}, later: 1});
    expect(controller.parsed).toEqual({look: {theme: 'dark'}, later: 1});
  });

  test('a person with nothing saved reads as an empty value', async () => {
    const {controller, settle} = setup();
    controller.hostConnected();
    await settle();
    expect(controller.value).toBeNull();
    expect(controller.parsed).toEqual({});
  });

  test('a save is shown at once and written merged into the fresh value, keeping what this screen never read', async () => {
    const {hass, controller, settle} = setup({home_panel: {look: {theme: 'dark'}}});
    controller.hostConnected();
    await settle();
    hass.userData.home_panel = {look: {theme: 'light'}, layouts: {}};
    const saving = controller.set(fresh => ({look: {...fresh?.look, text: 'large'}}));
    expect(controller.value).toEqual({look: {theme: 'dark', text: 'large'}});
    await saving;
    expect(hass.calls.ws.at(-1)).toEqual({
      type: 'frontend/set_user_data',
      key: 'home_panel',
      value: {look: {theme: 'light', text: 'large'}, layouts: {}},
    });
    expect(hass.userData.home_panel).toEqual({look: {theme: 'light', text: 'large'}, layouts: {}});
    expect(controller.value).toEqual(hass.userData.home_panel);
  });

  test('a refused save puts the old value back and rejects with the reason', async () => {
    const {hass, controller, settle} = setup({home_panel: {look: {theme: 'dark'}}});
    controller.hostConnected();
    await settle();
    hass.replies.set('frontend/set_user_data', () => Promise.reject(new Error('refused')));
    await expect(controller.set({look: {theme: 'light'}})).rejects.toThrow('refused');
    expect(controller.value).toEqual({look: {theme: 'dark'}});
    expect(hass.userData.home_panel).toEqual({look: {theme: 'dark'}});
  });
});
