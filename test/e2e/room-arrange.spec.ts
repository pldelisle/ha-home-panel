// A room view is arranged like Home (spec 40, ticket C12): with nothing saved it draws as ADR 0039 has it, one section for each subject under its heading; an admin edits it (the Settings popup's "Edit this page", or a hold),
// moves its items, and a saved layout (`layouts["room:<area_id>"]`) draws one grid with no headings, in the saved order and sizes; Reset this page brings the headings back; the room's header is no item; the library lists the
// room's own items first under its name. Lights and Devices list their tiles as items (`light:<key>`, `device:<entity_id>`); a subject that lists none is one block of the room (`card:part.<subject>`, a full row). Driven as a person drives it; what is read back is the page and the system data the harness logs.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, LINK_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

// the Office has a light, a thermostat, a purifier, a vacuum and a motion sensor, in the registry's order: the light and the vacuum are items of their own (`light:`, `device:`), the others one block each
const OFFICE = ['light:office', 'card:part.climate', 'card:part.air', 'device:vacuum.office_vacuum', 'card:part.cams'];

const room = (house: House) => house.root().locator('#pane-room');
const page = (house: House) => house.root().locator('hp-room-page');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
const sheet = (house: House) => house.root().locator('hp-library-sheet');
const subjects = (house: House) => room(house).locator('.subject > h3');

/** the items of the room's grid, in the grid's order */
const items = (house: House) =>
  room(house)
    .locator('#hroom > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));
const keys = async (house: House) => (await items(house)).map(i => i.key);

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
  test('the room draws as it always did: its subjects under their headings, and no grid', async ({house}) => {
    await openRoom(house, 'office');
    await expect(subjects(house)).toHaveText(['Lights', 'Climate', 'Air', 'Devices', 'Security']);
    await expect(room(house).locator('#hroom')).toHaveCount(0);
    await expect(bar(house)).toBeHidden();
  });

  test('edit mode draws the room as one grid of its items, in the registry order, under the room’s own header', async ({
    house,
  }) => {
    await enter(house);
    expect(await keys(house)).toEqual(OFFICE);
    expect(await items(house)).toEqual([
      {key: 'light:office', size: 's'},
      {key: 'card:part.climate', size: 'row'},
      {key: 'card:part.air', size: 'row'},
      {key: 'device:vacuum.office_vacuum', size: 's'},
      {key: 'card:part.cams', size: 'row'},
    ]);
    await expect(subjects(house)).toHaveCount(0);
    // the header is not an item: it has no key, no control and does not wobble
    await expect(room(house).locator('hp-pane-header h2')).toHaveText('Office');
    await expect(controls(house, 'light:office')).toHaveCount(1);
    await expect(live(house)).toHaveText('Edit mode');
    // each item is named for its subject, and takes no taps of its own
    await expect(room(house).locator('#hroom > [data-key="card:part.climate"]')).toHaveAttribute(
      'aria-label',
      'Climate',
    );
    // leaving without a change saves nothing, and the headings are back
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(subjects(house)).toHaveText(['Lights', 'Climate', 'Air', 'Devices', 'Security']);
    expect(saves(house)).toEqual([]);
  });

  test('a hold on the room enters edit mode too', async ({house}) => {
    await openRoom(house, 'office');
    const box = (await room(house).locator('.subject').first().boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + 4);
    await house.page.mouse.down();
    await house.clock.runFor(800);
    await house.page.mouse.up();
    await expect(page(house)).toHaveAttribute('editing');
    expect(await keys(house)).toEqual(OFFICE);
  });
});

test.describe('arranging a room', () => {
  test('Move later on Lights saves layouts["room:office"], and Done leaves one grid with no headings in that order', async ({
    house,
  }) => {
    await enter(house);
    await controls(house, 'light:office').locator('.menu-btn').click();
    await controls(house, 'light:office').getByRole('menuitem', {name: 'Move later'}).click();
    const order = [
      'card:part.climate',
      'light:office',
      'card:part.air',
      'device:vacuum.office_vacuum',
      'card:part.cams',
    ];
    await expect.poll(() => keys(house)).toEqual(order);
    await expect.poll(() => savedRoom(house)?.items.map(i => i.key)).toEqual(order);
    expect(savedRoom(house)!.items.map(i => i.size)).toEqual(['row', 's', 'row', 's', 'row']);
    // the first change writes the layout of this room and nothing else
    expect(Object.keys((saves(house).at(-1)!.value as object) ?? {})).toEqual(['layouts']);
    await expect(live(house)).toHaveText('Office lights, position 2 of 5');

    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(subjects(house)).toHaveCount(0);
    expect(await keys(house)).toEqual(order);
    await expect(room(house).locator('hp-pane-header h2')).toHaveText('Office');
    // another room has its own page: nothing was saved for it
    await openRoom(house, 'kitchen');
    await expect(room(house).locator('#hroom')).toHaveCount(0);
    await expect(subjects(house).first()).toBeVisible();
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
      .toEqual(['light:office', 'card:part.air', 'card:part.climate', ...OFFICE.slice(3)]);
    await expect(controls(house, 'card:part.air').locator('.handle')).toHaveCount(0);
  });

  test('Remove takes a block off the page, Undo puts it back, and Reset this page, which names the room, brings the headings back', async ({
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
    // the layout of the room is gone from the house's data, not an empty one, and the page is the panel's: the headings return when edit mode ends
    await expect.poll(() => savedRoom(house)).toBeUndefined();
    await expect.poll(() => keys(house)).toEqual(OFFICE);
    await bar(house).getByRole('button', {name: 'Done'}).click();
    await expect(subjects(house)).toHaveText(['Lights', 'Climate', 'Air', 'Devices', 'Security']);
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

  test('the room opens as one grid in the saved order, what it lacks after, and no headings', async ({house}) => {
    await openRoom(house, 'office');
    await expect
      .poll(() => keys(house))
      .toEqual(['card:part.cams', 'light:office', 'card:part.climate', 'device:vacuum.office_vacuum']);
    await expect(subjects(house)).toHaveCount(0);
    await expect(room(house).locator('hp-pane-header h2')).toHaveText('Office');
    // the sections' tiles are drawn in the grid
    await expect(room(house).locator('hp-light-tile .name')).toHaveText(['Office']);
    // not edited, so no controls
    await expect(bar(house)).toBeHidden();
    await expect(controls(house, 'light:office')).toHaveCount(0);
  });

  test('another room is not touched by it', async ({house}) => {
    await openRoom(house, 'kitchen');
    await expect(room(house).locator('#hroom')).toHaveCount(0);
    await expect(subjects(house).first()).toBeVisible();
  });
});

test.describe('as someone who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

  test('a room cannot be edited: no Edit this page, and a hold does nothing', async ({house}) => {
    await openRoom(house, 'office');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
    await house.root().locator('#gear').click();
    const box = (await room(house).locator('.subject').first().boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + 4);
    await house.page.mouse.down();
    await house.clock.runFor(900);
    await house.page.mouse.up();
    await expect(page(house)).not.toHaveAttribute('editing');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('Reset names the room, and the library’s first group is its name', async ({house}) => {
    await openRoom(house, 'office');
    const name = await room(house).locator('hp-pane-header h2, .roomhead h2').first().innerText();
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
    await expect(subjects(house)).toHaveCount(0);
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
    await expect(room(house).locator('#hroom > [data-key="light:office"]')).toHaveAttribute('data-size', 's');
    await expect(room(house).locator('#hroom > .hunit')).toHaveCount(0);
  });
});

test.describe('a room opens drawn, without waiting for the house to answer', () => {
  // each read of the system data is answered late, as a slow connection answers it
  const SLOW = 3000;

  test('a room nothing was saved for shows its subjects at once', async ({house}) => {
    await house.tab('home');
    await house.page.evaluate(ms => {
      window.SYSDATA_DELAY = ms;
    }, SLOW);
    await openRoom(house, 'office');
    // well before the house answers, and before the page would give up waiting (half a second)
    await expect(subjects(house)).toHaveText(['Lights', 'Climate', 'Air', 'Devices', 'Security'], {timeout: 300});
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
    await expect(subjects(house)).toHaveCount(0);
  });
});
