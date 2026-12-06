// The shell drawing a dashboard pane (spec 44, Dashboards 3): a subject whose descriptor declares a `dashboard` is drawn as its header bar over the page grid, the shell's header row folded into the bar's end, and an admin arranges it
// with spec 40's edit mode, saved under the subject's own key. No real pane is one yet: the harness joins a test-only subject, `dash` (test/e2e/dash-feature.mjs), whose items are the kit's own cards. Driven as a person drives it,
// with the pointer and the keys; what is read back is the page and the system data the harness logs.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {composedTab} from './composed';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, dash: true}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');

const DEFAULT = ['dash.hero', 'dash.lamp', 'dash.fan', 'dash.chart', 'dash.scenes', 'dash.history'];
const GRID = '#hdash-dash';

// the test subject's own pane: the house's real dashboards (Automations, Devices) are panes of the page too
const pane = (house: House) => house.root().locator('#pane-dash hp-dashboard-pane');
const bar = (house: House) => house.root().locator('#pane-dash hp-dashboard-pane hp-header-bar');
const toolbar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});

/** the page asks for the dashboard's tab, as a card of another page does; the dock holds it on a tablet */
const open = async (house: House) => {
  await house.page.waitForFunction(() => window.dashFeature !== undefined);
  await house.page.evaluate(() => window.dashFeature.open());
  await expect(house.root().locator('#pane-dash')).toBeVisible();
  await expect(bar(house)).toBeVisible();
};

const items = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]:not([hidden])`)
    .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));
const keys = async (house: House) => (await items(house)).map(i => i.key);

const centre = async (house: House, key: string) => {
  const box = (await house.root().locator(`${GRID} > [data-key="${key}"]`).boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** an item dragged onto another's place, as a finger does it */
const drag = async (house: House, from: string, to: string) => {
  const a = await centre(house, from);
  const b = await centre(house, to);
  await house.page.mouse.move(a.x, a.y);
  await house.page.mouse.down();
  await house.page.mouse.move(b.x, b.y);
  await house.page.mouse.up();
  await house.clock.runFor(100);
};

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const edit = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
  await expect(toolbar(house)).toBeVisible();
};

/** an item's size handle, in the overlay of controls over the grid */
const handle = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"] .handle`);

const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
const lastSave = (house: House) => saves(house).at(-1)!.value as {layouts?: Record<string, Record<string, unknown>>};
const savedOrder = (house: House, page = 'dash') =>
  ((lastSave(house).layouts?.[page]?.[cls()] as {items: Array<{key: string}>} | undefined)?.items ?? []).map(
    i => i.key,
  );

test.describe('the page', () => {
  test('draws the bar over the grid, with the items in the default order', async ({house}) => {
    await open(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Test dashboard'})).toBeVisible();
    await expect(bar(house).getByText('A page of the page grid')).toBeAttached();
    expect(await keys(house)).toEqual(DEFAULT);
    expect(await items(house)).toEqual([
      {key: 'dash.hero', size: 'l'},
      {key: 'dash.lamp', size: 's'},
      {key: 'dash.fan', size: 's'},
      {key: 'dash.chart', size: 'w'},
      {key: 'dash.scenes', size: 'row'},
      {key: 'dash.history', size: 'row'},
    ]);
    // the bar is above the grid, and is no item of it
    const barBox = (await bar(house).boundingBox())!;
    const gridBox = (await house.root().locator(GRID).boundingBox())!;
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(gridBox.y);
    expect(await house.root().locator(`${GRID} > hp-header-bar`).count()).toBe(0);
  });

  test('the page has one h1, the bar’s, and Home keeps its own header row', async ({house}) => {
    await open(house);
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(house.root().getByRole('heading', {level: 1})).toHaveText('Test dashboard');
    // the shell's header row is not drawn on a dashboard pane
    await expect(house.root().locator('header.head')).toHaveCount(0);
    // the header is drawn in its three folded parts, the chips with the bar's, the end and the popups at the foot, and not as a row above the panes
    await expect(house.root().locator('hp-header:not([folded])')).toHaveCount(0);
    await expect(house.root().locator('hp-header[folded]')).toHaveCount(3);
    await house.tab('home');
    await expect(house.root().locator('header.head')).toHaveCount(1);
    await expect(house.root().locator('hp-header[folded]')).toHaveCount(0);
    await expect(house.root().locator('hp-header:not([folded])')).toHaveCount(1);
    // Home's greeting is its title, and no pane has two
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    // a pane that is not a dashboard yet keeps the shell's header row, while one is left (composed.ts)
    const composed = await composedTab(house);
    if (composed !== null) {
      await house.tab(composed);
      await expect(house.root().locator('header.head.slim')).toHaveCount(1);
      await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
      await expect(house.root().getByRole('heading', {level: 1})).toHaveText('Home panel');
    }
  });

  test('the clock and Settings are at the end of the bar, the weather chip is added and the peak chip left out as the bar covers it', async ({
    house,
  }) => {
    await open(house);
    const end = bar(house).locator('hp-header[folded="end"]');
    const chips = bar(house).locator('hp-header[folded="chips"]');
    await expect(end.locator('#gear')).toBeVisible();
    await expect(chips.locator('hp-weather-chip')).toBeAttached();
    await expect(chips.locator('hp-peak-chip')).toHaveCount(0);
    await expect(chips.locator('hp-live-pill')).toBeAttached();
    if (cls() !== 'phone') await expect(end.locator('#clock')).toBeVisible();
    // the bar says its own chips
    await expect(bar(house).getByText('1 chip')).toBeVisible();
    // a bar that says the weather itself leaves the shell's weather chip out
    await house.page.evaluate(() => window.dashFeature.set({covers: ['weather']}));
    await expect(chips.locator('hp-weather-chip')).toHaveCount(0);
    await expect(chips.locator('hp-peak-chip')).toBeAttached();
    await house.page.evaluate(() => window.dashFeature.set({covers: []}));
    await expect(chips.locator('hp-weather-chip')).toBeAttached();
    await expect(chips.locator('hp-peak-chip')).toBeAttached();
  });

  test('the Settings popup hangs from the bar, over the grid, and closes on a tap outside', async ({house}) => {
    await open(house);
    await house.root().locator('#gear').click();
    const popup = house.root().locator('#setpop');
    await expect(popup).toBeVisible();
    const barBox = (await bar(house).boundingBox())!;
    const popBox = (await popup.boundingBox())!;
    expect(popBox.y).toBeGreaterThanOrEqual(barBox.y + barBox.height - 1);
    expect(popBox.x + popBox.width).toBeLessThanOrEqual(barBox.x + barBox.width + 1);
    // over the first card, which it covers: a tap on the popup's own words reaches the popup
    const at = {x: popBox.x + popBox.width / 2, y: popBox.y + 24};
    const hit = await house.page.evaluate(({x, y}) => {
      const el = document.querySelector('home-panel')!.shadowRoot!.elementFromPoint(x, y);
      return !!el?.closest('#setpop');
    }, at);
    expect(hit).toBe(true);
    await house
      .root()
      .locator(`${GRID} > [data-key="dash.chart"]`)
      .click({position: {x: 4, y: 4}, force: true})
      .catch(() => {});
    await house.page.mouse.click(5, 5);
    await expect(popup).toBeHidden();
  });

  test('a row item takes the grid’s width at a height of its own, and the grid has no hole or overflow', async ({
    house,
  }) => {
    await open(house);
    const grid = (await house.root().locator(GRID).boundingBox())!;
    for (const key of ['dash.scenes', 'dash.history']) {
      const box = (await house.root().locator(`${GRID} > [data-key="${key}"]`).boundingBox())!;
      expect(Math.abs(box.width - grid.width), `${key} is as wide as the grid`).toBeLessThan(1.5);
      expect(box.height, `${key} has a height`).toBeGreaterThan(48);
      expect(box.height, `${key} is not a page tall`).toBeLessThan(grid.width);
    }
    // a row chart card has the intrinsic height its stylesheet names, `max(150px, 18cqw)` of the grid's width
    const history = (await house.root().locator(`${GRID} > [data-key="dash.history"]`).boundingBox())!;
    expect(Math.abs(history.height - Math.max(150, 0.18 * grid.width))).toBeLessThan(2);
    // nothing sticks out of the page sideways
    expect(await house.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const last = (await house.root().locator(`${GRID} > [data-key]`).last().boundingBox())!;
    expect(last.x + last.width).toBeLessThanOrEqual(grid.x + grid.width + 1);
  });

  test('a hero card and a group tile at the row size take their intrinsic heights from the grid\u2019s width', async ({
    house,
  }) => {
    await open(house);
    await edit(house);
    // the size handle goes through s, w, l and row: the hero (l) is one tap from row, the lamp (s) three
    await handle(house, 'dash.hero').click();
    for (let i = 0; i < 3; i++) await handle(house, 'dash.lamp').click();
    const sizes = await items(house);
    expect(sizes.find(i => i.key === 'dash.hero')!.size).toBe('row');
    expect(sizes.find(i => i.key === 'dash.lamp')!.size).toBe('row');
    const grid = (await house.root().locator(GRID).boundingBox())!;
    const hero = (await house.root().locator(`${GRID} > [data-key="dash.hero"]`).boundingBox())!;
    const lamp = (await house.root().locator(`${GRID} > [data-key="dash.lamp"]`).boundingBox())!;
    expect(Math.abs(hero.width - grid.width)).toBeLessThan(1.5);
    expect(Math.abs(lamp.width - grid.width)).toBeLessThan(1.5);
    expect(Math.abs(hero.height - Math.max(200, 0.24 * grid.width))).toBeLessThan(2);
    expect(Math.abs(lamp.height - Math.max(120, 0.14 * grid.width))).toBeLessThan(2);
  });

  test('has no accessibility violations', async ({house}) => {
    await open(house);
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
});

test.describe('edit mode', () => {
  test('an admin arranges it: the items wobble, a drag moves one, Done leaves, and the order is saved under the subject’s key', async ({
    house,
  }) => {
    await open(house);
    await edit(house);
    await expect(house.root().locator(GRID)).toHaveAttribute('data-arranging');
    await drag(house, 'dash.fan', 'dash.lamp');
    expect(await keys(house)).toEqual([
      'dash.hero',
      'dash.fan',
      'dash.lamp',
      'dash.chart',
      'dash.scenes',
      'dash.history',
    ]);
    expect(saves(house)).toHaveLength(1);
    expect(saves(house)[0].key).toBe('home_panel');
    expect(savedOrder(house)).toEqual([
      'dash.hero',
      'dash.fan',
      'dash.lamp',
      'dash.chart',
      'dash.scenes',
      'dash.history',
    ]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator(GRID)).not.toHaveAttribute('data-arranging');
    expect(await keys(house)).toEqual(savedOrder(house));
  });

  test.describe('with the house\u2019s other pages and keys saved', () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        dash: true,
        sysdata: {
          home_panel: {
            layouts: {home: {tablet: {items: [{key: 'card:people', size: 'w'}], hidden: []}}},
            dock: {order: ['weather'], hidden: []},
            light_order: ['light.office'],
            a_newer_key: {keep: true},
          },
        },
      },
    });

    test('a save never wipes another page\u2019s key: what Home and the dock had stays', async ({house}) => {
      await open(house);
      await edit(house);
      await drag(house, 'dash.fan', 'dash.lamp');
      const value = lastSave(house) as Record<string, unknown> & {layouts: Record<string, unknown>};
      expect(Object.keys(value.layouts).sort()).toEqual(['dash', 'home']);
      expect(value.layouts.home).toEqual({tablet: {items: [{key: 'card:people', size: 'w'}], hidden: []}});
      expect(value.dock).toEqual({order: ['weather'], hidden: []});
      expect(value.light_order).toEqual(['light.office']);
      expect(value.a_newer_key).toEqual({keep: true});
    });
  });

  test('a hold on an item enters edit mode, as on Home', async ({house}) => {
    await open(house);
    const at = await centre(house, 'dash.lamp');
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(900);
    await house.page.mouse.up();
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(toolbar(house)).toBeVisible();
    expect(saves(house)).toEqual([]);
  });

  test('the size handle gives the next size, and Undo takes the change back', async ({house}) => {
    await open(house);
    await edit(house);
    await handle(house, 'dash.lamp').click();
    expect((await items(house)).find(i => i.key === 'dash.lamp')!.size).toBe('w');
    expect(saves(house)).toHaveLength(1);
    await house.root().getByRole('button', {name: 'Undo'}).click();
    await expect.poll(async () => (await items(house)).find(i => i.key === 'dash.lamp')!.size).toBe('s');
    // the layout saved before the change was none: it is taken away again, never left as an empty list
    expect(lastSave(house).layouts ?? {}).not.toHaveProperty('dash');
  });

  test('Reset this page returns it to the default layout and asks first, naming the page', async ({house}) => {
    await open(house);
    await edit(house);
    await drag(house, 'dash.fan', 'dash.lamp');
    expect(await keys(house)).not.toEqual(DEFAULT);
    await house.root().getByRole('button', {name: 'Reset this page'}).click();
    await expect(house.root().getByRole('dialog')).toContainText(/Reset .* to the panel/);
    await house.root().getByRole('button', {name: 'Reset', exact: true}).click();
    await expect.poll(() => keys(house)).toEqual(DEFAULT);
    expect(lastSave(house).layouts ?? {}).not.toHaveProperty('dash');
  });

  test('another section ends it, and a page that is not one of the grid is not edited', async ({house}) => {
    await open(house);
    await edit(house);
    // Weather is a dashboard too (Dashboards 10): going to it ends the edit of this page, and its own entry edits Weather, never this one
    await house.tab('weather');
    await expect(toolbar(house)).toBeHidden();
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('#pane-weather hp-dashboard-pane')).toHaveAttribute('editing');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(toolbar(house)).toBeHidden();
    // a page that is composed has no entry, while one is left (composed.ts)
    const composed = await composedTab(house);
    if (composed !== null) {
      await house.tab(composed);
      await house.root().locator('#gear').click();
      await expect(house.root().locator('[data-edit]')).toHaveCount(0);
    }
  });

  test('Home is arranged as before, and a save of Home is under its own key', async ({house}) => {
    await house.tab('home');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(saves(house)).toEqual([]);
  });

  test('Add opens the library, and an item added goes at the end and is saved under the subject’s key', async ({
    house,
  }) => {
    await open(house);
    await edit(house);
    await toolbar(house).getByRole('button', {name: 'Add'}).click();
    const library = house.root().locator('hp-library-sheet');
    await expect(library.getByRole('dialog', {name: 'Add to this page'})).toBeVisible();
    await library.locator('.arow[data-key="scene:scene.dinner"]').click();
    await expect.poll(() => keys(house)).toEqual([...DEFAULT, 'scene:scene.dinner']);
    expect(savedOrder(house)).toEqual([...DEFAULT, 'scene:scene.dinner']);
    expect(lastSave(house).layouts?.home).toBeUndefined();
  });

  test.describe('as someone who is not an admin', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, dash: true, admin: false}});

    // spec 41, D10: a hold enters edit mode for themselves alone
    test('a hold enters edit mode, Just me, and Settings has Edit this page', async ({house}) => {
      await open(house);
      await house.root().locator('#gear').click();
      await expect(house.root().locator('[data-edit]')).toHaveCount(1);
      await house.page.keyboard.press('Escape');
      const at = await centre(house, 'dash.lamp');
      await house.page.mouse.move(at.x, at.y);
      await house.page.mouse.down();
      await house.clock.runFor(1_500);
      await house.page.mouse.up();
      await expect(pane(house)).toHaveAttribute('editing');
      await expect(house.root().locator('.editbar .editowner')).toHaveText('Just me');
    });
  });
});

test.describe('reading it back', () => {
  test('after a reload the saved order is what the page shows, and a size is kept', async ({house}) => {
    await open(house);
    await edit(house);
    await drag(house, 'dash.fan', 'dash.lamp');
    await handle(house, 'dash.chart').click();
    await house.root().getByRole('button', {name: 'Done'}).click();
    const order = await items(house);
    const saved = lastSave(house);
    expect(order.map(i => i.key)).toEqual([
      'dash.hero',
      'dash.fan',
      'dash.lamp',
      'dash.chart',
      'dash.scenes',
      'dash.history',
    ]);
    expect(order.find(i => i.key === 'dash.chart')!.size).toBe('l');
    // Home Assistant keeps what was saved, and hands it back at the next load
    await house.page.addInitScript(value => {
      window.SYSDATA = {home_panel: value};
    }, saved);
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    await open(house);
    await expect.poll(() => items(house)).toEqual(order);
  });

  test('a house with nothing saved for the page shows the default, and a saved key of another subject is not read as its layout', async ({
    house,
  }) => {
    await house.page.addInitScript(() => {
      window.SYSDATA = {
        home_panel: {layouts: {climate: {tablet: {items: [{key: 'dash.history', size: 'row'}], hidden: []}}}},
      };
    });
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    await open(house);
    expect(await keys(house)).toEqual(DEFAULT);
  });
});

test.describe('Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, dash: true, design: 'material'}});

  test('draws the same bar and items, and the header is folded into the bar', async ({house}) => {
    await open(house);
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(house.root().locator('header.head')).toHaveCount(0);
    expect(await keys(house)).toEqual(DEFAULT);
    await edit(house);
    await expect(house.root().locator(GRID)).toHaveAttribute('data-arranging');
  });
});
