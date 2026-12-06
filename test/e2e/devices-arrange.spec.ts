// The Devices page is a dashboard (spec 44, Dashboards 12) arranged like Home (spec 40, ticket C12): a bar over one grid, which lists every counted device by room and then by kind, each room's name a row in front of its devices; an admin edits it (Edit this
// page in Settings), a change saves `layouts.devices.<class>` and is kept as it was dragged; Reset this page takes the layout away. The test house gives every device an area, so a plug and a lock with none are added the way Home Assistant adds an entity,
// which also brings the tab. Driven as a person drives it; what is read back is the page and the system data the harness logs.
import {test, expect, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');

const pane = (house: House) => house.root().locator('#pane-devices');
const page = (house: House) => pane(house).locator('hp-dashboard-pane');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const headings = (house: House) => pane(house).locator('hp-devices-heading h2');
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);

/** the items of the page's grid, in the grid's order */
const items = (house: House) =>
  pane(house)
    .locator('#hdash-devices > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));
const keys = async (house: House) => (await items(house)).map(i => i.key);

const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
type Saved = {items: {key: string; size: string}[]; hidden: string[]};
const savedDevices = (house: House) =>
  (saves(house).at(-1)?.value as {layouts?: {devices?: Record<string, Saved | undefined>}} | undefined)?.layouts
    ?.devices?.[cls()];

/** a plug and a lock in the shed, with no area: the plug has no other home, so the tab shows */
const addShed = async (house: House) => {
  await house.setState('switch.shed_plug', {
    state: 'on',
    attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
  });
  await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
};

/** the tab as the screen offers it: the dock's button on a tablet, a tile in More on a phone, which holds four tabs */
const openDevices = async (house: House) => {
  await addShed(house);
  if (isPhone(house)) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="devices"] button').click();
  } else await house.tab('devices');
  await expect(pane(house)).toBeVisible();
  await expect(headings(house).first()).toBeVisible();
};

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const enter = async (house: House) => {
  await openDevices(house);
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(page(house)).toHaveAttribute('editing');
};

test.describe('with nothing saved', () => {
  test('the page is a grid from the start: each room’s name as a row, then its devices as small items, the no-room ones last', async ({
    house,
  }) => {
    await openDevices(house);
    const drawn = await items(house);
    const rows = drawn.filter(i => i.key.startsWith('devices.room:'));
    expect(rows.map(i => i.key)).toEqual([
      'devices.room:bedroom',
      'devices.room:garage',
      'devices.room:kitchen',
      'devices.room:living_room',
      'devices.room:office',
      'devices.room:-',
    ]);
    expect(rows.every(i => i.size === 'row')).toBe(true);
    const devices = drawn.filter(i => i.key.startsWith('device:'));
    expect(devices.every(i => i.size === 's')).toBe(true);
    // each room's name is before its devices, and the devices with no room, by kind in the table's order (the lock, the plug, the calendars, the lists), are last
    expect(drawn[0].key).toBe('devices.room:bedroom');
    expect(drawn.slice(-6).map(i => i.key)).toEqual([
      'device:lock.shed_lock',
      'device:switch.shed_plug',
      'device:calendar.family',
      'device:calendar.recycling',
      'device:todo.shopping_list',
      'device:todo.chores',
    ]);
    expect(new Set(drawn.map(i => i.key)).size).toBe(drawn.length);
    // the bar is no item, and no toolbar is up
    await expect(pane(house).locator('hp-header-bar')).toBeVisible();
    await expect(bar(house)).toBeHidden();
  });

  test('edit mode draws the controls over the same grid, and leaving without a change saves nothing', async ({
    house,
  }) => {
    await enter(house);
    expect(await keys(house)).toEqual((await items(house)).map(i => i.key));
    await expect(bar(house)).toBeVisible();
    await expect(pane(house).locator('hp-header-bar')).toBeVisible();
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(headings(house).last()).toHaveText('No room');
    expect(saves(house)).toEqual([]);
  });
});

test.describe('arranging the Devices page', () => {
  test('Move earlier saves layouts.devices, and the grid keeps the order it was given; Reset this page brings the default back', async ({
    house,
  }) => {
    await enter(house);
    const before = await keys(house);
    // the plug follows the lock in the default order: moving it earlier swaps the two
    const at = before.indexOf('device:lock.shed_lock');
    expect(before[at + 1]).toBe('device:switch.shed_plug');
    await controls(house, 'device:switch.shed_plug').locator('.menu-btn').click();
    await controls(house, 'device:switch.shed_plug').getByRole('menuitem', {name: 'Move earlier'}).click();
    const after = [...before];
    [after[at], after[at + 1]] = [after[at + 1], after[at]];
    await expect.poll(() => keys(house)).toEqual(after);
    await expect.poll(() => savedDevices(house)?.items.map(i => i.key)).toEqual(after);
    // the first change writes this page's layout and nothing else
    expect(Object.keys(saves(house).at(-1)!.value as object)).toEqual(['layouts']);

    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await keys(house)).toEqual(after);

    // Reset this page, which names the page, takes the layout away
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await bar(house).getByRole('button', {name: 'Reset this page'}).click();
    const dialog = house.root().locator('hp-dialog');
    await expect(dialog.getByRole('heading')).toHaveText("Reset Devices to the panel's layout?");
    await dialog.getByRole('button', {name: 'Reset'}).click();
    await expect.poll(() => savedDevices(house)).toBeUndefined();
    await expect.poll(() => keys(house)).toEqual(before);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(headings(house).last()).toHaveText('No room');
  });

  test('a room’s row is an item of one size, which no size handle changes, and can be taken off the page', async ({
    house,
  }) => {
    await enter(house);
    await expect(controls(house, 'devices.room:garage')).toBeAttached();
    await expect(controls(house, 'devices.room:garage').locator('.handle')).toHaveCount(0);
    await controls(house, 'devices.room:garage').locator('.badge').click();
    await expect.poll(() => keys(house)).not.toContain('devices.room:garage');
    // its devices stay: they are their own items
    expect(await keys(house)).toContain('device:cover.garage_door');
  });

  test('a device can be taken off the page and comes back from the library, which lists no room of its own first', async ({
    house,
  }) => {
    await enter(house);
    await controls(house, 'device:switch.shed_plug').locator('.badge').click();
    await expect.poll(() => keys(house)).not.toContain('device:switch.shed_plug');
    await bar(house).getByRole('button', {name: 'Add'}).click();
    const sheet = house.root().locator('hp-library-sheet');
    const heads = await sheet.locator('.grouphead').allTextContents();
    expect(heads).toContain('Devices');
    expect(heads[0]).not.toBe('Devices');
    // a room's row is the page's own, never offered to another
    await expect(sheet.locator('.arow[data-key^="devices.room:"]')).toHaveCount(0);
    await sheet.locator('.arow[data-key="device:switch.shed_plug"]').click();
    await expect.poll(() => savedDevices(house)?.items.at(-1)?.key).toBe('device:switch.shed_plug');
  });
});

test.describe('after a reload with a layout saved for the page', () => {
  const layout = {
    items: [
      {key: 'device:switch.shed_plug', size: 'w'},
      {key: 'device:lock.shed_lock', size: 's'},
      {key: 'devices.room:gone', size: 'row'}, // the row of a room that has no device now
    ],
    hidden: ['devices.room:kitchen'],
  };
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      sysdata: {home_panel: {layouts: {devices: {tablet: layout, phone: layout}}}},
    },
  });

  test('the page opens in the saved order and sizes, then the rest of the default; a room’s row taken off stays off, and a row of a room that is gone is dropped', async ({
    house,
  }) => {
    await openDevices(house);
    const drawn = await items(house);
    expect(drawn.slice(0, 2)).toEqual([
      {key: 'device:switch.shed_plug', size: 'w'},
      {key: 'device:lock.shed_lock', size: 's'},
    ]);
    expect(drawn.length).toBeGreaterThan(2);
    expect(drawn.map(i => i.key)).not.toContain('devices.room:kitchen');
    expect(drawn.map(i => i.key)).not.toContain('devices.room:gone');
    await expect(headings(house).first()).toBeVisible();
    await expect(bar(house)).toBeHidden();
  });
});

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

  // spec 41, D10: Edit this page arranges the page for themselves alone
  test('the page can be edited for themselves: Edit this page is in Settings', async ({house}) => {
    await openDevices(house);
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toHaveCount(1);
  });
});
