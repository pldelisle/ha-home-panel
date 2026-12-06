// The library's Devices, Cameras and Sensors groups (spec 40, ticket C10): everything the house has can be put on Home: any device as its kind's tile, any camera, any light tile and any sensor as a figure. A device is
// drawn by its subject's own element, so a lock still asks before it unlocks; a device taken out of Home Assistant leaves every page without a hole; a pin written in the config is a default item of Home that shows once.
// Driven as a person drives it; what is read back is the page, the sheet and the calls Home Assistant got. Every spec runs with Reduce Motion, so an item leaves at once.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, PINS_CFG} from './houses';
import {addPorchCamera} from './room-camera';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const phone = () => test.info().project.name.startsWith('phone');
const cls = () => (phone() ? 'phone' : 'tablet');

const pane = (house: House) => house.root().locator('hp-home-pane');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const sheet = (house: House) => house.root().locator('hp-library-sheet');
const dialog = (house: House) => sheet(house).getByRole('dialog', {name: 'Add to this page'});
const live = (house: House) => sheet(house).locator('[role="status"][aria-live]');
const row = (house: House, key: string) => sheet(house).locator(`.arow[data-key="${key}"]`);
const item = (house: House, key: string) => house.root().locator(`#hhome > [data-key="${key}"]`);
const keys = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')!).filter(key => key !== 'heading:rooms'));

/** the Sensors are closed until they are opened: opens them, if the key is a sensor's and it is not drawn yet */
const reveal = async (house: House, key: string) => {
  if (!key.startsWith('sensor:') || (await row(house, key).count()) > 0) return;
  await sheet(house).locator('button.fold[data-group="sensors"]').click();
};

const enter = async (house: House) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
};
const openLibrary = async (house: House) => {
  await bar(house).getByRole('button', {name: 'Add'}).click();
  await expect(dialog(house)).toBeVisible();
};
const closeLibrary = async (house: House) => {
  await dialog(house).getByRole('button', {name: 'Close'}).click();
  await expect(dialog(house)).toBeHidden();
};
const done = (house: House) => house.root().getByRole('button', {name: 'Done'}).click();

/** adds each key from the library, with the sheet left open for the next, then closes it and leaves edit mode */
const addAll = async (house: House, ...added: string[]) => {
  await enter(house);
  await openLibrary(house);
  for (const key of added) {
    await reveal(house, key);
    await row(house, key).click();
    await expect(row(house, key)).toHaveJSProperty('tagName', 'DIV');
  }
  await closeLibrary(house);
  await done(house);
};

type Saved = {items: {key: string; size: string}[]; hidden: string[]} | undefined;
const saved = (house: House): Saved => {
  const writes = house.ws.filter(m => m.type === 'frontend/set_system_data');
  const last = writes.at(-1) as {value: {layouts?: {home?: Record<string, Saved>}}} | undefined;
  return last?.value.layouts?.home?.[cls()];
};

test.describe('the groups', () => {
  test('are Cards, Rooms, Devices, Scenes and Sensors for the test house, and Cameras once it has one', async ({
    house,
  }) => {
    await addPorchCamera(house, 'living_room');
    await enter(house);
    await openLibrary(house);
    const heads = (await sheet(house).locator('.grouphead').allTextContents()).map(head =>
      head
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/ ?\d+$/, ''),
    );
    expect(heads).toEqual(
      phone()
        ? ['Cards', 'Devices', 'Scenes', 'Cameras', 'Sensors']
        : ['Cards', 'Rooms', 'Devices', 'Scenes', 'Cameras', 'Sensors'],
    );
    await expect(row(house, 'camera:camera.porch')).toContainText('Porch');
    await expect(row(house, 'camera:camera.porch')).toContainText('Wide');
  });

  test('list the devices room by room, in the house’s order, the devices with no room last', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    const rooms = await sheet(house).locator('.roomhead').allTextContents();
    expect(rooms.at(-1)).toBe('No room');
    expect(rooms.slice(0, -1)).toEqual([...rooms.slice(0, -1)].sort((a, b) => a.localeCompare(b)));
    expect(rooms).toEqual(expect.arrayContaining(['Bedroom', 'Garage', 'Kitchen', 'Living room', 'Office']));
    // the front door's lock is in the living room's list, and a calendar, which has no room, is in the last
    const heading = sheet(house).locator('.roomhead', {hasText: 'Living room'});
    await expect(
      heading.locator('xpath=following-sibling::div[1]').locator('[data-key="device:lock.front_door"]'),
    ).toHaveCount(1);
    const last = sheet(house).locator('.roomhead', {hasText: 'No room'}).locator('xpath=following-sibling::div[1]');
    await expect(last.locator('[data-key="device:calendar.family"]')).toHaveCount(1);
  });

  test('draw the Sensors group only when it is opened or searched: it is closed, and holds no row, until then', async ({
    house,
  }) => {
    await enter(house);
    await openLibrary(house);
    const fold = sheet(house).getByRole('button', {name: /^Sensors/});
    // only the Sensors fold: the Devices, though as many, are listed room by room and open (a fold is named by its group and its count, so the "Devices on the network" card's row does not match)
    await expect(sheet(house).getByRole('button', {name: /^Devices \d/})).toHaveCount(0);
    await expect(row(house, 'device:lock.front_door')).toBeVisible();
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(sheet(house).locator('.arow[data-key^="sensor:"]')).toHaveCount(0);
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    const open = await sheet(house).locator('.arow[data-key^="sensor:"]').count();
    expect(open).toBeGreaterThan(24);
    // its row says the room as its line, and a sensor in no room says so
    await expect(row(house, 'sensor:sensor.office_purifier_pm2_5')).toBeVisible();
    await fold.click();
    await expect(sheet(house).locator('.arow[data-key^="sensor:"]')).toHaveCount(0);
    // a search opens it by itself: only what matches is drawn
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('house energy');
    await expect(row(house, 'sensor:sensor.house_energy')).toBeVisible();
    await expect(sheet(house).locator('.arow[data-key^="sensor:"]')).toHaveCount(1);
  });

  test('leave out the sensors that are hidden, diagnostic or configuration', async ({house}) => {
    await house.register('sensor.router_uptime', {platform: 'demo', entity_category: 'diagnostic'});
    await house.setState('sensor.router_uptime', {state: '5', attributes: {friendly_name: 'Router uptime'}});
    await house.register('sensor.old_probe', {platform: 'demo', hidden: true});
    await house.setState('sensor.old_probe', {state: '3', attributes: {friendly_name: 'Old probe'}});
    await house.setState('sensor.fresh_probe', {state: '4', attributes: {friendly_name: 'Fresh probe'}});
    await enter(house);
    await openLibrary(house);
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('probe');
    await expect(sheet(house).locator('.arow b')).toHaveText(['Fresh probe']);
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('uptime');
    await expect(sheet(house).locator('.arow')).toHaveCount(0);
  });
});

test.describe('a lock, a camera and a sensor', () => {
  const KEYS = ['device:lock.front_door', 'camera:camera.porch', 'sensor:sensor.house_energy'];

  test.beforeEach(async ({house}) => {
    await addPorchCamera(house, 'living_room');
  });

  test('are added to Home at the end, each in its default size, saved for the house and said', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await row(house, KEYS[0]).click();
    await expect(live(house)).toHaveText('Added Front door lock');
    await row(house, KEYS[1]).click();
    await expect(live(house)).toHaveText('Added Porch');
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('house energy');
    await row(house, KEYS[2]).click();
    await expect(live(house)).toHaveText('Added house energy');
    await closeLibrary(house);
    await expect.poll(async () => (await keys(house)).slice(-3)).toEqual(KEYS);
    await expect(item(house, KEYS[0])).toHaveAttribute('data-size', 's');
    await expect(item(house, KEYS[1])).toHaveAttribute('data-size', 'w');
    await expect(item(house, KEYS[2])).toHaveAttribute('data-size', 's');
    await expect
      .poll(() => saved(house)?.items.slice(-3))
      .toEqual([
        {key: KEYS[0], size: 's'},
        {key: KEYS[1], size: 'w'},
        {key: KEYS[2], size: 's'},
      ]);
  });

  test('are drawn as the tiles of their subjects, each filling its cell, when the page is left', async ({house}) => {
    await addAll(house, ...KEYS);
    const lock = item(house, KEYS[0]).locator('hp-lock-tiles hp-device-tile');
    await expect(lock.locator('.name')).toHaveText('Front door lock');
    await expect(lock.locator('.state .now')).toHaveText('Locked');
    await expect(item(house, KEYS[1]).locator('hp-camera-card .camlbl b')).toHaveText('Porch');
    const figure = item(house, KEYS[2]).locator('hp-device-tile');
    await expect(figure.locator('.name')).toHaveText('house energy');
    await expect(figure.locator('.state .now:not(.was)')).toHaveText('4,821.6 kWh');
    // the tile is the whole cell, and no heading stands over it
    for (const key of KEYS) {
      const cell = (await item(house, key).boundingBox())!;
      const tile = (await item(house, key).locator('hp-device-tile, .cam').first().boundingBox())!;
      expect(Math.abs(tile.width - cell.width), key).toBeLessThan(2);
      expect(Math.abs(tile.height - cell.height), key).toBeLessThan(2);
    }
    await expect(item(house, KEYS[0]).locator('.heading')).toBeHidden();
  });

  test('the lock asks before it unlocks, as it does on the Security tab', async ({house}) => {
    await addAll(house, KEYS[0]);
    const tap = item(house, KEYS[0]).locator('hp-device-tile button.tap');
    await tap.click();
    const ask = item(house, KEYS[0]).locator('hp-dialog[data-ask="lock"] dialog');
    await expect(ask).toBeVisible();
    await expect(ask.locator('h4')).toContainText('Front door lock');
    await house.page.waitForTimeout(300);
    expect(
      house.calls.filter(c => c.startsWith('lock.')),
      'opening the question changes nothing',
    ).toEqual([]);
    await ask.getByRole('button', {name: 'Unlock'}).click();
    await expectCall(house, /^lock\.unlock \{"entity_id":"lock\.front_door"\}$/);
  });

  test('the camera opens its sheet on a tap, as the Security card’s tile does', async ({house}) => {
    await addAll(house, KEYS[1]);
    await item(house, KEYS[1]).locator('hp-camera-card .cam').click();
    await expect(house.root().locator('hp-camera-sheet hp-sheet h2')).toHaveText('Porch');
  });

  test('take no tap while the page is edited, and the lock sends nothing', async ({house}) => {
    await addAll(house, KEYS[0]);
    await enter(house);
    await expect(item(house, KEYS[0]).locator('hp-lock-tiles')).toHaveAttribute('inert');
    expect(house.calls.filter(c => c.startsWith('lock.'))).toEqual([]);
  });

  test('have no serious or critical axe finding on the page, nor does the library with them', async ({house}) => {
    await addAll(house, ...KEYS);
    await expect(item(house, KEYS[1]).locator('hp-camera-card .camlbl b')).toHaveText('Porch');
    const serious = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.help}`);
    expect(await serious()).toEqual([]);
    await enter(house);
    await openLibrary(house);
    await expect(sheet(house).getByRole('button', {name: /^Sensors/})).toBeVisible();
    expect(await serious()).toEqual([]);
  });
});

test.describe('a light', () => {
  test('is added from the Devices group as its Lights tile, and its bulb switches the room', async ({house}) => {
    await addAll(house, 'light:kitchen');
    const light = item(house, 'light:kitchen').locator('hp-light-tile');
    await expect(light.locator('.name')).toHaveText('Kitchen');
    await light.locator('.lbulb').click();
    await expectCall(house, /^light\.turn_(on|off) /);
    expect(house.calls.some(c => c.includes('light.kitchen'))).toBe(true);
  });
});

test.describe('a device taken out of Home Assistant', () => {
  test('leaves the page without an error and without a hole, and the library no longer offers it', async ({house}) => {
    await addAll(house, 'device:lock.front_door', 'device:lock.back_door', 'sensor:sensor.house_energy');
    const before = await keys(house);
    expect(before.slice(-3)).toEqual(['device:lock.front_door', 'device:lock.back_door', 'sensor:sensor.house_energy']);
    await house.removeState('lock.front_door');
    await expect(item(house, 'device:lock.front_door')).toHaveCount(0);
    const after = await keys(house);
    expect(after).toEqual(before.filter(key => key !== 'device:lock.front_door'));
    // the items after it have moved up into its place: no cell of the page's own flow is left empty
    const cells = await house
      .root()
      .locator('#hhome > [data-key]:not([hidden])')
      .evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
    for (const height of cells) expect(height).toBeGreaterThan(20);
    await enter(house);
    await openLibrary(house);
    await expect(row(house, 'device:lock.front_door')).toHaveCount(0);
    await expect(row(house, 'device:lock.back_door')).toBeVisible();
  });

  test('comes back to the page when it comes back to the house', async ({house}) => {
    await addAll(house, 'device:lock.front_door');
    await house.removeState('lock.front_door');
    await expect(item(house, 'device:lock.front_door')).toHaveCount(0);
    await house.setState('lock.front_door', {state: 'locked', attributes: {friendly_name: 'Front door lock'}});
    await expect(item(house, 'device:lock.front_door')).toHaveCount(1);
  });
});

test.describe('a pin from the config', () => {
  test.use({houseOpts: {cfg: PINS_CFG, time: AFTERNOON}});
  const PIN = 'sensor:sensor.house_power';
  const pins = (house: House) => house.root().locator('hp-devices-home hp-pin-tiles');

  test('stays where it was on Home, under its heading, and is no item of the page', async ({house}) => {
    await house.tab('home');
    await expect(pins(house).locator('h2')).toHaveText('Pinned sensors');
    await expect(pins(house).locator('hp-device-tile')).toHaveCount(2);
    await expect(pins(house).locator('hp-device-tile[data-entity="sensor.house_power"] .name')).toHaveText('Grid');
    await expect(item(house, PIN)).toHaveCount(0);
    expect((await keys(house)).filter(key => key.startsWith('sensor:'))).toEqual([]);
  });

  test('has a check mark in the library and is no button there, so it cannot be put on the page a second time', async ({
    house,
  }) => {
    await enter(house);
    await openLibrary(house);
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('Grid');
    await expect(row(house, PIN)).toHaveJSProperty('tagName', 'DIV');
    await expect(row(house, PIN)).toContainText('Already on the page');
    await closeLibrary(house);
    await done(house);
    await expect(pins(house).locator('hp-device-tile')).toHaveCount(2);
    expect((await keys(house)).filter(key => key.startsWith('sensor:'))).toEqual([]);
  });

  test('leaves a sensor that is not pinned free to be added as an item', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('house energy');
    await row(house, 'sensor:sensor.house_energy').click();
    await closeLibrary(house);
    await done(house);
    await expect(item(house, 'sensor:sensor.house_energy')).toHaveCount(1);
    await expect(pins(house).locator('hp-device-tile')).toHaveCount(2);
  });
});
