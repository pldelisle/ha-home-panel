// Remove, Undo and Reset this page on Home (spec 40, ticket C8): a remove badge on each item in edit mode, the edit bar's Undo (the last twenty changes, emptied on leaving) and Reset this page, which asks first.
// Driven as a person drives it; what is read back is the page, the toast, the live region and the system data the harness logs. Every spec here runs with Reduce Motion unless it says otherwise, so an item leaves at once.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');
/** the card these specs hold, move and remove: Who's home on a phone; a tablet has none (the header's people say it), so the smart stack under the weather card there */
const ITEM = () => (cls() === 'phone' ? 'card:people' : 'card:stack');
const ITEM_NAME = () => (cls() === 'phone' ? "Who's home" : 'Smart stack');

const pane = (house: House) => house.root().locator('hp-home-pane');
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const undo = (house: House) => bar(house).getByRole('button', {name: 'Undo'});
const reset = (house: House) => bar(house).getByRole('button', {name: 'Reset this page'});
const toast = (house: House) => house.root().locator('hp-toast #toast');
/** an item's controls are the overlay's: its remove badge is one of them */
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
const badge = (house: House, key: string) => controls(house, key).locator('.badge');

const items = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els =>
      els
        .filter(el => el.getAttribute('data-key') !== 'heading:rooms')
        .map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})),
    );
const keys = async (house: House) => (await items(house)).map(i => i.key);

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const enter = async (house: House) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
};

type Saved = {items: {key: string; size: string}[]; hidden: string[]} | undefined;
/** what the house has saved for this screen's class on Home, from the last write the panel sent (undefined: none) */
const saved = (house: House): {writes: number; layout: Saved; classes: string[]} => {
  const writes = house.ws.filter(m => m.type === 'frontend/set_system_data');
  const last = writes.at(-1) as {value: {layouts?: {home?: Record<string, Saved>}}} | undefined;
  const home = last?.value.layouts?.home;
  return {writes: writes.length, layout: home?.[cls()], classes: Object.keys(home ?? {})};
};

/** a drag of an item onto another's place, with the arrow key: one place earlier */
const moveEarlier = async (house: House, key: string) => {
  await house.root().locator(`#hhome > [data-key="${key}"]`).focus();
  await house.page.keyboard.press('ArrowLeft');
};

test.describe('the remove badge', () => {
  test('each item has one at its top left, a 44 px target named for the item, and none shows outside edit mode', async ({
    house,
  }) => {
    await house.tab('home');
    await expect(house.root().locator('hp-item-controls')).toHaveCount(0);
    await enter(house);
    const shown = await keys(house);
    await expect(house.root().locator('hp-item-controls .box:not([hidden]) .badge')).toHaveCount(shown.length);
    const target = badge(house, ITEM());
    await expect(target).toHaveAccessibleName(`Remove ${ITEM_NAME()}`);
    const item = (await house.root().locator(`#hhome > [data-key="${ITEM()}"]`).boundingBox())!;
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // the target straddles the item's top left corner, 12px past it (its 32px disc 6px out), the menu button's the top right: the discs do not cover the first letters of a title. The disc stays on the screen
    expect(Math.abs(box.x - (item.x - 12))).toBeLessThanOrEqual(3);
    expect(Math.abs(box.y - (item.y - 12))).toBeLessThanOrEqual(3);
    expect(box.x + 6, 'the disc is on the screen').toBeGreaterThanOrEqual(0);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(house.root().locator('hp-item-controls')).toHaveCount(0);
  });

  test('the menu button and the badge are not stops of the Tab key (the item\u2019s Enter has the menu), and the menu\u2019s Remove removes too', async ({
    house,
  }) => {
    await enter(house);
    const before = await keys(house);
    const box = controls(house, ITEM());
    await expect(box.locator('.menu-btn')).toHaveAttribute('tabindex', '-1');
    await expect(box.locator('.badge')).toHaveAttribute('tabindex', '-1');
    await expect(box.locator('button:not([tabindex="-1"])')).toHaveCount(0);
    await box.locator('.menu-btn').click();
    await box.getByRole('menuitem', {name: 'Remove'}).click();
    await expect.poll(() => keys(house)).toEqual(before.filter(k => k !== ITEM()));
    await expect.poll(() => saved(house).layout?.hidden).toEqual([ITEM()]);
    await expect(undo(house)).toBeEnabled();
  });

  test('a resize is a change Undo takes back', async ({house}) => {
    await enter(house);
    const before = await items(house);
    const target = before.find(i => i.key === ITEM())!;
    await controls(house, ITEM()).locator('.handle').click();
    await expect.poll(async () => (await items(house)).find(i => i.key === ITEM())?.size).not.toBe(target.size);
    await expect(undo(house)).toBeEnabled();
    await undo(house).click();
    await expect.poll(() => items(house)).toEqual(before);
    await expect(undo(house)).toBeDisabled();
  });

  test('a tap removes the item and saves it removed: out of the items, in hidden, for every screen of the class', async ({
    house,
  }) => {
    await enter(house);
    const before = await keys(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => keys(house)).toEqual(before.filter(k => k !== ITEM()));
    await expect.poll(() => saved(house).layout?.hidden).toEqual([ITEM()]);
    const {layout, classes} = saved(house);
    expect(layout?.items.map(i => i.key)).not.toContain(ITEM());
    expect(classes).toEqual([cls()]);
    // the live region says it, and the toast offers it back
    await expect(live(house)).toHaveText('Removed, undo available');
    await expect(toast(house)).toContainText('Removed');
    await expect(toast(house).getByRole('button', {name: 'Undo'})).toBeVisible();
    await expect(undo(house)).toBeEnabled();
    // the badge went with the item
    await expect(controls(house, ITEM())).toHaveCount(0);
  });

  test('focus goes to the item that takes the removed one’s place', async ({house}) => {
    await enter(house);
    const before = await keys(house);
    const at = before.indexOf(ITEM());
    await badge(house, ITEM()).focus();
    await house.page.keyboard.press('Enter');
    await expect(house.root().locator(`#hhome > [data-key="${before[at + 1]}"]`)).toBeFocused();
  });

  test('a removed default item stays removed after a reload and when the house gets a new device', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => saved(house).layout?.hidden).toEqual([ITEM()]);
    const kept = await keys(house);
    await house.root().getByRole('button', {name: 'Done'}).click();
    // a new device arrives: Home Assistant says a new state, and the page is read again
    await house.setState('lock.charger_lock', {state: 'locked'});
    await house.setState('light.new_lamp', {state: 'on', attributes: {friendly_name: 'New lamp'}});
    await house.tab('lights');
    await house.tab('home');
    const now = await keys(house);
    expect(now).not.toContain(ITEM());
    for (const key of kept) expect(now, `${key} is still on the page`).toContain(key);
    await expect(live(house)).not.toHaveText('Removed, undo available');
  });

  test('a save Home Assistant refuses puts the item back, and nothing is offered to undo', async ({house}) => {
    await enter(house);
    const before = await keys(house);
    await house.failNext('set_system_data');
    await badge(house, ITEM()).click();
    await expect(toast(house)).toContainText("Couldn't save the layout: the save failed on purpose");
    await expect.poll(() => keys(house)).toEqual(before);
    await expect(undo(house)).toBeDisabled();
    await expect(live(house)).not.toHaveText('Removed, undo available');
  });

  test('with motion allowed the item fades before it goes (180 ms)', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await enter(house);
    const item = house.root().locator(`#hhome > [data-key="${ITEM()}"]`);
    // the page's clock runs, so what the item looks like the moment it is marked is recorded as it happens
    await item.evaluate(el => {
      (window as unknown as {seen: string[]}).seen = [];
      new MutationObserver(() => {
        const style = getComputedStyle(el);
        (window as unknown as {seen: string[]}).seen.push(
          `${el.hasAttribute('data-leaving')} ${style.transitionDuration} ${style.animationName}`,
        );
      }).observe(el, {attributes: true, attributeFilter: ['data-leaving']});
    });
    await badge(house, ITEM()).click();
    // while it fades its controls are gone
    await expect(controls(house, ITEM())).toBeHidden();
    await expect(item).toHaveCount(0);
    expect(await house.page.evaluate(() => (window as unknown as {seen: string[]}).seen[0])).toBe('true 0.18s none');
    await expect.poll(() => saved(house).writes).toBe(1);
  });
});

test.describe('Undo', () => {
  test('is disabled with nothing to take back, takes back a removal, and is disabled again', async ({house}) => {
    await enter(house);
    await expect(undo(house)).toBeDisabled();
    const before = await keys(house);
    await badge(house, ITEM()).click();
    await expect(undo(house)).toBeEnabled();
    await undo(house).click();
    await expect.poll(() => keys(house)).toEqual(before);
    // what was saved before the removal was nothing: the page's class is no longer saved at all
    await expect.poll(() => saved(house).layout).toBeUndefined();
    expect(saved(house).classes).toEqual([]);
    await expect(live(house)).toHaveText('Change undone');
    await expect(undo(house)).toBeDisabled();
    // focus did not fall to the page when the button was disabled
    await expect(reset(house)).toBeFocused();
  });

  test('takes back the last change first, a move and then a removal, down the stack', async ({house}) => {
    await enter(house);
    const start = await keys(house);
    await moveEarlier(house, ITEM());
    const moved = [...start];
    const at = start.indexOf(ITEM());
    moved.splice(at - 1, 0, ...moved.splice(at, 1));
    await expect.poll(() => keys(house)).toEqual(moved);
    await expect.poll(() => saved(house).writes).toBe(1);
    await badge(house, 'card:weather').click();
    await expect.poll(() => keys(house)).toEqual(moved.filter(k => k !== 'card:weather'));
    await undo(house).click();
    await expect.poll(() => keys(house)).toEqual(moved);
    await expect(undo(house)).toBeEnabled();
    await undo(house).click();
    await expect.poll(() => keys(house)).toEqual(start);
    await expect(undo(house)).toBeDisabled();
  });

  test('the toast’s Undo takes back the removal and closes the toast', async ({house}) => {
    await enter(house);
    const before = await keys(house);
    await badge(house, ITEM()).click();
    await toast(house).getByRole('button', {name: 'Undo'}).click();
    await expect.poll(() => keys(house)).toEqual(before);
    await expect(toast(house)).toBeHidden();
    await expect(undo(house)).toBeDisabled();
    // the toast's own Undo is not a tap on the toast: nothing else was dismissed or run
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('the toast’s Undo is where the finger lands until it lifts: a press on it does not move the toast', async ({
    house,
  }) => {
    await enter(house);
    const before = await keys(house);
    await badge(house, ITEM()).click();
    const action = toast(house).getByRole('button', {name: 'Undo'});
    await expect(action).toBeVisible();
    // a press takes a moment, and a browser that is slower between the press and the lift (WebKit's, #997) lets the page redraw in it
    const at = (await action.boundingBox())!;
    const x = at.x + at.width / 2;
    const y = at.y + at.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.page.waitForTimeout(400);
    expect(await action.boundingBox(), 'the toast stayed where the press began').toEqual(at);
    await house.page.mouse.up();
    await expect.poll(() => keys(house)).toEqual(before);
    await expect(toast(house)).toBeHidden();
  });

  test('the toast stands above the edit bar, however many rows the bar wraps into, and not over Add, Undo, Reset or Done', async ({
    house,
  }) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect(toast(house).getByRole('button', {name: 'Undo'})).toBeVisible();
    // the toast's own box is the pill inside the host
    const pill = (await house.root().locator('hp-toast #toast').boundingBox())!;
    const box = (await bar(house).boundingBox())!;
    expect(pill.y + pill.height, 'the toast ends above the bar').toBeLessThanOrEqual(box.y + 1);
    // a narrow phone's bar wraps into two rows, which the toast's fixed lift of one row's height let it cover; the row that says whose layout
    // it is (For everyone or Just me, spec 41 D10) is a row of its own under the buttons and is not counted
    const owner = async () => (await bar(house).locator('.editowner').boundingBox())!.height + 8;
    expect(box.height - (await owner()), 'the buttons are two rows at most').toBeLessThan(2 * 44 + 8 + 2 * 6 + 2);
    // and at the phone's own width the four buttons of English share one row (the bundled font, which sets their widths, is loaded first)
    if (test.info().project.name.startsWith('phone')) {
      await fontsLoaded(house);
      await expect
        .poll(async () => (await bar(house).boundingBox())!.height - (await owner()))
        .toBeLessThan(44 + 2 * 6 + 2);
    }
  });

  test('the toast’s Undo, left until something else was done, takes back nothing', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    const withToast = toast(house).getByRole('button', {name: 'Undo'});
    await expect(withToast).toBeVisible();
    await badge(house, 'card:weather').click();
    // the second removal's toast replaced the first one's, and its Undo takes back the second
    await withToast.click();
    await expect.poll(() => keys(house)).toContain('card:weather');
    await expect(undo(house)).toBeEnabled();
    expect(await keys(house)).not.toContain(ITEM());
  });

  test('a refused save leaves the stack as it was', async ({house}) => {
    await enter(house);
    const removed = (await keys(house)).filter(k => k !== ITEM());
    await badge(house, ITEM()).click();
    await expect.poll(() => keys(house)).toEqual(removed);
    await house.failNext('set_system_data');
    await undo(house).click();
    await expect(toast(house)).toContainText("Couldn't save the layout");
    await expect.poll(() => keys(house)).toEqual(removed);
    await expect(undo(house)).toBeEnabled();
  });

  test('is emptied by leaving: Done, and the next edit has nothing to take back', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect(undo(house)).toBeEnabled();
    await house.root().getByRole('button', {name: 'Done'}).click();
    await enter(house);
    await expect(undo(house)).toBeDisabled();
  });

  test('keeps the last twenty changes', async ({house}) => {
    await enter(house);
    const start = await keys(house);
    // twenty-two moves of one item, back and forth with the arrow keys
    const people = house.root().locator(`#hhome > [data-key="${ITEM()}"]`);
    await people.focus();
    for (let i = 0; i < 22; i++) {
      await house.page.keyboard.press(i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight');
      await expect.poll(() => saved(house).writes).toBe(i + 1);
    }
    for (let i = 0; i < 20; i++) await undo(house).click();
    await expect(undo(house)).toBeDisabled();
    // twenty undone of twenty-two: the first two moves (left, then right) are the ones that could not be taken back, and they cancel out
    expect(await keys(house)).toEqual(start);
  });
});

test.describe('Reset this page', () => {
  test('asks first; Escape cancels, nothing is saved and focus returns to Reset', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => saved(house).writes).toBe(1);
    await reset(house).click();
    const dialog = house.root().locator('hp-dialog dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading')).toHaveText("Reset Home to the panel's layout?");
    await expect(dialog.getByRole('button', {name: 'Reset'})).toBeVisible();
    await expect(dialog.getByRole('button', {name: 'Cancel'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(reset(house)).toBeFocused();
    expect(saved(house).writes).toBe(1);
    // Escape closed the dialog and only the dialog: the page is still being edited
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('Cancel also changes nothing', async ({house}) => {
    await enter(house);
    await reset(house).click();
    await house.root().locator('hp-dialog dialog[open]').getByRole('button', {name: 'Cancel'}).click();
    await expect(house.root().locator('hp-dialog dialog[open]')).toBeHidden();
    await expect(reset(house)).toBeFocused();
    expect(saved(house).writes).toBe(0);
  });

  test('Reset saves the page’s class with no layout, the key removed and not an empty list, and the panel’s page comes back', async ({
    house,
  }) => {
    await house.tab('home');
    const composed = await items(house);
    await enter(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => saved(house).writes).toBe(1);
    await moveEarlier(house, (await keys(house))[1]);
    await expect.poll(() => saved(house).writes).toBe(2);
    await reset(house).click();
    await house.root().locator('hp-dialog dialog[open]').getByRole('button', {name: 'Reset'}).click();
    await expect.poll(() => saved(house).writes).toBe(3);
    await expect.poll(() => items(house)).toEqual(composed);
    const last = house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as {
      value: {layouts?: Record<string, Record<string, unknown>>};
    };
    expect(Object.keys(last.value.layouts?.home ?? {})).not.toContain(cls());
    expect(JSON.stringify(last.value)).not.toContain('"items":[]');
    await expect(live(house)).toHaveText('Page reset');
    await expect(reset(house)).toBeFocused();
  });

  test('can be undone: the layout from before the Reset is saved again', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => saved(house).writes).toBe(1);
    const arranged = await keys(house);
    await reset(house).click();
    await house.root().locator('hp-dialog dialog[open]').getByRole('button', {name: 'Reset'}).click();
    await expect.poll(() => keys(house)).toContain(ITEM());
    await undo(house).click();
    await expect.poll(() => keys(house)).toEqual(arranged);
    await expect.poll(() => saved(house).layout?.hidden).toEqual([ITEM()]);
  });

  test('on a page with nothing saved it changes nothing and writes nothing', async ({house}) => {
    await enter(house);
    await reset(house).click();
    await house.root().locator('hp-dialog dialog[open]').getByRole('button', {name: 'Reset'}).click();
    // nothing was written, so nothing is said: the live region still has what it said last
    await house.clock.runFor(200);
    await expect(live(house)).toHaveText('Edit mode');
    expect(saved(house).writes).toBe(0);
    await expect(undo(house)).toBeDisabled();
  });
});

test.describe('another class and a newer panel’s keys', () => {
  const one = {items: [{key: 'card:weather', size: 'l'}], hidden: []};
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      sysdata: {
        home_panel: {
          future: {a: 1},
          layouts: {
            home: {phone: one, tablet: one},
            lights: {phone: {items: [{key: 'light:x', size: 's'}], hidden: []}},
          },
        },
      },
    },
  });

  test('Reset takes only this screen’s class away', async ({house}) => {
    await enter(house);
    await badge(house, ITEM()).click();
    await expect.poll(() => saved(house).writes).toBe(1);
    await reset(house).click();
    await house.root().locator('hp-dialog dialog[open]').getByRole('button', {name: 'Reset'}).click();
    await expect.poll(() => saved(house).writes).toBe(2);
    const last = house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as {
      value: {future: unknown; layouts: {home: Record<string, unknown>; lights: unknown}};
    };
    expect(Object.keys(last.value.layouts.home)).toEqual([cls() === 'phone' ? 'tablet' : 'phone']);
    expect(last.value.layouts.lights).toBeTruthy();
    expect(last.value.future).toEqual({a: 1});
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the bar, the badge, the toast, the dialog and what a screen reader hears are in French', async ({house}) => {
    await enter(house);
    const frBar = house.root().getByRole('toolbar', {name: 'Modification de la page'});
    await expect(frBar.getByRole('button', {name: 'Défaire'})).toBeDisabled();
    await house.root().locator('hp-item-controls .box:not([hidden]) .badge').first().click();
    await expect(live(house)).toHaveText('Retiré, annulation possible');
    await expect(toast(house)).toContainText('Retiré');
    await expect(toast(house).getByRole('button', {name: 'Défaire'})).toBeVisible();
    await frBar.getByRole('button', {name: 'Réinitialiser cette page'}).click();
    const dialog = house.root().locator('hp-dialog dialog[open]');
    await expect(dialog.getByRole('heading')).toHaveText('Réinitialiser Maison à la disposition du panneau ?');
    await dialog.getByRole('button', {name: 'Réinitialiser'}).click();
    await expect(live(house)).toHaveText('Page réinitialisée');
  });
});

test('axe finds nothing serious in edit mode with the badges and the open question', async ({house}) => {
  await enter(house);
  await reset(house).click();
  await expect(house.root().locator('hp-dialog dialog[open]')).toBeVisible();
  const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(
    violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
  ).toEqual([]);
});
