// The Lights dashboard is arranged by the shell, as Home is (spec 44, spec 40 ticket C11): an admin enters edit mode (a hold of 800 ms, a right click, or "Edit this page"), the items wear their controls, a drag, an arrow key or the menu moves one,
// a tile takes a size, and every change is saved for the house under `layouts.lights.<class>`; `light_order` is read as the order until one is saved and is never written. What the shell does for every page (the hold, the drag, the keys) its own specs
// cover; here is what the Lights page makes of it: the keys of its items (a room's `light:` tile, a lamp's `lamp:`, the cards), the sizes they offer, the saved order, and a household that is not an admin.
// Driven as a person drives it; what is read back is the page and the system data the harness logs.
import {test, expect, type House} from './fixtures';
import {FULL_CFG, LINK_CFG} from './houses';
import {editLights, itemKeys, tileNames} from './lights';

const phoneOnly = () => test.skip(test.info().project.name === 'tablet', 'phone layout');
/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

const page = (house: House) => house.root().locator('#pane-lights hp-dashboard-pane');
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const item = (house: House, key: string) => house.root().locator(`#hdash-lights > [data-key="${key}"]`);
const sizes = (house: House) =>
  house
    .root()
    .locator('#hdash-lights > [data-key]')
    .evaluateAll(els => els.map(el => `${el.getAttribute('data-key')}:${el.getAttribute('data-size')}`));
/** the last write of the house's system data the panel sent */
const lastSave = (house: House) =>
  house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as
    | {
        value: {
          light_order?: string[];
          light_links?: string[][];
          layouts?: {lights?: Record<string, {items: {key: string; size: string}[]; hidden: string[]}>};
        };
      }
    | undefined;
const savedItems = (house: House) =>
  lastSave(house)?.value.layouts?.lights?.[cls()]?.items.map(i => `${i.key}:${i.size}`);
const controls = (house: House, key: string) =>
  house.root().locator(`#pane-lights hp-item-controls .box[data-key="${key}"]`);

test.describe('as an admin', () => {
  // the clock is faked so the test can let a stray service call show up before it ends, without waiting in real time
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

  test('the bar has no Arrange and no Reset order: the page is edited by a hold, a right click or the Settings popup', async ({
    house,
  }) => {
    await house.tab('lights');
    await expect(house.root().locator('#pane-lights #ledbar')).toHaveCount(0);
    await expect(
      house
        .root()
        .locator('#pane-lights')
        .getByRole('button', {name: /Arrange|Reset order/}),
    ).toHaveCount(0);
  });

  test('the Settings popup offers Edit this page on Lights and enters; Done leaves and the items stop wearing controls', async ({
    house,
  }) => {
    await editLights(house);
    // the toolbar of edit mode is up, and each item wears one overlay of controls
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
    await expect(house.root().locator('#pane-lights hp-item-controls')).toHaveCount(1);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(page(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator('#pane-lights hp-item-controls')).toHaveCount(0);
    await expect(live(house)).toHaveText('Done');
  });

  test('leaving for another tab ends edit mode, and Home is not edited by it', async ({house}) => {
    await editLights(house);
    await house.tab('home');
    await expect(page(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator('hp-home-pane')).not.toHaveAttribute('editing');
    await house.tab('lights');
    await expect(page(house)).not.toHaveAttribute('editing');
  });

  test('in edit mode the items take no tap and arranging switches or dims nothing; the menu moves a room a place later and saves layouts.lights', async ({
    house,
  }) => {
    await editLights(house);
    await expect(item(house, 'light:office')).toHaveAttribute('aria-label', 'Office lights');
    const before = await itemKeys(house);
    await controls(house, 'light:kitchen').locator('.menu-btn').click();
    await controls(house, 'light:kitchen').getByRole('menuitem', {name: 'Move later'}).click();
    // the kitchen's tile moves past its first lamp: the layout is the page's items in order, each with its size
    await expect.poll(() => savedItems(house)).toBeTruthy();
    const saved = savedItems(house)!;
    expect(saved.map(s => s.split(':').slice(0, -1).join(':'))).not.toEqual(before);
    expect(saved.length).toBe(before.length);
    // the first change writes the layout and nothing else: there was no light_order, and none is made
    const save = lastSave(house)!;
    expect(save).toMatchObject({type: 'frontend/set_system_data', key: 'home_panel'});
    expect(Object.keys(save.value)).toEqual(['layouts']);
    expect(await itemKeys(house)).toEqual(saved.map(s => s.split(':').slice(0, -1).join(':')));
    await house.root().getByRole('button', {name: 'Done'}).click();
    await house.clock.runFor(1_100);
    expect(
      house.calls.filter(c => /^light\./.test(c)),
      'arranging switches or dims nothing',
    ).toEqual([]);
    await expect(house.root().locator('#sh-light')).toBeHidden();
  });

  test('a room’s tile is small, wide or large, a lamp’s small or wide, and the size is saved for this screen and said', async ({
    house,
  }) => {
    await editLights(house);
    // each room's group tile is large on the page, a lamp small
    expect(await sizes(house)).toEqual([
      'light:kitchen:l',
      'lamp:light.kitchen_island:s',
      'lamp:light.kitchen_sink:s',
      'light:living_room:l',
      'light:office:l',
      'lights:al:w',
      'card:scenes:row',
    ]);
    await controls(house, 'light:office').locator('.menu-btn').click();
    const list = controls(house, 'light:office').getByRole('menu');
    await expect(list.getByRole('menuitemradio')).toHaveText(['Small', 'Wide', 'Large']);
    await expect(list.getByRole('menuitemradio', {name: 'Large'})).toHaveAttribute('aria-checked', 'true');
    await list.getByRole('menuitemradio', {name: 'Small'}).click();
    await expect.poll(async () => (await sizes(house)).includes('light:office:s')).toBe(true);
    await expect(live(house)).toHaveText('Office lights, small');
    await expect.poll(() => savedItems(house)).toContain('light:office:s');
    // a lamp has no Large
    await controls(house, 'lamp:light.kitchen_island').locator('.menu-btn').click();
    await expect(controls(house, 'lamp:light.kitchen_island').getByRole('menuitemradio')).toHaveText(['Small', 'Wide']);
  });
});

const LINKS = [
  ['light.kitchen_island', 'light.kitchen_sink'],
  ['office', 'living_room'],
];

test.describe('with a saved order', () => {
  test.use({
    houseOpts: {
      cfg: LINK_CFG,
      time: '2026-11-07T12:00:00-05:00',
      sysdata: {home_panel: {light_order: ['office', 'light.kitchen_island'], light_links: LINKS}},
    },
  });

  test('38 both screens follow the order the house saved before layouts existed, a pair together', async ({house}) => {
    await expect.poll(() => tileNames(house)).toEqual(['Office', 'Living room', 'Island', 'Sink']);
  });

  test('the first change writes layouts.lights for this screen and leaves light_order and the links as they were', async ({
    house,
  }) => {
    await editLights(house);
    await controls(house, 'light:light.kitchen_island').locator('.menu-btn').click();
    await controls(house, 'light:light.kitchen_island').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect.poll(() => lastSave(house)?.value.layouts?.lights?.[cls()]).toBeTruthy();
    const value = lastSave(house)!.value as Record<string, unknown>;
    expect(value.light_order).toEqual(['office', 'light.kitchen_island']);
    expect(value.light_links).toEqual(LINKS);
    expect(savedItems(house)!.map(s => s.split(':').slice(0, -1).join(':'))).toEqual([
      'light:office',
      'light:light.kitchen_island',
      'light:living_room',
      'light:light.kitchen_sink',
      'lights:al',
      'card:scenes',
    ]);
  });
});

test.describe('with a layout saved for the house', () => {
  const layouts = (hidden: string[]) => ({
    lights: {
      tablet: {items: [{key: 'light:kitchen', size: 'w'}], hidden},
      phone: {items: [{key: 'light:kitchen', size: 'w'}], hidden},
    },
  });
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: '2026-11-07T12:00:00-05:00',
      sysdata: {home_panel: {layouts: layouts(['light:office'])}},
    },
  });

  test('the page shows the saved order and sizes and hides what was removed from it; the room view still shows it', async ({
    house,
  }) => {
    await house.tab('lights');
    await expect.poll(() => sizes(house)).toContain('light:kitchen:w');
    const keys = await itemKeys(house);
    expect(keys[0]).toBe('light:kitchen');
    expect(keys).not.toContain('light:office');
    expect(keys).toContain('light:living_room');
    if (test.info().project.name === 'phone') return;
    await house.tab('home');
    await house.root().locator('hp-room-card[area-id="office"]').click();
    await expect(house.root().locator('#pane-room')).toBeVisible();
    await expect(house.root().locator('#pane-room hp-light-item[data-key="light:office"] hp-light-tile')).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

  test('a move saves under the phone’s layout', async ({house}) => {
    phoneOnly();
    await editLights(house);
    await controls(house, 'light:living_room').locator('.menu-btn').click();
    await controls(house, 'light:living_room').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect.poll(() => lastSave(house)?.value.layouts?.lights?.phone).toBeTruthy();
    expect(lastSave(house)?.value.layouts?.lights?.tablet).toBeUndefined();
  });
});

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: LINK_CFG, admin: false}});

  test('39 a hold, a right click and the Settings popup do nothing', async ({house}) => {
    await house.tab('lights');
    const tile = house.root().locator('#pane-lights .lcell:visible').first();
    await tile.scrollIntoViewIfNeeded();
    const box = (await tile.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.clock.runFor(1_500);
    await house.page.mouse.up();
    await expect(page(house)).not.toHaveAttribute('editing');
    // the tap the lift of the finger is opens the room's sheet, as it always did
    await expect(house.root().locator('#sh-light')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await house.page.mouse.click(x, y, {button: 'right'});
    await expect(page(house)).not.toHaveAttribute('editing');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
  });
});
