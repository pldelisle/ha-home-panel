// The Devices tab (spec 31, B16): every counted device by room, then by kind, with a last group for the devices with no area; the tab shows only while a device has
// no other home (a plug, a vacuum, a valve with no area), never in the bare house or the test house, whose every device has one; and `devices.hide` and `devices.show`.
// The test house has an area on every device, so the specs add a plug and a lock with none the way Home Assistant adds an entity: a state, read back from the screen.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

/** a plug and a lock in the shed, with no area: the plug has no other home, the lock is Security's too */
const addShed = async (house: House) => {
  await house.setState('switch.shed_plug', {
    state: 'on',
    attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
  });
  await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
};

const tabButton = (house: House) => house.root().locator('[data-tab="devices"]:visible');
const pane = (house: House) => house.root().locator('#pane-devices');
const headings = (house: House) => pane(house).locator('hp-devices-pane section.room h2');
const group = (house: House, name: string) =>
  pane(house).locator('hp-devices-pane section.room', {has: house.page.getByRole('heading', {name, exact: true})});

/** the tab as the screen offers it: the dock's button on a tablet, a tile in More on a phone, which holds four tabs */
const openDevices = async (house: House) => {
  if (isPhone(house)) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="devices"] button').click();
  } else await house.tab('devices');
  await expect(pane(house)).toBeVisible();
};

/** whether the screen offers the tab at all */
const offersDevices = async (house: House): Promise<boolean> => {
  if (!isPhone(house)) return (await tabButton(house).count()) > 0;
  await house.root().locator('#moretab').click();
  const offered = (await house.root().locator('#morelist hp-stat-tile[key="devices"]').count()) > 0;
  await house.page.keyboard.press('Escape');
  return offered;
};

test.describe('the entry in the navigation', () => {
  test('the test house, whose every device has an area, has no Devices tab', async ({house}) => {
    expect(await offersDevices(house)).toBe(false);
  });

  test.describe('the bare house', () => {
    test.use({houseOpts: {house: 'bare', time: AFTERNOON, frozen: true}});
    test('has none', async ({house}) => {
      expect(await offersDevices(house)).toBe(false);
    });
  });

  test('a plug with no area brings the tab, and keeps it while it is unreachable', async ({house}) => {
    await house.setState('switch.shed_plug', {state: 'on', attributes: {friendly_name: 'Shed plug'}});
    expect(await offersDevices(house)).toBe(true);
    await house.setState('switch.shed_plug', {state: 'unavailable'});
    expect(await offersDevices(house)).toBe(true); // an unreachable plug is still a device
  });

  test('a lock with no area does not: it shows in Security', async ({house}) => {
    await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
    expect(await offersDevices(house)).toBe(false);
  });
});

test.describe('the pane', () => {
  test('lists the rooms by name, then the devices with no room', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    await expect(headings(house)).toHaveText(['Bedroom', 'Garage', 'Kitchen', 'Living room', 'Office', 'No room']);
    await expect(pane(house).locator('hp-pane-header')).toContainText('Devices');
  });

  test('puts each room’s devices under their kind, whichever subject also shows them', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    const kitchen = group(house, 'Kitchen');
    await expect(kitchen.locator('hp-vacuum-tiles hp-device-tile[data-entity="vacuum.kitchen_vacuum"]')).toBeVisible();
    await expect(kitchen.locator('hp-timer-tiles hp-device-tile[data-entity="timer.kitchen_timer"]')).toBeVisible();
    await expect(
      kitchen.locator('hp-leak-tiles hp-device-tile[data-entity="binary_sensor.kitchen_sink_leak"]'),
    ).toBeVisible();
    // the garage door is Security's, and is listed here too, under its own heading
    await expect(group(house, 'Garage').locator('hp-cover-tiles h3')).toContainText('Garage doors and gates');
    await expect(group(house, 'Living room').locator('hp-alarm-tiles hp-device-tile')).toBeVisible();
    // the kinds follow the spec's order: the plugs come before the vacuum, and the vacuum before the timer, in one room
    const kinds = await kitchen.evaluate(section =>
      [...section.children].filter(el => el.localName.startsWith('hp-')).map(el => el.localName),
    );
    expect(kinds.indexOf('hp-vacuum-tiles')).toBeLessThan(kinds.indexOf('hp-timer-tiles'));
    expect(kinds.indexOf('hp-timer-tiles')).toBeLessThan(kinds.indexOf('hp-leak-tiles'));
  });

  test('the last group holds the devices with no area: a plug, a lock, the calendars and the lists', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    const none = group(house, 'No room');
    await expect(none.locator('hp-switch-tiles hp-device-tile[data-entity="switch.shed_plug"]')).toBeVisible();
    await expect(none.locator('hp-lock-tiles hp-device-tile[data-entity="lock.shed_lock"]')).toBeVisible();
    await expect(none.locator('hp-listed-tiles hp-device-tile[data-entity="calendar.family"]')).toBeVisible();
    await expect(none.locator('hp-listed-tiles hp-device-tile[data-entity="todo.shopping_list"]')).toBeVisible();
    await expect(none.locator('hp-listed-tiles h3')).toContainText(['Calendars', 'To-do lists']);
  });

  test('a tile in the pane acts as it does in its room: the plug turns off, a calendar opens the agenda', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    const none = group(house, 'No room');
    await none.locator('hp-switch-tiles hp-device-tile[data-entity="switch.shed_plug"] button.tap').click();
    await expectCall(house, /^homeassistant\.turn_off \{"entity_id":"switch\.shed_plug"\}$/);
    await none.locator('hp-listed-tiles hp-device-tile[data-entity="calendar.family"] button.tap').click();
    await expect(house.root().locator('hp-calendar-sheet hp-sheet')).toBeVisible();
    await expect(pane(house)).toBeVisible(); // the tab did not change
  });

  test('follows the house: a plug that Home Assistant puts in a room leaves the group with no room', async ({
    house,
  }) => {
    await addShed(house);
    await house.setState('fan.shed_fan', {state: 'on', attributes: {friendly_name: 'Shed fan'}}); // keeps the tab while the plug moves
    await openDevices(house);
    await expect(group(house, 'No room').locator('hp-switch-tiles hp-device-tile')).toHaveCount(1);
    await house.register('switch.shed_plug', {platform: 'test', area_id: 'garage'});
    await expect(group(house, 'No room').locator('hp-switch-tiles')).toHaveCount(0);
    await expect(
      group(house, 'Garage').locator('hp-switch-tiles hp-device-tile[data-entity="switch.shed_plug"]'),
    ).toBeVisible();
  });

  test('follows the sensors its tiles read beside the device: the plug’s power figure moves with its power sensor', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    const plug = group(house, 'Living room').locator('hp-device-tile[data-entity="switch.reading_lamp_plug"]');
    await expect(plug.locator('.state .now')).toHaveText('On · 42 W');
    await house.setState('sensor.reading_lamp_plug_power', {state: '57'});
    await expect(plug.locator('.state .now')).toHaveText('On · 57 W');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    await expect(group(house, 'No room')).toBeVisible();
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? '')).map(v => v.id)).toEqual([]);
  });
});

test.describe('devices.hide and devices.show', () => {
  test.describe('hide, with an id and a glob', () => {
    test.use({
      houseOpts: {
        cfg: {...FULL_CFG, devices: {hide: ['switch.shed_*', 'vacuum.kitchen_vacuum']}},
        time: AFTERNOON,
        frozen: true,
      },
    });
    test('leave a device out of its room, the pane and the tab', async ({house}) => {
      await addShed(house);
      expect(await offersDevices(house)).toBe(false); // the plug was the only device with no other home
      await house.setState('fan.shed_fan', {state: 'on', attributes: {friendly_name: 'Shed fan'}});
      await openDevices(house);
      await expect(pane(house).locator('hp-switch-tiles hp-device-tile[data-entity="switch.shed_plug"]')).toHaveCount(
        0,
      );
      await expect(
        pane(house).locator('hp-vacuum-tiles hp-device-tile[data-entity="vacuum.kitchen_vacuum"]'),
      ).toHaveCount(0);
      await expect(
        pane(house).locator('hp-vacuum-tiles hp-device-tile[data-entity="vacuum.office_vacuum"]'),
      ).toBeVisible();
    });
  });

  test.describe('show', () => {
    test.use({
      houseOpts: {cfg: {...FULL_CFG, devices: {show: ['input_boolean.guest_helper']}}, time: AFTERNOON, frozen: true},
    });
    test('brings in a helper with no area, which the default rule leaves out, and with it the tab', async ({house}) => {
      expect(await offersDevices(house)).toBe(false);
      await house.setState('input_boolean.guest_helper', {state: 'off', attributes: {friendly_name: 'Guest helper'}});
      await house.setState('input_boolean.other_helper', {state: 'off', attributes: {friendly_name: 'Other helper'}});
      await openDevices(house);
      const none = group(house, 'No room');
      await expect(
        none.locator('hp-switch-tiles hp-device-tile[data-entity="input_boolean.guest_helper"]'),
      ).toBeVisible();
      await expect(
        none.locator('hp-switch-tiles hp-device-tile[data-entity="input_boolean.other_helper"]'),
      ).toHaveCount(0);
    });
  });

  test.describe('show wins over hide, and never over what another subject shows', () => {
    test.use({
      houseOpts: {
        cfg: {
          ...FULL_CFG,
          devices: {hide: ['input_boolean.*'], show: ['input_boolean.guest_helper', 'switch.charger_pause']},
        },
        time: AFTERNOON,
        frozen: true,
      },
    });
    test('the helper is listed, the charger’s switch is not', async ({house}) => {
      await house.setState('input_boolean.guest_helper', {state: 'off', attributes: {friendly_name: 'Guest helper'}});
      await openDevices(house);
      await expect(pane(house).locator('hp-device-tile[data-entity="input_boolean.guest_helper"]')).toBeVisible();
      await expect(pane(house).locator('hp-device-tile[data-entity="switch.charger_pause"]')).toHaveCount(0);
    });
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});
  test('the heading and the last group are in French', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    await expect(pane(house).locator('hp-pane-header')).toContainText('Appareils');
    await expect(headings(house).last()).toHaveText('Sans pièce');
    await expect(group(house, 'Sans pièce').locator('hp-listed-tiles h3')).toContainText([
      'Calendriers',
      'Listes de tâches',
    ]);
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? '')).map(v => v.id)).toEqual([]);
  });
});
