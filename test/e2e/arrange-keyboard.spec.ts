// Arrange 17 (spec 40, ticket C17): the whole of edit mode with no pointer. A person who cannot use one enters from the Settings popup, moves an item with the arrow keys, resizes it from its menu, adds from the
// library and leaves with Escape, every key a real one (Tab, Enter, the arrows, Escape) from a page nobody has clicked. What is read back is the page, the focus and what a screen reader hears. A walk
// that needs more than a handful of Tab presses to reach a control is a finding: `tabTo` gives it `MAX_TABS`, and the item controls' own stops (a menu button and a badge on each of the page's items, which the item's
// Enter and its menu already do) are not part of the walk.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import type {Locator} from '@playwright/test';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the most Tab presses a walk to one control may take: Home has a dozen items, each a stop of its own, and the bar comes after them */
const MAX_TABS = 24;

const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');
/** the card these specs hold, move and remove: Who's home on a phone; a tablet has none (the header's people say it), so the smart stack under the weather card there */
const ITEM = () => (cls() === 'phone' ? 'card:people' : 'card:stack');
const ITEM_NAME = () => (cls() === 'phone' ? "Who's home" : 'Smart stack');
const pane = (house: House) => house.root().locator('hp-home-pane');
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const item = (house: House, key: string) => house.root().locator(`#hhome > [data-key="${key}"]`);
const menuOf = (house: House, key: string) =>
  house.root().locator(`hp-item-controls .box[data-key="${key}"]`).getByRole('menu');
const libraryDialog = (house: House) =>
  house.root().locator('hp-library-sheet').getByRole('dialog', {name: 'Add to this page'});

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

const isFocused = (target: Locator) => target.evaluate(el => el.matches(':focus'));

/** Tab until `target` has the focus, at most `max` presses: how many it took, or a failure that says each stop the focus made */
const tabTo = async (house: House, target: Locator, max = MAX_TABS) => {
  const where = () =>
    house.page.evaluate(() => {
      let a: Element | null = document.activeElement;
      let last = '';
      while (a) {
        last = `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ''} ${a.getAttribute('aria-label') ?? (a.textContent ?? '').trim().slice(0, 30)}`;
        a = (a as unknown as {shadowRoot?: ShadowRoot}).shadowRoot?.activeElement ?? null;
      }
      return last;
    });
  const stops: string[] = [];
  for (let presses = 1; presses <= max; presses++) {
    await house.page.keyboard.press('Tab');
    if (await isFocused(target)) return presses;
    stops.push(await where());
  }
  throw new Error(`${max} Tab presses did not reach ${String(target)}; the focus went to: ${stops.join(' | ')}`);
};

const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
const savedHome = (house: House) =>
  (
    saves(house).at(-1) as
      {value: {layouts: {home: Record<string, {items: {key: string; size: string}[]; hidden: string[]}>}}} | undefined
  )?.value.layouts.home[cls()];

test('enter from the Settings popup, move with the arrows, resize from the menu, add from the library and leave with Escape: no pointer', async ({
  house,
}) => {
  await expect(pane(house)).toBeVisible();
  const before = await keys(house);

  // The walk starts at Settings, whatever the header holds before it (the live pill, while an activity runs); that Tab reaches Settings, and that Tab leaves the pill, are the test that follows
  const gear = house.root().locator('#gear');
  await gear.focus();
  await house.page.keyboard.press('Enter');
  const entry = house.root().locator('[data-edit]');
  await expect(entry).toBeVisible();
  await tabTo(house, entry);
  await house.page.keyboard.press('Enter');
  await expect(pane(house)).toHaveAttribute('editing');
  await expect(live(house)).toHaveText('Edit mode');
  await expect(house.root().locator('#setpop')).toBeHidden();

  // the arrow keys move the item that has the focus, and it keeps it
  const people = item(house, ITEM());
  await tabTo(house, people);
  const at = before.indexOf(ITEM());
  await house.page.keyboard.press('ArrowRight');
  const moved = [...before];
  moved.splice(at + 1, 0, ...moved.splice(at, 1));
  await expect.poll(() => keys(house)).toEqual(moved);
  await expect(people).toBeFocused();
  await expect(live(house)).toHaveText(`${ITEM_NAME()}, position ${at + 2} of ${before.length}`);
  expect(
    savedHome(house)
      ?.items.map(i => i.key)
      .slice(0, moved.length),
  ).toEqual(moved);

  // Enter opens its menu with the focus in it; the arrows go down to a size, Enter picks it and the focus is the item's again
  const size = (await items(house)).find(i => i.key === ITEM())!.size;
  // another size the card takes: Who's home goes between wide and a full row, the stack between small, wide and large
  const other = cls() === 'phone' ? (size === 'w' ? 'row' : 'w') : size === 'w' ? 's' : 'w';
  const word = {s: 'Small', w: 'Wide', row: 'Full row'}[other];
  await house.page.keyboard.press('Enter');
  const menu = menuOf(house, ITEM());
  await expect(menu).toBeVisible();
  const entryFor = menu.getByRole('menuitemradio', {name: word});
  for (let down = 0; down < 6 && !(await isFocused(entryFor)); down++) await house.page.keyboard.press('ArrowDown');
  await expect(entryFor).toBeFocused();
  await house.page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(people).toBeFocused();
  await expect.poll(async () => (await items(house)).find(i => i.key === ITEM())!.size).toBe(other);
  await expect(live(house)).toHaveText(`${ITEM_NAME()}, ${word.toLowerCase()}`);

  // the edit bar is a few Tabs on: Add opens the library, whose first stop is its search field; a row is a button, Enter adds it and the sheet stays open
  const add = bar(house).getByRole('button', {name: 'Add'});
  await tabTo(house, add);
  await house.page.keyboard.press('Enter');
  await expect(libraryDialog(house)).toBeVisible();
  // the list is long, and each row a stop: a person types a few letters of the name, and the rows that are left are the next stops
  const search = house.root().locator('hp-library-sheet').getByRole('searchbox', {name: 'Search'});
  await tabTo(house, search);
  await house.page.keyboard.type('dinner');
  const scene = house.root().locator('hp-library-sheet .arow[data-key="scene:scene.dinner"]');
  await tabTo(house, scene, 3);
  await house.page.keyboard.press('Enter');
  await expect(house.root().locator('hp-library-sheet [role="status"][aria-live]')).toHaveText('Added Dinner');
  await expect.poll(async () => (await keys(house)).at(-1)).toBe('scene:scene.dinner');
  expect(savedHome(house)?.items.at(-1)).toEqual({key: 'scene:scene.dinner', size: 's'});

  // the first Escape closes the library and gives the focus back to Add; the second leaves edit mode and says so
  await house.page.keyboard.press('Escape');
  await expect(libraryDialog(house)).toBeHidden();
  await expect(pane(house)).toHaveAttribute('editing');
  await expect(add).toBeFocused();
  await house.page.keyboard.press('Escape');
  await expect(pane(house)).not.toHaveAttribute('editing');
  await expect(live(house)).toHaveText('Done');
  await expect(bar(house)).toBeHidden();
  // the focus was on a button of the bar, which is gone: it goes to the page, as Done and entering put it there, and not to the top of the document
  await expect(house.root().locator('#pane-home')).toBeFocused();
});

// Settings is the stop after the header's chips: Shift+Tab from the Home tab, which follows it, and a Tab from the live pill, which a house with an activity draws before it
test('Settings is a stop of Tab, after the live pill and before the dock', async ({house}) => {
  await expect(pane(house)).toBeVisible();
  const gear = house.root().locator('#gear');
  await house.root().locator('#tab-home').focus();
  await house.page.keyboard.press('Shift+Tab');
  await expect(gear).toBeFocused();
  const pill = house.root().locator('hp-live-pill button');
  await expect(pill).toBeVisible();
  await pill.focus();
  await house.page.keyboard.press('Tab');
  await expect(gear).toBeFocused();
});

test('entering, Done and Escape put the focus on the page without scrolling it: the header and the item the person looked at stay where they were', async ({
  house,
}) => {
  await expect(pane(house)).toBeVisible();
  // the page is scrolled before each, so that a focus that scrolls to the top (or anywhere) is a change; a click that is dispatched does not scroll its target into view as a real one does
  const at = 120;
  const scrollTo = async () => {
    await house.page.evaluate(y => window.scrollTo(0, y), at);
    expect(await house.page.evaluate(() => window.scrollY), 'the page can be scrolled').toBe(at);
  };
  const scrolled = () => house.page.evaluate(() => window.scrollY);
  const enter = async () => {
    await house.root().locator('#gear').dispatchEvent('click');
    await house.root().locator('[data-edit]').dispatchEvent('click');
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(house.root().locator('#pane-home')).toBeFocused();
  };
  await scrollTo();
  await enter();
  expect(await scrolled(), 'entering').toBe(at);
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(pane(house)).not.toHaveAttribute('editing');
  await expect(house.root().locator('#pane-home')).toBeFocused();
  expect(await scrolled(), 'Done').toBe(at);
  await enter();
  await scrollTo();
  await house.page.keyboard.press('Escape');
  await expect(pane(house)).not.toHaveAttribute('editing');
  await expect(house.root().locator('#pane-home')).toBeFocused();
  expect(await scrolled(), 'Escape').toBe(at);
});

// With the menu button and the badge out of the Tab order, a person has to be told what an item does: a hint every item is described by, the same words shown above the bar while an item has the focus (as the dock's are),
// and a click with no pointer (a screen reader's activation of the focused item, `detail` 0) opening its menu, since a browse mode's Enter is that click and not a key.
test.describe('the item says what a key does', () => {
  const unit = (house: House) => item(house, ITEM());
  const edit = async (house: House) => {
    await expect(pane(house)).toBeVisible();
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(pane(house)).toHaveAttribute('editing');
  };

  test('every item is described by the hint, which is also shown above the bar while an item has the focus', async ({
    house,
  }) => {
    await edit(house);
    const id = await unit(house).getAttribute('aria-describedby');
    expect(id, 'the item points at its hint').toBeTruthy();
    await expect(house.root().locator(`[id="${id}"]`)).toHaveText('Enter for the menu, arrow keys to move');
    for (const key of await keys(house)) await expect(item(house, key)).toHaveAttribute('aria-describedby', id!);
    // shown for the sighted keyboard user while an item has the focus, and gone when it does not
    const shown = house.root().locator('.edithint');
    await expect(shown).toHaveCount(0);
    await unit(house).focus();
    await expect(shown).toHaveText('Enter for the menu, arrow keys to move');
    await house.root().getByRole('button', {name: 'Done'}).focus();
    await expect(shown).toHaveCount(0);
    // leaving takes the description back
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(unit(house)).not.toHaveAttribute('aria-describedby');
  });

  test('a click with no pointer on the focused item opens its menu, and a click with one does not', async ({house}) => {
    await edit(house);
    const menu = menuOf(house, ITEM());
    // a mouse click on an item is the start of a drag that did not move: nothing opens
    const at = (await unit(house).boundingBox())!;
    await house.page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(menu).toBeHidden();
    // a screen reader's activation is a click with `detail` 0
    await unit(house).dispatchEvent('click');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});
    test('the hint is in French', async ({house}) => {
      await edit(house);
      const id = await unit(house).getAttribute('aria-describedby');
      await expect(house.root().locator(`[id="${id}"]`)).toHaveText('Entrée pour le menu, flèches pour déplacer');
      await unit(house).focus();
      await expect(house.root().locator('.edithint')).toHaveText('Entrée pour le menu, flèches pour déplacer');
    });
  });
});

// A custom page (#702) is made, renamed and deleted with no pointer: the + button is a Tab stop, the editor and the question are dialogs with a Save and a Delete a key reaches, and the menu key on the page's dock
// button opens its menu (the same entries the badge at its corner opens). The live region says each. A phone's page is a cell of More, whose menu button the page's own spec covers, so the page's own menu is a tablet's.
test.describe('a custom page', () => {
  const editor = (house: House) => house.root().locator('hp-page-editor').getByRole('dialog');
  const pageButton = (house: House) => house.root().locator('.rtab[data-tab^="page:"]');

  test('is added, renamed and deleted with the keyboard, and each is said', async ({house}) => {
    const add = house.root().locator('#addtab');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(add).toBeVisible();

    // the + button follows the last button of the dock in the Tab order
    await house.root().locator('.rtab[data-unit]:visible').last().focus();
    await house.page.keyboard.press('Tab');
    await expect(add).toBeFocused();
    await house.page.keyboard.press('Enter');
    await expect(editor(house)).toBeVisible();
    const name = house.root().locator('hp-page-editor').getByLabel('Name');
    await name.focus();
    await house.page.keyboard.type('Den');
    const save = editor(house).getByRole('button', {name: 'Save'});
    await tabTo(house, save, 40);
    await house.page.keyboard.press('Enter');
    await expect(libraryDialog(house)).toBeVisible();
    // said in the library's own region: the sheet is open over the page, and the frame's is behind it
    await expect(house.root().locator('hp-library-sheet [role="status"][aria-live]')).toHaveText('Page added: Den');
    await house.page.keyboard.press('Escape');
    await expect(libraryDialog(house)).toBeHidden();

    // the phone reaches its pages in the More sheet, so what follows is a tablet's
    if (cls() === 'phone') return;
    // the menu key on the page's button
    await pageButton(house).focus();
    await house.page.keyboard.press('ContextMenu');
    const menu = house.root().locator('hp-page-menu').getByRole('menu', {name: 'Options for Den'});
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await house.page.keyboard.press('Enter');
    await expect(editor(house)).toBeVisible();
    await name.focus();
    await house.page.keyboard.press('Control+a');
    await house.page.keyboard.type('Study');
    await tabTo(house, save, 40);
    await house.page.keyboard.press('Enter');
    await expect(live(house)).toHaveText('Page renamed: Study');
    await expect(pageButton(house)).toBeFocused();

    // Delete is asked first, and the question's own buttons are reached with Tab
    await house.page.keyboard.press('ContextMenu');
    const studyMenu = house.root().locator('hp-page-menu').getByRole('menu', {name: 'Options for Study'});
    await expect(studyMenu).toBeVisible();
    // each key waits for the focus to be where the one before left it: an arrow pressed before the menu has given its first entry the focus is lost
    await expect(studyMenu.getByRole('menuitem').first()).toBeFocused();
    await house.page.keyboard.press('ArrowDown');
    await expect(studyMenu.getByRole('menuitem', {name: 'Delete'})).toBeFocused();
    await house.page.keyboard.press('Enter');
    const ask = house.root().getByRole('dialog', {name: 'Delete Study?'});
    await expect(ask).toBeVisible();
    await tabTo(house, ask.getByRole('button', {name: 'Delete'}), 6);
    await house.page.keyboard.press('Enter');
    await expect(live(house)).toHaveText('Page deleted: Study');
    await expect(pageButton(house)).toHaveCount(0);
  });
});

// Every page that is arranged says what a key does, not Home alone: Lights draws its blocks in a root of its own, and the Devices page is the registry's dashboard grid.
test.describe('every arranged page describes its items', () => {
  for (const name of ['lights', 'devices', 'auto'] as const) {
    test(`${name}: the hint, the visible hint and a click with no pointer`, async ({house}) => {
      if (name === 'devices') {
        // a plug and a lock with no area: the plug has no other home, so the tab shows
        await house.setState('switch.shed_plug', {
          state: 'on',
          attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
        });
        await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
      }
      if ((name === 'devices' || name === 'auto') && cls() === 'phone') {
        await house.root().locator('#moretab').click();
        await house.root().locator(`#morelist hp-stat-tile[key="${name}"] button`).click();
      } else await house.tab(name);
      const grid = house.root().locator(`#pane-${name} hp-page-grid`).first();
      await expect(grid).toBeVisible();
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await expect(grid).toHaveAttribute('data-arranging');
      const unit = grid.locator(':scope > [data-key][tabindex="0"]').first();
      await expect(unit).toBeVisible();
      // the description is an element of the tree the unit is in, with the words
      const said = await unit.evaluate(el => {
        const id = el.getAttribute('aria-describedby');
        return id ? ((el.getRootNode() as Document | ShadowRoot).getElementById(id)?.textContent ?? null) : null;
      });
      expect(said).toBe('Enter for the menu, arrow keys to move');
      // the badge and the menu button straddle the unit's top corners, as on Home: they do not cover the first letters of a title
      const key = (await unit.getAttribute('data-key'))!;
      const at = (await unit.boundingBox())!;
      const badge = (await house.root().locator(`hp-item-controls .box[data-key="${key}"] .badge`).boundingBox())!;
      expect(Math.abs(badge.x - (at.x - 12)), 'the badge is 12px past the left edge').toBeLessThanOrEqual(3);
      expect(Math.abs(badge.y - (at.y - 12)), 'and 12px above the top').toBeLessThanOrEqual(3);
      // shown above the bar while the unit has the focus
      const shown = house.root().locator('.edithint');
      await expect(shown).toHaveCount(0);
      await unit.focus();
      await expect(shown).toHaveText('Enter for the menu, arrow keys to move');
      // a click with no pointer opens its menu
      await unit.dispatchEvent('click');
      await expect(menuOf(house, key)).toBeVisible();
    });
  }
});
