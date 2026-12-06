// The Security dashboard (spec 44, Dashboards 11): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid of `<hp-security-item>`s and camera cards: a small tile for the alarm, each lock, the garage door, each leak
// sensor, each door sensor and each motion sensor, a large card for each camera, the Last motion card and, for a house with no camera, the card that adds them. A tap on a tile opens its sheet, which `<hp-security-pane>` draws: the history first (the strip of
// when it was open, wet, unlocked or armed), then the controls; a tile's quick action (the lock's and the garage door's button in the corner) stays on the tile. The test house has an alarm, a locked front door and a jammed back door, a garage door, two dry leak sensors,
// a closed front door and a hall motion sensor that sees someone, and no camera; a test that needs one adds it the way Home Assistant adds any entity.
// Driven as a person drives it; what is read back is the screen and the calls Home Assistant got. The sheets' own rules (the keypad, the latch, the question before an unlock) are in alarm.spec.ts, locks.spec.ts and covers.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const PORCH = 'camera.porch';
const ALARM = 'alarm_control_panel.house_alarm';
const ORDER = [
  `alarm:${ALARM}`,
  'lock:lock.front_door',
  'lock:lock.back_door',
  'garage:cover.garage_door',
  'leak:binary_sensor.kitchen_sink_leak',
  'leak:binary_sensor.utility_leak',
  'door:binary_sensor.front_door',
  'motion:binary_sensor.hall_motion',
  'security:cameras',
  'security:motion',
];

const page = (house: House) => house.root().locator('#pane-cams hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
// the bar's own chips, not the ones the shell slots beside them (the car, the weather)
const chips = (house: House) => bar(house).locator('.chiprow .chip');
const GRID = '#hdash-cams';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const item = (house: House, key: string) => page(house).locator(`${GRID} > [data-key="${key}"]`);
const tileOf = (house: House, key: string) => item(house, key).locator('hp-device-tile');
const tapOf = (house: House, key: string) => tileOf(house, key).locator('button.tap');
const sheetPane = (house: House) => house.root().locator('hp-security-pane');
const sheet = (house: House) => sheetPane(house).locator('hp-sheet');

// Security is a tablet's tab, and a phone's More list entry
const openSecurity = async (house: House) => {
  if (test.info().project.name.startsWith('phone')) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="cams"] button').click();
  } else await house.tab('cams');
  await expect(bar(house)).toBeVisible();
};

const addPorch = (house: House) =>
  house.setState(PORCH, {
    state: 'idle',
    attributes: {
      friendly_name: 'Porch',
      attribution: 'UniFi Protect',
      entity_picture: '/api/camera_proxy/camera.porch?token=x',
    },
  });

// the history leads each sheet: its first block holds the strip of periods, a chart of the thing over the range, and the controls come after it
const historyFirst = async (house: House, key: string, name: string) => {
  await tapOf(house, key).click();
  await expect(sheet(house)).toHaveAttribute('open', '');
  await expect(sheet(house).getByRole('heading', {name}).first()).toBeVisible();
  const first = sheet(house).locator('.inner').first();
  await expect(first.locator('.sstrip[role="img"]')).toBeVisible();
  // the range's tabs sit in the sheet's header
  await expect(sheet(house).locator('[role="tab"]')).toHaveText(['Day', 'Week']);
};

const closeAlarm = async (house: House) => {
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('hp-alarm-sheet')).toHaveCount(0);
};

const closeSheet = async (house: House) => {
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
};

const checkAxe = async (house: House) => {
  const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(
    violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
  ).toEqual([]);
};

const barChecks = async (house: House) => {
  await expect(bar(house).getByRole('heading', {level: 1, name: 'Security'})).toBeVisible();
  await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
  await expect(chips(house)).toHaveText(['All closed', 'Disarmed', 'Motion now']);
  // no range, no Arrange: the history has its own tabs, and the page is edited as every page is
  await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
  expect(await itemKeys(house)).toEqual(ORDER);
};

test.describe('on a tablet', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await openSecurity(house);
  });

  test('the bar, with its chips, and the items in the default order: the tiles, then the card that adds cameras and the Last motion card', async ({
    house,
  }) => {
    await barChecks(house);
    const sizes = await house
      .root()
      .locator(`${GRID} > [data-key]`)
      .evaluateAll(els => els.map(el => el.getAttribute('data-size')));
    expect(sizes).toEqual(['s', 's', 's', 's', 's', 's', 's', 's', 'w', 'w']);
    // what the old page drew in lists and cards is on the page's tiles, or in their sheets
    await expect(
      page(house).locator('hp-alarm-tiles, hp-lock-tiles, hp-leak-tiles, hp-cover-tiles, hp-sensor-card'),
    ).toHaveCount(0);
    await expect(sheet(house)).toHaveCount(0);
  });

  test('each tile says what it did: the state in words, the kind over the name', async ({house}) => {
    await expect(tileOf(house, `alarm:${ALARM}`).locator('.state .now')).toHaveText('Disarmed');
    await expect(tileOf(house, 'lock:lock.front_door').locator('.state .now')).toHaveText('Locked');
    await expect(tileOf(house, 'lock:lock.back_door').locator('.state .now')).toHaveText('Jammed');
    await expect(tileOf(house, 'lock:lock.back_door')).toHaveAttribute('attention', '');
    await expect(tileOf(house, 'garage:cover.garage_door').locator('.state .now')).toHaveText('Closed');
    await expect(tileOf(house, 'leak:binary_sensor.kitchen_sink_leak').locator('.state .now')).toHaveText('Dry');
    await expect(tileOf(house, 'door:binary_sensor.front_door').locator('.state .now')).toHaveText('Closed');
    await expect(tileOf(house, 'door:binary_sensor.front_door').locator('.kind')).toHaveText('Door · 1 h ago');
    await expect(tileOf(house, 'motion:binary_sensor.hall_motion').locator('.state .now')).toHaveText('Motion now');
    // the Last motion card: when it was, and which sensor
    await expect(tileOf(house, 'security:motion').locator('.name')).toHaveText('Last motion');
    await expect(tileOf(house, 'security:motion').locator('.state .now')).toHaveText('Motion now');
    await expect(tileOf(house, 'security:motion').locator('.line')).toHaveText('Hall motion');
  });

  test('the bar follows the house: a door that opens, a leak, an alarm that goes off, a sensor that goes quiet', async ({
    house,
  }) => {
    await house.setState('binary_sensor.front_door', {state: 'on'});
    await expect(chips(house).first()).toHaveText('1 door open');
    await house.setState('cover.garage_door', {state: 'open'});
    await expect(chips(house).first()).toHaveText('2 doors open');
    await house.setState('binary_sensor.kitchen_sink_leak', {state: 'on'});
    await expect(chips(house).filter({hasText: 'Water leak'})).toBeVisible();
    await house.setState(ALARM, {state: 'armed_away'});
    await expect(chips(house).filter({hasText: 'Armed away'})).toBeVisible();
    await house.setState('binary_sensor.hall_motion', {state: 'off'});
    await expect(chips(house).filter({hasText: 'Motion now'})).toHaveCount(0);
    await expect(tileOf(house, 'security:motion').locator('.state .now')).not.toHaveText('Motion now');
  });

  test('a tap on each kind of tile opens its sheet with the history first, and Escape gives the focus back to the tile', async ({
    house,
  }) => {
    await historyFirst(house, 'door:binary_sensor.front_door', 'Front door');
    await expect(sheet(house).locator('.sevents li')).toHaveCount(3);
    await closeSheet(house);
    await expect(tapOf(house, 'door:binary_sensor.front_door')).toBeFocused();
    await historyFirst(house, 'motion:binary_sensor.hall_motion', 'Hall motion');
    await closeSheet(house);
    await historyFirst(house, 'security:motion', 'Hall motion');
    await closeSheet(house);
    await historyFirst(house, 'leak:binary_sensor.kitchen_sink_leak', 'Kitchen sink leak sensor');
    await expect(sheet(house).locator('.tiles .k').first()).toHaveText('Leaks');
    await closeSheet(house);
  });

  test('the alarm’s, the locks’ and the garage door’s sheets lead with their history and keep their controls under it', async ({
    house,
  }) => {
    // an alarm: its modes
    await tapOf(house, `alarm:${ALARM}`).click();
    const alarm = house.root().locator('hp-alarm-sheet');
    await expect(alarm.locator('.sstrip[role="img"]')).toBeVisible();
    await expect(alarm.locator('.tiles .k').first()).toHaveText('Times armed');
    await expect(alarm.locator('[data-action]')).toHaveText(['Arm home', 'Arm away', 'Arm night', 'Disarm']);
    await closeAlarm(house);
    // a lock: its actions and its battery
    await tapOf(house, 'lock:lock.front_door').click();
    const lock = house.root().locator('hp-lock-sheet');
    await expect(lock.locator('.sstrip[role="img"]')).toBeVisible();
    await expect(lock.locator('.tiles .k').first()).toHaveText('Times unlocked');
    await expect(lock.locator('[data-action="open"]')).toHaveText('Open the latch');
    await expect(lock.locator('.dnote')).toHaveText('Battery 85%');
    await house.page.keyboard.press('Escape');
    await expect(lock).toHaveCount(0);
    // the garage door: Open, Stop and Close
    await tapOf(house, 'garage:cover.garage_door').click();
    const garage = house.root().locator('hp-cover-sheet');
    await expect(garage.locator('.sstrip[role="img"]')).toBeVisible();
    await expect(garage.locator('.tiles .k').first()).toHaveText('Times opened');
    await expect(garage.locator('[data-action]')).toHaveText(['Open', 'Stop', 'Close']);
    await house.page.keyboard.press('Escape');
    await expect(garage).toHaveCount(0);
  });

  test('a lock’s corner button locks a jammed lock at once and asks before it unlocks one that is locked; neither opens the sheet', async ({
    house,
  }) => {
    await item(house, 'lock:lock.back_door').getByRole('button', {name: 'Lock Back door lock'}).click();
    await expectCall(house, /^lock\.lock \{"entity_id":"lock\.back_door"\}$/);
    const question = item(house, 'lock:lock.front_door').locator('hp-dialog[data-ask="lock"] dialog');
    await item(house, 'lock:lock.front_door').getByRole('button', {name: 'Unlock Front door lock'}).click();
    await expect(question).toBeVisible();
    await house.page.waitForTimeout(300);
    expect(house.calls.filter(c => c.includes('lock.unlock'))).toEqual([]);
    await question.getByRole('button', {name: 'Unlock'}).click();
    await expectCall(house, /^lock\.unlock \{"entity_id":"lock\.front_door"\}$/);
    await expect(house.root().locator('hp-lock-sheet')).toHaveCount(0);
  });

  test('a garage door’s corner button asks before it opens; Cancel sends nothing', async ({house}) => {
    const button = item(house, 'garage:cover.garage_door').getByRole('button', {name: 'Open Garage door'});
    const question = item(house, 'garage:cover.garage_door').locator('hp-dialog[data-ask="cover"] dialog');
    await button.click();
    await expect(question).toBeVisible();
    await question.getByRole('button', {name: 'Cancel'}).click();
    await expect(question).toBeHidden();
    expect(house.calls.filter(c => c.startsWith('cover.'))).toEqual([]);
    await button.click();
    await question.getByRole('button', {name: 'Open'}).click();
    await expectCall(house, /^cover\.open_cover \{"entity_id":"cover\.garage_door"\}$/);
  });

  test('a house with no camera has the card that adds them, with its link; a camera replaces it with a large card', async ({
    house,
  }) => {
    const card = item(house, 'security:cameras');
    await expect(card.locator('.camempty b')).toHaveText('No cameras yet');
    const link = card.getByRole('link', {name: 'Add UniFi Protect'});
    await expect(link).toHaveAttribute('href', '/config/integrations/dashboard/add?domain=unifiprotect');
    await expect(link).toHaveAttribute('target', '_top');
    await addPorch(house);
    await expect(item(house, 'security:cameras')).toHaveCount(0);
    await expect(item(house, 'camera:camera.porch')).toHaveAttribute('data-size', 'l');
    // the cameras come after the tiles, and the Last motion card after them
    expect((await itemKeys(house)).slice(-2)).toEqual(['camera:camera.porch', 'security:motion']);
  });

  test('a camera card opens the live view, and Escape gives the focus back', async ({house}) => {
    await addPorch(house);
    await house.setState(PORCH, {attributes: {access_token: 'tok'}});
    const open = item(house, 'camera:camera.porch').getByRole('button', {name: /^Porch/});
    await open.click();
    const cam = house.root().locator('hp-camera-sheet');
    await expect(cam.locator('hp-sheet h2')).toHaveText('Porch');
    await expect(cam.locator('.camlive img')).toHaveAttribute('src', '/api/camera_proxy_stream/camera.porch?token=tok');
    await house.page.keyboard.press('Escape');
    await expect(cam).toHaveCount(0);
    await expect(open).toBeFocused();
  });

  test('a camera that moves changes nothing of the bar, the order or the Last motion card (the household’s rule)', async ({
    house,
  }) => {
    await house.setState('binary_sensor.hall_motion', {state: 'off'});
    await addPorch(house);
    const before = await chips(house).allTextContents();
    await house.register('binary_sensor.porch_motion', {platform: 'unifiprotect', device_id: 'porch'});
    await house.setState('binary_sensor.porch_motion', {state: 'on', attributes: {device_class: 'motion'}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await chips(house).allTextContents()).toEqual(before);
    expect(before).not.toContain('Motion now');
  });

  test('has no serious or critical accessibility finding: the bar, the tiles and the cards', async ({house}) => {
    await addPorch(house);
    await expect(item(house, 'camera:camera.porch')).toBeVisible();
    await checkAxe(house);
  });

  test('has no serious or critical finding with a sheet open', async ({house}) => {
    await historyFirst(house, 'door:binary_sensor.front_door', 'Front door');
    await expect(sheet(house).locator('.sevents li')).toHaveCount(3);
    await checkAxe(house);
  });
});

test.describe('on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await openSecurity(house);
  });

  test('the bar and the items, in the default order, in two columns', async ({house}) => {
    await barChecks(house);
    await expect(sheet(house)).toHaveCount(0);
    // two columns: the tiles beside each other, the wide cards across
    const a = (await item(house, `alarm:${ALARM}`).boundingBox())!;
    const b = (await item(house, 'lock:lock.front_door').boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(4);
    expect(b.x).toBeGreaterThan(a.x + a.width - 4);
    const wide = (await item(house, 'security:motion').boundingBox())!;
    expect(wide.width).toBeGreaterThan(a.width * 1.8);
  });

  test('a tap on each kind of tile opens its sheet with the history first', async ({house}) => {
    await historyFirst(house, 'door:binary_sensor.front_door', 'Front door');
    await closeSheet(house);
    await historyFirst(house, 'leak:binary_sensor.utility_leak', 'Utility room leak sensor');
    await closeSheet(house);
    await tapOf(house, 'lock:lock.front_door').click();
    await expect(house.root().locator('hp-lock-sheet .sstrip[role="img"]')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await tapOf(house, `alarm:${ALARM}`).click();
    await expect(house.root().locator('hp-alarm-sheet .sstrip[role="img"]')).toBeVisible();
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await checkAxe(house);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('the bar, the tiles and the sheets speak French', async ({house}) => {
    await openSecurity(house);
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Sécurité');
    await expect(chips(house).first()).toHaveText('Tout est fermé');
    await expect(tileOf(house, 'security:motion').locator('.name')).toHaveText('Dernier mouvement');
    await tapOf(house, 'lock:lock.front_door').click();
    await expect(house.root().locator('hp-lock-sheet .tiles .k').first()).toHaveText('Déverrouillages');
  });
});

test.describe('arranged', () => {
  const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');
  /** the last write of the house's system data the panel sent */
  const lastSave = (house: House) =>
    house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as
      | {value: {layouts?: Record<string, Record<string, {items: {key: string; size: string}[]; hidden: string[]}>>}}
      | undefined;

  test('edit mode moves an item and saves the layout under the page’s key, without a command to the house', async ({
    house,
  }) => {
    await openSecurity(house);
    const before = await itemKeys(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    const box = house.root().locator(`#pane-cams hp-item-controls .box[data-key="lock:lock.front_door"]`);
    await box.locator('.menu-btn').click();
    await box.getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => lastSave(house)?.value.layouts?.cams?.[cls()]?.items.map(i => i.key)).toBeTruthy();
    const saved = lastSave(house)!.value.layouts!.cams[cls()].items.map(i => i.key);
    expect(saved).not.toEqual(before);
    expect(saved).toHaveLength(before.length);
    expect(await itemKeys(house)).toEqual(saved);
    expect(house.calls, 'arranging sends nothing to the house').toEqual([]);
  });
});
