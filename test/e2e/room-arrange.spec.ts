// A room view is arranged like Home (spec 40, ticket C12; spec 44, Dashboards 13): with nothing saved it is the room's dashboard, one grid of its items in the room's order; an admin edits it (the Settings popup's "Edit this page", or a hold),
// moves its items, and a saved layout (`layouts["room:<area_id>"]`) draws the grid in the saved order and sizes; Reset this page brings the default order back; the room's bar is no item; the library lists the
// room's own items first under its name. Lights, Climate, Media and Devices list their tiles as items (`light:<key>`, `thermostat:<key>`, `device:<entity_id>`); a subject that lists none is one block of the room (`card:part.<subject>`, a full row). Driven as a person drives it; what is read back is the page and the system data the harness logs.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, LINK_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');

// the Office has a light, a thermostat, a purifier, a vacuum and a motion sensor, in the room's order: the light, the thermostat, the temperature chart and the vacuum are items of their own (`light:`, `thermostat:`,
// `climate:room-chart:`, `device:`), the purifier and the sensor one block each, after them
const OFFICE = [
  'light:office',
  'thermostat:office',
  'climate:room-chart:office',
  'device:vacuum.office_vacuum',
  'card:part.air',
  'card:part.cams',
];
const OFFICE_SIZES = ['l', 'w', 'w', 's', 'row', 'row'];

const room = (house: House) => house.root().locator('#pane-room');
const page = (house: House) => house.root().locator('hp-room-page');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
const sheet = (house: House) => house.root().locator('hp-library-sheet');
const heading = (house: House) => room(house).locator('hp-header-bar h1');

/** the items of the room's grid, in the grid's order */
const items = (house: House) =>
  room(house)
    .locator('#hroom > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));
const keys = async (house: House) => (await items(house)).map(i => i.key);
/** the category headings of the room's grid, in order (ADR 0074): no items, so `items` never lists them */
const headings = (house: House) => room(house).locator('#hroom > .hsec h2');

const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
type Saved = {items: {key: string; size: string}[]; hidden: string[]};
const savedRoom = (house: House, area = 'office') =>
  (saves(house).at(-1)?.value as {layouts?: Record<string, Record<string, Saved> | undefined>} | undefined)?.layouts?.[
    `room:${area}`
  ]?.[cls()];

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const enter = async (house: House, area = 'office') => {
  await openRoom(house, area);
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(page(house)).toHaveAttribute('editing');
};

test.describe('with nothing saved', () => {
  test('the room draws as a dashboard: its items in the room’s order and sizes, a heading over each category, and no edit bar', async ({
    house,
  }) => {
    await openRoom(house, 'office');
    await expect.poll(() => keys(house)).toEqual(OFFICE);
    expect((await items(house)).map(i => i.size)).toEqual(OFFICE_SIZES);
    // Security heads its own categories (its sensors' Doors & motion), so the page draws none over its block
    await expect(headings(house)).toHaveText(['Lights', 'Climate', 'Devices', 'Air']);
    await expect(room(house).locator('#hroom > .hsec').first()).toContainText(/of 1 on|All off/);
    await expect(room(house).locator('.subject')).toHaveCount(0);
    await expect(bar(house)).toBeHidden();
  });

  test('edit mode arranges that grid, under the room’s own bar', async ({house}) => {
    await enter(house);
    expect(await keys(house)).toEqual(OFFICE);
    // the bar is not an item: it has no key, no control and does not wobble
    await expect(heading(house)).toHaveText('Office');
    await expect(controls(house, 'light:office')).toHaveCount(1);
    await expect(live(house)).toHaveText('Edit mode');
    // each block is named for its subject, and takes no taps of its own
    await expect(room(house).locator('#hroom > [data-key="card:part.air"]')).toHaveAttribute('aria-label', 'Air');
    // leaving without a change saves nothing, and the grid is as it was
    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await keys(house)).toEqual(OFFICE);
    expect(saves(house)).toEqual([]);
  });

  test('a hold on the room enters edit mode too', async ({house}) => {
    await openRoom(house, 'office');
    await expect.poll(() => keys(house)).toEqual(OFFICE);
    const vacuum = room(house).locator('#hroom > [data-key="device:vacuum.office_vacuum"]');
    // under its Devices heading, after the Climate category, the vacuum may sit below the fold
    await vacuum.scrollIntoViewIfNeeded();
    const box = (await vacuum.boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + 4);
    await house.page.mouse.down();
    await house.clock.runFor(800);
    await house.page.mouse.up();
    await expect(page(house)).toHaveAttribute('editing');
    expect(await keys(house)).toEqual(OFFICE);
  });
});

test.describe('arranging a room', () => {
  test('Move later on Lights saves layouts["room:office"], and Done leaves the grid in that order', async ({house}) => {
    await enter(house);
    await controls(house, 'light:office').locator('.menu-btn').click();
    await controls(house, 'light:office').getByRole('menuitem', {name: 'Move later'}).click();
    const order = [OFFICE[1], OFFICE[0], ...OFFICE.slice(2)];
    await expect.poll(() => keys(house)).toEqual(order);
    await expect.poll(() => savedRoom(house)?.items.map(i => i.key)).toEqual(order);
    expect(savedRoom(house)!.items.map(i => i.size)).toEqual(['w', 'l', 'w', 's', 'row', 'row']);
    // a heading follows the item it stands before: Lights is headed again after Climate's thermostat
    await expect(headings(house)).toHaveText(['Climate', 'Lights', 'Climate', 'Devices', 'Air']);
    // the first change writes the layout of this room and nothing else
    expect(Object.keys((saves(house).at(-1)!.value as object) ?? {})).toEqual(['layouts']);
    await expect(live(house)).toHaveText('Office lights, position 2 of 6');

    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await keys(house)).toEqual(order);
    await expect(heading(house)).toHaveText('Office');
    // another room has its own page: nothing was saved for it, so it keeps the room's order
    await openRoom(house, 'kitchen');
    expect((await keys(house))[0]).toBe('light:kitchen');
  });

  test('a key moves an item and a tap on its size handle is not offered where a block has one size', async ({
    house,
  }) => {
    await enter(house);
    const air = room(house).locator('#hroom > [data-key="card:part.air"]');
    await air.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect
      .poll(() => keys(house))
      .toEqual([...OFFICE.slice(0, 3), 'card:part.air', 'device:vacuum.office_vacuum', 'card:part.cams']);
    await expect(controls(house, 'card:part.air').locator('.handle')).toHaveCount(0);
  });

  test('Remove takes a block off the page, Undo puts it back, and Reset this page, which names the room, brings the room’s order back', async ({
    house,
  }) => {
    await enter(house);
    await controls(house, 'card:part.air').locator('.badge').click();
    await expect.poll(() => keys(house)).toEqual(OFFICE.filter(k => k !== 'card:part.air'));
    expect(savedRoom(house)!.hidden).toEqual(['card:part.air']);
    await bar(house).getByRole('button', {name: 'Undo'}).click();
    await expect.poll(() => keys(house)).toEqual(OFFICE);

    await controls(house, 'card:part.air').locator('.badge').click();
    await expect.poll(() => keys(house)).not.toContain('card:part.air');
    await bar(house).getByRole('button', {name: 'Reset this page'}).click();
    const dialog = house.root().locator('hp-dialog');
    await expect(dialog.getByRole('heading')).toHaveText("Reset Office to the panel's layout?");
    await dialog.getByRole('button', {name: 'Reset'}).click();
    await expect(live(house)).toHaveText('Page reset');
    // the layout of the room is gone from the house's data, not an empty one, and the page is the panel's
    await expect.poll(() => savedRoom(house)).toBeUndefined();
    await expect.poll(() => keys(house)).toEqual(OFFICE);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    expect(await keys(house)).toEqual(OFFICE);
  });

  test('leaving for another room or a section ends edit mode', async ({house}) => {
    await enter(house);
    await openRoom(house, 'kitchen');
    await expect(page(house)).not.toHaveAttribute('editing');
    await expect(bar(house)).toBeHidden();
    await enter(house, 'kitchen');
    await house.tab('lights');
    await expect(bar(house)).toBeHidden();
  });
});

test.describe('the library of a room', () => {
  test('lists the room’s own items first, under its name, then everything else', async ({house}) => {
    await enter(house);
    await controls(house, 'card:part.air').locator('.badge').click();
    await expect.poll(() => keys(house)).not.toContain('card:part.air');
    await bar(house).getByRole('button', {name: 'Add'}).click();
    const heads = await sheet(house).locator('.grouphead').allTextContents();
    expect(heads[0]).toBe('Office');
    expect(heads.slice(1)).toContain('Cards');
    const first = sheet(house).locator('.group').first();
    // the room's items, and whatever else the house keeps in the room, with no heading of a room inside the room's group
    for (const key of OFFICE) await expect(first.locator(`.arow[data-key="${key}"]`)).toHaveCount(1);
    await expect(first.locator('.roomhead')).toHaveCount(0);
    // the block that was taken off is offered, the others show a check mark
    await expect(first.locator('.arow[data-key="card:part.air"]')).toBeVisible();
    await expect(first.locator('.arow[data-key="light:office"]')).toContainText('Office lights');
    await first.locator('.arow[data-key="card:part.air"]').click();
    await expect.poll(() => savedRoom(house)?.items.at(-1)).toEqual({key: 'card:part.air', size: 'row'});
    // each key is in one group only: the blocks are not in Cards as well
    await expect(sheet(house).locator('.arow[data-key="card:part.air"]')).toHaveCount(1);
  });
});

test.describe('after a reload with a layout saved for the room', () => {
  const layout = (size: string) => ({
    items: [
      {key: 'card:part.cams', size},
      {key: 'light:office', size},
    ],
    hidden: ['card:part.air'],
  });
  const sysdata = {home_panel: {layouts: {'room:office': {tablet: layout('row'), phone: layout('row')}}}};
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata}});

  test('the room opens as one grid in the saved order, what it lacks after, its headings following the items', async ({
    house,
  }) => {
    await openRoom(house, 'office');
    await expect
      .poll(() => keys(house))
      .toEqual([
        'card:part.cams',
        'light:office',
        'thermostat:office',
        'climate:room-chart:office',
        'device:vacuum.office_vacuum',
      ]);
    await expect(headings(house)).toHaveText(['Lights', 'Climate', 'Devices']);
    await expect(heading(house)).toHaveText('Office');
    // the tiles are drawn in the grid
    await expect(room(house).locator('hp-light-item .name')).toHaveText(['Office']);
    // not edited, so no controls
    await expect(bar(house)).toBeHidden();
    await expect(controls(house, 'light:office')).toHaveCount(0);
  });

  test('another room is not touched by it', async ({house}) => {
    await openRoom(house, 'kitchen');
    expect((await keys(house))[0]).toBe('light:kitchen');
  });
});

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

  // spec 41, D10: a person who is not an admin arranges a room for themselves alone (test/e2e/own-layout.spec.ts covers the write)
  test('a room is edited for themselves alone: Edit this page enters Just me', async ({house}) => {
    await openRoom(house, 'office');
    await expect.poll(() => keys(house)).toEqual(OFFICE);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    await expect(house.root().locator('.editbar .editowner')).toHaveText('Just me');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('Reset names the room, and the library’s first group is its name', async ({house}) => {
    await openRoom(house, 'office');
    const name = await heading(house).innerText();
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await house.root().getByRole('button', {name: 'Réinitialiser cette page'}).click();
    await expect(house.root().locator('hp-dialog').getByRole('heading')).toContainText(name);
    await house.root().locator('hp-dialog').getByRole('button', {name: 'Annuler'}).click();
    await house.root().getByRole('button', {name: 'Ajouter'}).click();
    expect((await sheet(house).locator('.grouphead').allTextContents())[0]).toBe(name);
  });
});

test.describe('the lamp used most comes first in its room', () => {
  // the kitchen's lights are two tiles, the island and the sink, which this house does not link: each is an item of the room
  test.use({houseOpts: {cfg: {...LINK_CFG, light_links: []}, time: AFTERNOON}});

  test('Move earlier on the sink puts it before the island, in the saved layout and on the page after Done', async ({
    house,
  }) => {
    await enter(house, 'kitchen');
    const lights = (await keys(house)).filter(key => key.startsWith('light:'));
    expect(lights).toEqual(['light:light.kitchen_island', 'light:light.kitchen_sink']);
    await controls(house, 'light:light.kitchen_sink').locator('.menu-btn').click();
    await controls(house, 'light:light.kitchen_sink').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect
      .poll(() => keys(house).then(all => all.filter(key => key.startsWith('light:'))))
      .toEqual(['light:light.kitchen_sink', 'light:light.kitchen_island']);
    await expect
      .poll(() =>
        savedRoom(house, 'kitchen')
          ?.items.map(i => i.key)
          .slice(0, 2),
      )
      .toEqual(['light:light.kitchen_sink', 'light:light.kitchen_island']);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(room(house).locator('#hroom > [data-key^="light:"]').first()).toHaveAttribute(
      'data-key',
      'light:light.kitchen_sink',
    );
    // the bulb of an item still switches its lights, as the Lights tab's does
    await room(house).locator('#hroom > [data-key="light:light.kitchen_sink"] button.lbulb').click();
    await expect.poll(() => house.calls.some(c => /^light\.turn_(on|off) .*kitchen_sink/.test(c))).toBe(true);
  });
});

test.describe('the lamps follow the order the Lights page saved', () => {
  // the Lights page keeps the sink first, on a tablet and on a phone
  const layout = {
    items: [
      {key: 'light:light.kitchen_sink', size: 's'},
      {key: 'light:light.kitchen_island', size: 's'},
    ],
    hidden: [],
  };
  test.use({
    houseOpts: {
      cfg: {...LINK_CFG, light_links: []},
      time: AFTERNOON,
      sysdata: {home_panel: {layouts: {lights: {tablet: layout, phone: layout}}}},
    },
  });

  test('so that edit mode does not move a lamp', async ({house}) => {
    await enter(house, 'kitchen');
    expect((await keys(house)).filter(key => key.startsWith('light:'))).toEqual([
      'light:light.kitchen_sink',
      'light:light.kitchen_island',
    ]);
  });
});

test.describe('a linked pair of lights in a room', () => {
  // the kitchen's two groups are linked through a switch that is on: the Lights page draws them as one wide block, and so does the room
  test.use({houseOpts: {cfg: LINK_CFG, time: AFTERNOON}});
  const FIRST = 'light:light.kitchen_island';
  const SECOND = 'light:light.kitchen_sink';

  test('is one wide block of the grid, holding both tiles, named for both and with no size to change', async ({
    house,
  }) => {
    await enter(house, 'kitchen');
    const block = room(house).locator(`#hroom > [data-key="${FIRST}"]`);
    await expect(block).toHaveAttribute('data-size', 'w');
    await expect(block.locator('hp-light-item')).toHaveCount(2);
    await expect(room(house).locator(`#hroom > [data-key="${SECOND}"]`)).toHaveCount(0);
    expect(await keys(house)).not.toContain(SECOND);
    await expect(block).toHaveAttribute('aria-label', 'Island lights and Sink lights');
    await expect(controls(house, FIRST)).toHaveCount(1);
    await expect(controls(house, SECOND)).toHaveCount(0);
    await expect(controls(house, FIRST).locator('.handle')).toHaveCount(0);
  });

  test('moves whole: the layout saves both tiles side by side', async ({house}) => {
    await enter(house, 'kitchen');
    const before = await keys(house);
    expect(before[0]).toBe(FIRST);
    await controls(house, FIRST).locator('.menu-btn').click();
    await controls(house, FIRST).getByRole('menuitem', {name: 'Move later'}).click();
    const next = before[1];
    await expect.poll(() => keys(house)).toEqual([next, FIRST, ...before.slice(2)]);
    await expect
      .poll(() =>
        savedRoom(house, 'kitchen')
          ?.items.map(i => i.key)
          .slice(0, 3),
      )
      .toEqual([next, FIRST, SECOND]);
  });

  test('is taken off whole, and both of its tiles are hidden', async ({house}) => {
    await enter(house, 'kitchen');
    await controls(house, FIRST).locator('.badge').click();
    await expect.poll(() => keys(house)).not.toContain(FIRST);
    await expect.poll(() => savedRoom(house, 'kitchen')?.hidden).toEqual(expect.arrayContaining([FIRST, SECOND]));
    expect(savedRoom(house, 'kitchen')!.items.map(i => i.key)).not.toContain(SECOND);
  });

  test('a tile whose partner is in another room stands alone in its own', async ({house}) => {
    // the office is linked to the living room
    await enter(house, 'office');
    await expect(room(house).locator('#hroom > [data-key="light:office"]')).toHaveAttribute('data-size', 'l');
    await expect(room(house).locator('#hroom > .hunit')).toHaveCount(0);
  });
});

test.describe('a room opens drawn, without waiting for the house to answer', () => {
  // each read of the system data is answered late, as a slow connection answers it
  const SLOW = 3000;

  test('a room nothing was saved for shows its items at once', async ({house}) => {
    await house.tab('home');
    await house.page.evaluate(ms => {
      window.SYSDATA_DELAY = ms;
    }, SLOW);
    await openRoom(house, 'office');
    // well before the house answers, and before the page would give up waiting (half a second)
    await expect(room(house).locator('#hroom > [data-key]').first()).toBeVisible({timeout: 300});
  });

  test('a room that was arranged shows its grid at once, from what the panel saw saved', async ({house}) => {
    await enter(house, 'office');
    await controls(house, 'light:office').locator('.menu-btn').click();
    await controls(house, 'light:office').getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => savedRoom(house)?.items.length).toBeGreaterThan(0);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await house.tab('home');
    await house.page.evaluate(ms => {
      window.SYSDATA_DELAY = ms;
    }, SLOW);
    await openRoom(house, 'office');
    await expect(room(house).locator('#hroom > [data-key]').first()).toBeVisible({timeout: 300});
  });
});
