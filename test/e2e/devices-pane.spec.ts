// The Devices tab (spec 31, B16; a dashboard since spec 44, Dashboards 12): a bar over the page grid with every counted device by room, then by kind, each room's name a row in front of its devices, with a last group for the devices with no area; the tab
// shows only while a device has no other home (a plug, a vacuum, a valve with no area), never in the bare house or the test house, whose every device has one; and `devices.hide` and `devices.show`.
// The test house has an area on every device, so the specs add a plug and a lock with none the way Home Assistant adds an entity: a state, read back from the screen.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, isPhone, tabletOnly, type House} from './fixtures';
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
const bar = (house: House) => pane(house).locator('hp-header-bar');
const headings = (house: House) => pane(house).locator('hp-devices-heading h2');

/** the page's rooms: each room's name with the devices after its row, in the grid's order */
const rooms = (house: House) =>
  pane(house)
    .locator('#hdash-devices')
    .evaluate(grid => {
      const out: {room: string; devices: string[]}[] = [];
      for (const el of grid.children) {
        const key = el.getAttribute('data-key') ?? '';
        if (key.startsWith('devices.room:')) out.push({room: (el as HTMLElement & {name: string}).name, devices: []});
        else if (key.startsWith('device:')) out.at(-1)?.devices.push(key.slice('device:'.length));
      }
      return out;
    });
const devicesOf = async (house: House, room: string) => (await rooms(house)).find(r => r.room === room)?.devices ?? [];
/** a device's tile, wherever it is on the page */
const tile = (house: House, entity: string) => pane(house).locator(`hp-device-tile[data-entity="${entity}"]`);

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

test.describe('the page', () => {
  test('has a bar named Devices with the count, and lists the rooms by name, then the devices with no room', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    await expect(headings(house)).toHaveText(['Bedroom', 'Garage', 'Kitchen', 'Living room', 'Office', 'No room']);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Devices'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText(/^\d+ devices$/);
    // one h1, the bar's: the shell's own is not in the page, and a room's name is an h2
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
  });

  test('puts each room’s devices after its row, in the kinds’ order, whichever subject also shows them', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    const kitchen = await devicesOf(house, 'Kitchen');
    expect(kitchen).toEqual(expect.arrayContaining(['vacuum.kitchen_vacuum', 'timer.kitchen_timer']));
    expect(kitchen).toContain('binary_sensor.kitchen_sink_leak');
    await expect(tile(house, 'vacuum.kitchen_vacuum')).toBeVisible();
    await expect(tile(house, 'timer.kitchen_timer')).toBeVisible();
    await expect(tile(house, 'binary_sensor.kitchen_sink_leak')).toBeVisible();
    // the kinds follow the spec's order: the vacuum comes before the timer, and the timer before the leak sensor, in one room
    expect(kitchen.indexOf('vacuum.kitchen_vacuum')).toBeLessThan(kitchen.indexOf('timer.kitchen_timer'));
    expect(kitchen.indexOf('timer.kitchen_timer')).toBeLessThan(kitchen.indexOf('binary_sensor.kitchen_sink_leak'));
    // the garage door is Security's, and is listed here too, in its room
    expect(await devicesOf(house, 'Garage')).toContain('cover.garage_door');
    await expect(tile(house, 'cover.garage_door')).toBeVisible();
    expect(await devicesOf(house, 'Living room')).toContain('alarm_control_panel.house_alarm');
    await expect(tile(house, 'alarm_control_panel.house_alarm')).toBeVisible();
  });

  test('the last group holds the devices with no area: a plug, a lock, the calendars and the lists', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    expect(await devicesOf(house, 'No room')).toEqual(
      expect.arrayContaining(['lock.shed_lock', 'switch.shed_plug', 'calendar.family', 'todo.shopping_list']),
    );
    expect((await rooms(house)).at(-1)?.room).toBe('No room');
    for (const entity of ['switch.shed_plug', 'lock.shed_lock', 'calendar.family', 'todo.shopping_list'])
      await expect(tile(house, entity)).toBeVisible();
  });

  test('a tile on the page acts as it does in its room: the plug turns off, a calendar opens the agenda', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    await tile(house, 'switch.shed_plug').locator('button.tap').click();
    await expectCall(house, /^homeassistant\.turn_off \{"entity_id":"switch\.shed_plug"\}$/);
    await tile(house, 'calendar.family').locator('button.tap').click();
    await expect(house.root().locator('hp-calendar-sheet hp-sheet')).toBeVisible();
    await expect(pane(house)).toBeVisible(); // the tab did not change
    await expect(pane(house).locator('hp-header-bar')).toBeVisible();
  });

  test('a device’s sheet over another tab leaves one h1 in the page and the Devices page behind it undrawn', async ({
    house,
  }) => {
    tabletOnly(); // a phone reaches Security through More; the sheet and the page behind it are the same
    await addShed(house);
    await house.tab('cams');
    // Security's garage door asks for the cover's sheet, which the Devices subject draws behind the tab shown
    await house
      .root()
      .locator('#pane-cams hp-cover-tiles hp-device-tile[data-entity="cover.garage_door"] button.details')
      .click();
    await expect(house.root().locator('hp-cover-sheet hp-sheet .sheet')).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(pane(house).locator('hp-header-bar')).toBeHidden();
    await expect(pane(house).locator('hp-page-grid')).toBeHidden();
  });

  test('follows the house: a plug that Home Assistant puts in a room leaves the group with no room', async ({
    house,
  }) => {
    await addShed(house);
    await house.setState('fan.shed_fan', {state: 'on', attributes: {friendly_name: 'Shed fan'}}); // keeps the tab while the plug moves
    await openDevices(house);
    expect(await devicesOf(house, 'No room')).toContain('switch.shed_plug');
    await house.register('switch.shed_plug', {platform: 'test', area_id: 'garage'});
    await expect.poll(() => devicesOf(house, 'No room')).not.toContain('switch.shed_plug');
    expect(await devicesOf(house, 'Garage')).toContain('switch.shed_plug');
    await expect(tile(house, 'switch.shed_plug')).toBeVisible();
  });

  test('follows the sensors its tiles read beside the device: the plug’s power figure moves with its power sensor', async ({
    house,
  }) => {
    await addShed(house);
    await openDevices(house);
    const plug = tile(house, 'switch.reading_lamp_plug');
    await expect(plug.locator('.state .now')).toHaveText('On · 42 W');
    await house.setState('sensor.reading_lamp_plug_power', {state: '57'});
    await expect(plug.locator('.state .now')).toHaveText('On · 57 W');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    await expect(headings(house).last()).toHaveText('No room');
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
      await expect(tile(house, 'switch.shed_plug')).toHaveCount(0);
      await expect(tile(house, 'vacuum.kitchen_vacuum')).toHaveCount(0);
      await expect(tile(house, 'vacuum.office_vacuum')).toBeVisible();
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
      expect(await devicesOf(house, 'No room')).toContain('input_boolean.guest_helper');
      await expect(tile(house, 'input_boolean.guest_helper')).toBeVisible();
      await expect(tile(house, 'input_boolean.other_helper')).toHaveCount(0);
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
      await expect(tile(house, 'input_boolean.guest_helper')).toBeVisible();
      await expect(tile(house, 'switch.charger_pause')).toHaveCount(0);
    });
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});
  test('the heading and the last group are in French', async ({house}) => {
    await addShed(house);
    await openDevices(house);
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Appareils');
    await expect(bar(house).locator('.sub')).toHaveText(/^\d+ appareils$/);
    await expect(headings(house).last()).toHaveText('Sans pièce');
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.filter(v => ['serious', 'critical'].includes(v.impact ?? '')).map(v => v.id)).toEqual([]);
  });
});
