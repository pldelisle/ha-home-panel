// The Devices pane is arranged like Home (spec 40, ticket C12): with nothing saved it lists every counted device by room and then by kind, under a heading for each room; an admin edits it (Edit this page in Settings),
// the devices become small items of one grid in that same order, a change saves `layouts.devices.<class>`, and a saved layout draws one grid with no room headings, in the saved order; Reset this page brings the headings back.
// The test house gives every device an area, so a plug and a lock with none are added the way Home Assistant adds an entity, which also brings the tab. Driven as a person drives it; what is read back is the page and the system data the harness logs.
import {test, expect, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

const pane = (house: House) => house.root().locator('#pane-devices');
const page = (house: House) => house.root().locator('hp-subject-page');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const headings = (house: House) => pane(house).locator('hp-devices-pane section.room h2');
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);

/** the items of the page's grid, in the grid's order */
const items = (house: House) =>
  pane(house)
    .locator('#hsubject-devices > [data-key]:not([hidden])')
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
  test('the pane lists the devices by room under a heading each, and has no grid', async ({house}) => {
    await openDevices(house);
    expect(await headings(house).allTextContents()).toContain('No room');
    await expect(pane(house).locator('#hsubject-devices')).toHaveCount(0);
    await expect(bar(house)).toBeHidden();
  });

  test('edit mode draws every counted device as a small item of one grid, by room and then by kind, the no-room ones last', async ({
    house,
  }) => {
    await enter(house);
    const drawn = await items(house);
    expect(drawn.every(i => i.size === 's' && i.key.startsWith('device:'))).toBe(true);
    // the same devices the sections listed, once each, the devices of no room last, by kind in the table's order (the lock, the plug, the calendars, the lists)
    expect(drawn.slice(-6).map(i => i.key)).toEqual([
      'device:lock.shed_lock',
      'device:switch.shed_plug',
      'device:calendar.family',
      'device:calendar.recycling',
      'device:todo.shopping_list',
      'device:todo.chores',
    ]);
    expect(new Set(drawn.map(i => i.key)).size).toBe(drawn.length);
    await expect(headings(house)).toHaveCount(0);
    // the header (the gear, the title, the count) is not an item
    await expect(pane(house).locator('hp-pane-header')).toBeVisible();
    // leaving without a change saves nothing and the rooms are back
    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await headings(house).allTextContents()).toContain('No room');
    expect(saves(house)).toEqual([]);
  });
});

test.describe('arranging the Devices pane', () => {
  test('Move earlier saves layouts.devices, Done leaves one grid with no room headings, and Reset brings them back', async ({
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
    await expect(headings(house)).toHaveCount(0);
    expect(await keys(house)).toEqual(after);

    // Reset this page, which names the page, takes the layout away; the rooms return when edit mode ends
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await bar(house).getByRole('button', {name: 'Reset this page'}).click();
    const dialog = house.root().locator('hp-dialog');
    await expect(dialog.getByRole('heading')).toHaveText("Reset Devices to the panel's layout?");
    await dialog.getByRole('button', {name: 'Reset'}).click();
    await expect.poll(() => savedDevices(house)).toBeUndefined();
    await expect.poll(() => keys(house)).toEqual(before);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await headings(house).allTextContents()).toContain('No room');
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
    await sheet.locator('.arow[data-key="device:switch.shed_plug"]').click();
    await expect.poll(() => savedDevices(house)?.items.at(-1)?.key).toBe('device:switch.shed_plug');
  });
});

test.describe('after a reload with a layout saved for the page', () => {
  const layout = {
    items: [
      {key: 'device:switch.shed_plug', size: 'w'},
      {key: 'device:lock.shed_lock', size: 's'},
    ],
    hidden: [],
  };
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      sysdata: {home_panel: {layouts: {devices: {tablet: layout, phone: layout}}}},
    },
  });

  test('the pane opens as one grid in the saved order and sizes, the other devices after, and no room headings', async ({
    house,
  }) => {
    await openDevicesGrid(house);
    const drawn = await items(house);
    expect(drawn.slice(0, 2)).toEqual([
      {key: 'device:switch.shed_plug', size: 'w'},
      {key: 'device:lock.shed_lock', size: 's'},
    ]);
    expect(drawn.length).toBeGreaterThan(2);
    await expect(headings(house)).toHaveCount(0);
    await expect(bar(house)).toBeHidden();
  });
});

/** as `openDevices`, for a page that opens as a grid: there are no room headings to wait for */
async function openDevicesGrid(house: House) {
  await addShed(house);
  if (isPhone(house)) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="devices"] button').click();
  } else await house.tab('devices');
  await expect(pane(house).locator('#hsubject-devices > [data-key]').first()).toBeVisible();
}

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

  test('the pane cannot be edited: no Edit this page in Settings', async ({house}) => {
    await openDevices(house);
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
  });
});
