// The Lights tab is arranged like Home (spec 40, ticket C11): an admin holds a finger on a tile for 800 ms (or a right click, or "Edit this page"), the tiles wobble and wear their controls, a drag or an arrow key moves one
// (a linked pair as one block), a tile may be small or wide, and every change is saved for the house under `layouts.lights.<class>`, which `light_order` is read as until one is saved and is never written.
// Driven as a person drives it; what is read back is the page and the system data the harness logs. The clock is the page's own, so "800 ms" is `runFor`.
// Test titles start with the check's number in docs/specs/01-playwright-test.md where the check was there before.
import {test, expect, type House} from './fixtures';
import {FULL_CFG, LINK_CFG} from './houses';
import {editLights, tileNames} from './lights';

const tabletOnly = () => test.skip(test.info().project.name === 'phone', 'tablet layout');
const phoneOnly = () => test.skip(test.info().project.name === 'tablet', 'phone layout');
/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

const pane = (house: House) => house.root().locator('hp-lights-pane');
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const block = (house: House, key: string) =>
  house.root().locator(`#pane-lights .lgrid > .lunit[data-key="light:${key}"]`);
/** the blocks of the page, in the grid's order: the key and the size each carries */
const blocks = (house: House) =>
  house
    .root()
    .locator('#pane-lights .lgrid > .lunit')
    .evaluateAll(els =>
      els.map(el => ({key: el.getAttribute('data-key')!.slice('light:'.length), size: el.getAttribute('data-size')!})),
    );
/** the last write of the house's system data the panel sent */
const lastSave = (house: House) =>
  house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as
    | {
        value: {
          light_order?: string[];
          layouts?: {lights?: Record<string, {items: {key: string; size: string}[]; hidden: string[]}>};
        };
      }
    | undefined;
const savedItems = (house: House) =>
  lastSave(house)?.value.layouts?.lights?.[cls()]?.items.map(i => `${i.key}:${i.size}`);

const centre = async (house: House, key: string) => {
  const box = (await block(house, key).boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};
const menuButton = (house: House, key: string) =>
  house.root().locator(`#pane-lights hp-item-controls .box[data-key="light:${key}"] .menu-btn`);
const menu = (house: House, key: string) =>
  house.root().locator(`#pane-lights hp-item-controls .box[data-key="light:${key}"]`).getByRole('menu');

test.describe('as an admin', () => {
  // the clock is faked so the test can let a stray service call show up before it ends, without waiting in real time
  test.use({houseOpts: {cfg: LINK_CFG, time: '2026-11-07T12:00:00-05:00'}});

  test('the header has no Arrange and no Reset order: the page is edited by a hold', async ({house}) => {
    await house.tab('lights');
    await expect(house.root().locator('#pane-lights #ledbar')).toHaveCount(0);
    await expect(
      house
        .root()
        .locator('#pane-lights')
        .getByRole('button', {name: /Arrange|Reset order/}),
    ).toHaveCount(0);
  });

  test('a hold of 700 ms does nothing and at 800 ms the page is edited, with the bar up and a screen reader told', async ({
    house,
  }) => {
    await house.tab('lights');
    const at = await centre(house, 'office');
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(700);
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.clock.runFor(100);
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
    await expect(live(house)).toHaveText('Edit mode');
    await house.page.mouse.up();
    // the tap that the hold would have been opens no sheet and switches nothing, and nothing was saved by entering
    await house.clock.runFor(1_100);
    await expect(house.root().locator('#sh-light')).toBeHidden();
    expect(house.calls.filter(c => /^light\./.test(c))).toEqual([]);
    expect(house.ws.filter(m => m.type === 'frontend/set_system_data')).toEqual([]);
  });

  test('a press that moves 11 px before 800 ms never enters', async ({house}) => {
    await house.tab('lights');
    const at = await centre(house, 'office');
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(500);
    await house.page.mouse.move(at.x + 11, at.y);
    await house.clock.runFor(1_000);
    await house.page.mouse.up();
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('the Settings popup offers Edit this page on Lights and enters; Done leaves and the tiles stop wearing controls', async ({
    house,
  }) => {
    await house.tab('lights');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(house.root().locator('#pane-lights hp-item-controls')).toHaveCount(1);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator('#pane-lights hp-item-controls')).toHaveCount(0);
    await expect(live(house)).toHaveText('Done');
  });

  test('leaving for another tab ends edit mode, and Home is not edited by it', async ({house}) => {
    await editLights(house);
    await house.tab('home');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator('hp-home-pane')).not.toHaveAttribute('editing');
    await house.tab('lights');
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('37 dragging Living room onto Island moves its pair, saves layouts.lights and switches nothing', async ({
    house,
  }) => {
    tabletOnly();
    await editLights(house);
    // the page is edited: each block is a stop with its name, and its tile takes no taps
    await expect(block(house, 'office')).toHaveAttribute('aria-label', 'Office and Living room');
    const tile = (await house.root().locator('#pane-lights .lcell[data-lsheet="living_room"]').boundingBox())!;
    const from = {x: tile.x + tile.width / 2, y: tile.y + tile.height / 2};
    const to = await centre(house, 'light.kitchen_island');
    await house.page.mouse.move(from.x, from.y);
    await house.page.mouse.down();
    await house.page.mouse.move(to.x, to.y, {steps: 12});
    await house.page.mouse.up();
    await house.clock.runFor(100);

    // the pair moved as one block, still side by side
    await expect.poll(() => tileNames(house)).toEqual(['Office', 'Living room', 'Island', 'Sink']);
    await expect(house.root().locator('#pane-lights .llink.on')).toHaveCount(2);
    await expect
      .poll(() => savedItems(house))
      .toEqual(['light:office:s', 'light:living_room:s', 'light:light.kitchen_island:s', 'light:light.kitchen_sink:s']);
    // the first change writes the layout and nothing else: there was no light_order, and none is made
    const save = lastSave(house)!;
    expect(save).toMatchObject({type: 'frontend/set_system_data', key: 'home_panel'});
    expect(Object.keys(save.value)).toEqual(['layouts']);
    await expect(live(house)).toHaveText('Office and Living room, position 1 of 2');

    await house.root().getByRole('button', {name: 'Done'}).click();
    await house.clock.runFor(1_100);
    expect(
      house.calls.filter(c => /^light\./.test(c)),
      'arranging switches or dims nothing',
    ).toEqual([]);
  });

  test('62 in edit mode a tap on a tile is stopped before the tile, and ArrowDown on a block moves it one place and saves', async ({
    house,
  }) => {
    tabletOnly();
    await editLights(house);
    const island = house.root().locator('#pane-lights .lcell[data-lsheet="light.kitchen_island"]');
    // the controller stops the click on its way down, so a listener on the block never hears it
    await block(house, 'light.kitchen_island').evaluate(el => {
      (window as unknown as {heard: number}).heard = 0;
      el.addEventListener('click', () => (window as unknown as {heard: number}).heard++);
    });
    // the tile's content is inert, so the press lands on the block: the controller stops its click on the way down
    await island.click({force: true});
    expect(await house.page.evaluate(() => (window as unknown as {heard: number}).heard), 'the tap is stopped').toBe(0);
    await expect(house.root().locator('#sh-light')).toBeHidden();
    const first = block(house, 'light.kitchen_island');
    await first.focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(first, 'focus stays on the block that moved').toBeFocused();
    await expect.poll(() => tileNames(house)).toEqual(['Office', 'Living room', 'Island', 'Sink']);
    await expect
      .poll(() => savedItems(house))
      .toEqual(['light:office:s', 'light:living_room:s', 'light:light.kitchen_island:s', 'light:light.kitchen_sink:s']);
  });

  test('the menu moves a pair as one, and a pair has no size to change', async ({house}) => {
    await editLights(house);
    await menuButton(house, 'light.kitchen_island').click();
    const list = menu(house, 'light.kitchen_island');
    await expect(list).toHaveAccessibleName('Options for Island and Sink');
    await expect(list.getByRole('menuitem')).toHaveText(['Move earlier', 'Move later', 'Remove']);
    await expect(list.getByRole('menuitemradio')).toHaveCount(0);
    await expect(
      house.root().locator('#pane-lights hp-item-controls .box[data-key="light:light.kitchen_island"] .handle'),
    ).toHaveCount(0);
    await list.getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => tileNames(house)).toEqual(['Office', 'Living room', 'Island', 'Sink']);
    await expect(house.root().locator('#pane-lights .llink.on')).toHaveCount(2);
    await expect
      .poll(() => savedItems(house))
      .toEqual(['light:office:s', 'light:living_room:s', 'light:light.kitchen_island:s', 'light:light.kitchen_sink:s']);
    expect(await blocks(house)).toEqual([
      {key: 'office', size: 'w'},
      {key: 'light.kitchen_island', size: 'w'},
    ]);
  });
});

test.describe('a tile is small or wide', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

  test('the menu and the handle give a tile its size, which is saved for this screen and said', async ({house}) => {
    await editLights(house);
    expect((await blocks(house)).map(b => b.size)).toEqual(['s', 's', 's']);
    await menuButton(house, 'office').click();
    const list = menu(house, 'office');
    await expect(list.getByRole('menuitemradio')).toHaveText(['Small', 'Wide']);
    await list.getByRole('menuitemradio', {name: 'Wide'}).click();
    await expect.poll(async () => (await blocks(house)).find(b => b.key === 'office')?.size).toBe('w');
    await expect(live(house)).toHaveText('Office, wide');
    await expect.poll(() => savedItems(house)).toContain('light:office:w');
    // the wide tile is twice a small one's width, and as high
    const small = (await block(house, 'kitchen').boundingBox())!;
    const wide = (await block(house, 'office').boundingBox())!;
    expect(Math.abs(wide.height - small.height)).toBeLessThan(1.5);
    expect(wide.width).toBeGreaterThan(small.width * 1.9);
    // the handle goes to the next size and wraps
    await house.root().locator('#pane-lights hp-item-controls .box[data-key="light:office"] .handle').click();
    await expect.poll(async () => (await blocks(house)).find(b => b.key === 'office')?.size).toBe('s');
    await expect.poll(() => savedItems(house)).toContain('light:office:s');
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

  test('38 both screens follow the order the house saved before layouts existed, the pair together', async ({
    house,
  }) => {
    await expect.poll(() => tileNames(house)).toEqual(['Office', 'Living room', 'Island', 'Sink']);
  });

  test('the first change writes layouts.lights for this screen and leaves light_order and the links as they were', async ({
    house,
  }) => {
    await editLights(house);
    await block(house, 'light.kitchen_island').focus();
    await house.page.keyboard.press('ArrowUp');
    await expect.poll(() => tileNames(house)).toEqual(['Island', 'Sink', 'Office', 'Living room']);
    await expect.poll(() => lastSave(house)?.value.layouts?.lights?.[cls()]).toBeTruthy();
    const value = lastSave(house)!.value as Record<string, unknown>;
    expect(value.light_order).toEqual(['office', 'light.kitchen_island']);
    expect(value.light_links).toEqual(LINKS);
    expect(savedItems(house)).toEqual([
      'light:light.kitchen_island:s',
      'light:light.kitchen_sink:s',
      'light:office:s',
      'light:living_room:s',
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
    await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room']);
    expect(await blocks(house)).toEqual([
      {key: 'kitchen', size: 'w'},
      {key: 'living_room', size: 's'},
    ]);
    tabletOnly();
    await house.tab('home');
    await house.root().locator('hp-room-card[area-id="office"]').click();
    await expect(house.root().locator('#pane-room')).toBeVisible();
    await expect(house.root().locator('#pane-room hp-light-tile .lcell[data-lsheet="office"]')).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

  test('two tiles to a row, and a drop saves under the phone’s layout', async ({house}) => {
    phoneOnly();
    await editLights(house);
    const a = (await block(house, 'kitchen').boundingBox())!;
    const b = (await block(house, 'living_room').boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(1);
    await block(house, 'kitchen').focus();
    await house.page.keyboard.press('ArrowRight');
    await expect.poll(() => tileNames(house)).toEqual(['Living room', 'Kitchen', 'Office']);
    await expect.poll(() => lastSave(house)?.value.layouts?.lights?.phone).toBeTruthy();
    expect(lastSave(house)?.value.layouts?.lights?.tablet).toBeUndefined();
  });
});

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: LINK_CFG, admin: false}});

  test('39 a hold, a right click and the Settings popup do nothing', async ({house}) => {
    await house.tab('lights');
    const tile = (await house.root().locator('#pane-lights .lcell:visible').first().boundingBox())!;
    const x = tile.x + tile.width / 2;
    const y = tile.y + tile.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.clock.runFor(1_500);
    await house.page.mouse.up();
    await expect(pane(house)).not.toHaveAttribute('editing');
    // the tap the lift of the finger is opens the room's sheet, as it always did
    await expect(house.root().locator('#sh-light')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await house.page.mouse.click(x, y, {button: 'right'});
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
  });
});
