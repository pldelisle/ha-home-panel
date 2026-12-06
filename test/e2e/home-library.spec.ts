// The library on Home (spec 40, ticket C9): the edit bar's Add opens a sheet of everything the page can have (Cards, Rooms, Scenes); a tap adds one at the end in its default size, saves it, says "Added Kitchen" and leaves the
// sheet open; what the page has shows a check mark; the search narrows every group. Driven as a person drives it; what is read back is the page, the sheet, its live region and the system data the harness logs.
// Every spec runs with Reduce Motion, so an item leaves at once. A phone has no room cards (its rooms are the Rooms row's chips), so on a phone the specs add a scene.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {editLights} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const phone = () => test.info().project.name.startsWith('phone');
/** the layout class of the project's screen: what the panel saves under */
const cls = () => (phone() ? 'phone' : 'tablet');
/** the item each project adds: a room card where there are room cards, else a scene */
const target = () =>
  phone()
    ? {key: 'scene:scene.dinner', name: 'Dinner', size: 's', group: 'Scenes'}
    : {key: 'room:kitchen', name: 'Kitchen', size: 'w', group: 'Rooms'};

const pane = (house: House) => house.root().locator('hp-home-pane');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const sheet = (house: House) => house.root().locator('hp-library-sheet');
const dialog = (house: House) => sheet(house).getByRole('dialog', {name: 'Add to this page'});
/** the sheet's own live region (a sheet is modal, so the frame's is not heard while it is open) */
const live = (house: House) => sheet(house).locator('[role="status"][aria-live]');
const row = (house: House, key: string) => sheet(house).locator(`.arow[data-key="${key}"]`);
const undo = (house: House) => bar(house).getByRole('button', {name: 'Undo'});

const keys = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')!).filter(key => key !== 'heading:rooms'));

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const enter = async (house: House) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
};

const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);

/** the target taken off the page, so that the library has it to offer */
const removeTarget = async (house: House) => {
  // a scene is on no page by default: only a room card has to be taken off first
  if (phone()) return;
  await controls(house, target().key).locator('.badge').click();
  await expect.poll(() => keys(house)).not.toContain(target().key);
};

const openLibrary = async (house: House) => {
  await bar(house).getByRole('button', {name: 'Add'}).click();
  await expect(dialog(house)).toBeVisible();
};

type Saved = {items: {key: string; size: string}[]; hidden: string[]} | undefined;
/** what the house has saved for this screen's class on Home, from the last write the panel sent */
const saved = (house: House): {writes: number; layout: Saved} => {
  const writes = house.ws.filter(m => m.type === 'frontend/set_system_data');
  const last = writes.at(-1) as {value: {layouts?: {home?: Record<string, Saved>}}} | undefined;
  return {writes: writes.length, layout: last?.value.layouts?.home?.[cls()]};
};

test.describe('Add', () => {
  test('is the first button of the edit bar, and opens the library over the page', async ({house}) => {
    await enter(house);
    const buttons = await bar(house).getByRole('button').allTextContents();
    expect(buttons.map(b => b.trim())).toEqual(['Add', 'Undo', 'Reset this page', 'Done']);
    await expect(sheet(house).locator('hp-sheet')).not.toHaveAttribute('open', '');
    await openLibrary(house);
    // the groups, in the spec's order, each under a heading
    const heads = (await sheet(house).locator('.grouphead').allTextContents()).map(head =>
      head
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/ ?\d+$/, ''),
    );
    expect(heads).toEqual(
      phone() ? ['Cards', 'Devices', 'Scenes', 'Sensors'] : ['Cards', 'Rooms', 'Devices', 'Scenes', 'Sensors'],
    );
  });

  test('does nothing outside edit mode: there is no Add button then', async ({house}) => {
    await house.tab('home');
    await expect(bar(house)).toBeHidden();
    await expect(sheet(house).locator('hp-sheet')).not.toHaveAttribute('open', '');
  });

  test('Close, and Escape, close the sheet and leave edit mode on; a second Escape leaves it', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await expect(dialog(house)).toBeHidden();
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(bar(house).getByRole('button', {name: 'Add'})).toBeFocused();
    await openLibrary(house);
    await house.page.keyboard.press('Escape');
    await expect(dialog(house)).toBeHidden();
    await expect(pane(house)).toHaveAttribute('editing');
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');
  });
});

test.describe('on the Lights page', () => {
  // Lights is a dashboard (spec 44, Dashboards 5): its edit bar has Add as Home's has, and the library it opens is the Lights page's; Home's is still there after
  test('the edit bar has Add, which opens the library over the Lights page, and Home’s still has', async ({house}) => {
    await editLights(house);
    await expect(bar(house).getByRole('button', {name: 'Undo'})).toBeVisible();
    await openLibrary(house);
    await expect(house.root().locator('#pane-lights hp-dashboard-pane')).toHaveAttribute('editing');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await expect(dialog(house)).toBeHidden();
    await house.root().getByRole('button', {name: 'Done'}).click();
    await enter(house);
    await expect(bar(house).getByRole('button', {name: 'Add'})).toBeVisible();
  });
});

test.describe('the items', () => {
  test('what the page shows has a check mark and is no button; the rest is a button', async ({house}) => {
    await enter(house);
    await removeTarget(house);
    await openLibrary(house);
    const weather = row(house, 'card:weather');
    await expect(weather).toHaveJSProperty('tagName', 'DIV');
    await expect(weather.locator('.tick svg')).toBeVisible();
    await expect(weather).toContainText('Already on the page');
    const wanted = row(house, target().key);
    await expect(wanted).toHaveJSProperty('tagName', 'BUTTON');
    await expect(wanted).toContainText(target().name);
    await expect(wanted.locator('.tick')).toHaveCount(0);
  });

  test('a tap adds it at the end in its default size, saves it, says so and leaves the sheet open', async ({house}) => {
    await enter(house);
    await removeTarget(house);
    const before = saved(house).writes;
    await openLibrary(house);
    await row(house, target().key).click();
    await expect(live(house)).toHaveText(`Added ${target().name}`);
    // the page has it, last, in the size its kind takes
    await expect.poll(async () => (await keys(house)).at(-1)).toBe(target().key);
    await expect(house.root().locator(`#hhome > [data-key="${target().key}"]`)).toHaveAttribute(
      'data-size',
      target().size,
    );
    // the house saved it: at the end of the items, and no longer hidden
    await expect.poll(() => saved(house).writes).toBe(before + 1);
    const {layout} = saved(house);
    expect(layout?.items.at(-1)).toEqual({key: target().key, size: target().size});
    expect(layout?.hidden).toEqual([]);
    // the sheet is open still, the row is a check mark now, and focus moved on to another item to add
    await expect(dialog(house)).toBeVisible();
    await expect(row(house, target().key)).toHaveJSProperty('tagName', 'DIV');
    await expect(row(house, target().key).locator('.tick svg')).toBeVisible();
    await expect(sheet(house).locator('.arow:focus, .field:focus')).toHaveCount(1);
  });

  test('an add is a change Undo takes back, and the page has it no more', async ({house}) => {
    await enter(house);
    await removeTarget(house);
    await openLibrary(house);
    await row(house, target().key).click();
    await expect.poll(async () => (await keys(house)).at(-1)).toBe(target().key);
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await expect(undo(house)).toBeEnabled();
    await undo(house).click();
    await expect.poll(() => keys(house)).not.toContain(target().key);
    // what Undo saves is what was saved before the add: a room card was removed first (saved hidden), a scene was added to a page with nothing saved (the class's layout goes)
    if (phone()) await expect.poll(() => saved(house).layout).toBeUndefined();
    else expect(saved(house).layout?.hidden).toEqual([target().key]);
    await openLibrary(house);
    await expect(row(house, target().key)).toHaveJSProperty('tagName', 'BUTTON');
  });

  test('two adds in a row are both kept, in the order they were made', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await row(house, 'scene:scene.dinner').click();
    await row(house, 'scene:scene.movie_night').click();
    await expect
      .poll(async () => (await keys(house)).slice(-2))
      .toEqual(['scene:scene.dinner', 'scene:scene.movie_night']);
    await expect
      .poll(() =>
        saved(house)
          .layout?.items.slice(-2)
          .map(i => i.key),
      )
      .toEqual(['scene:scene.dinner', 'scene:scene.movie_night']);
  });

  test('a scene is drawn as its own tile, small, and a tap on the tile in the page runs it', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await row(house, 'scene:scene.dinner').click();
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await house.root().getByRole('button', {name: 'Done'}).click();
    const tile = house.root().locator('#hhome > hp-scene-tiles[data-key="scene:scene.dinner"]');
    await expect(tile).toHaveAttribute('data-size', 's');
    await expect(tile.locator('.scenetile')).toHaveCount(1);
    await expect(tile.locator('.scenetile')).toContainText('Dinner');
    await tile.locator('.scenetile').click();
    await expect
      .poll(() => house.calls.some(c => c.startsWith('scene.turn_on') && c.includes('scene.dinner')))
      .toBe(true);
  });

  test('a refused save leaves the row a button, says so, and adds nothing', async ({house}) => {
    await enter(house);
    await removeTarget(house);
    await openLibrary(house);
    await house.failNext('set_system_data');
    await row(house, target().key).click();
    await expect(house.root().locator('hp-toast #toast')).toContainText("Couldn't save the layout");
    await expect(row(house, target().key)).toHaveJSProperty('tagName', 'BUTTON');
    await expect.poll(() => keys(house)).not.toContain(target().key);
    await expect(live(house)).not.toHaveText(`Added ${target().name}`);
  });
});

test.describe('the scenes row', () => {
  test('is still one row of tiles, whose element is no single scene', async ({house}) => {
    await house.tab('home');
    const row = house.root().locator('#hhome > #hscenes hp-scene-tiles');
    await expect(row).not.toHaveAttribute('single');
    await expect(row.locator('.scenetile')).toHaveCount(3);
    const [first, second] = await row
      .locator('.scenetile')
      .evaluateAll(els => els.slice(0, 2).map(el => el.getBoundingClientRect()));
    // side by side in the row, not stacked in a cell
    expect(second.left).toBeGreaterThan(first.left);
    expect(Math.abs(second.top - first.top)).toBeLessThan(2);
  });
});

test.describe('the search', () => {
  test('filters every group by display name, whatever the case or the accents', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    const field = sheet(house).getByRole('searchbox', {name: 'Search'});
    const all = await sheet(house).locator('.arow').count();
    await field.fill('DINNÉR');
    await expect(sheet(house).locator('.arow')).toHaveCount(1);
    await expect(sheet(house).locator('.arow')).toContainText('Dinner');
    // a group with nothing left has no heading
    await expect(sheet(house).locator('.grouphead')).toHaveText(['Scenes']);
    await field.fill('');
    await expect(sheet(house).locator('.arow')).toHaveCount(all);
  });

  test('narrows across groups: "ch" finds a room and a card', async ({house}) => {
    test.skip(phone(), 'a phone has no room cards');
    await enter(house);
    await openLibrary(house);
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('ch');
    const names = await sheet(house).locator('.arow b').allTextContents();
    expect(names).toContain('Kitchen');
    for (const name of names) expect(name.toLowerCase()).toContain('ch');
  });

  test('says so when nothing matches, and starts empty again the next time it opens', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    const field = sheet(house).getByRole('searchbox', {name: 'Search'});
    await field.fill('zzzz');
    await expect(sheet(house).getByText('Nothing matches “zzzz”.')).toBeVisible();
    await expect(sheet(house).locator('.arow')).toHaveCount(0);
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await openLibrary(house);
    await expect(sheet(house).getByRole('searchbox', {name: 'Search'})).toHaveValue('');
    await expect(sheet(house).locator('.arow').first()).toBeVisible();
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr', frenchAreas: true}});

  test('the button, the sheet, the groups, the search and what a screen reader hears are in French', async ({
    house,
  }) => {
    await enter(house);
    await house
      .root()
      .getByRole('toolbar', {name: 'Modification de la page'})
      .getByRole('button', {name: 'Ajouter'})
      .click();
    const french = house.root().locator('hp-library-sheet').getByRole('dialog', {name: 'Ajouter à cette page'});
    await expect(french).toBeVisible();
    const heads = (await sheet(house).locator('.grouphead').allTextContents()).map(head =>
      head
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/ ?\d+$/, ''),
    );
    expect(heads).toEqual(
      phone() ? ['Cartes', 'Appareils', 'Scènes', 'Capteurs'] : ['Cartes', 'Pièces', 'Appareils', 'Scènes', 'Capteurs'],
    );
    await sheet(house).getByRole('searchbox', {name: 'Rechercher'}).fill('SCENE');
    // "SCENE" finds the card Scènes: the accent and the case do not matter, and the group that has nothing left has no heading
    await expect(sheet(house).locator('.grouphead')).toHaveText(['Cartes']);
    await expect(sheet(house).locator('.arow b')).toHaveText(['Scènes']);
    await sheet(house).getByRole('searchbox', {name: 'Rechercher'}).fill('zzzz');
    await expect(sheet(house).getByText('Rien ne correspond à «\u00a0zzzz\u00a0».')).toBeVisible();
    await sheet(house).getByRole('searchbox', {name: 'Rechercher'}).fill('');
    await row(house, 'scene:scene.dinner').click();
    await expect(live(house)).toHaveText('Ajouté\u00a0: Dinner');
  });
});

/** the frame's own live region: what it says is read again when its text changes, so what changes it is recorded */
const frameLive = (house: House) => house.root().locator('.app > .sr[role="status"]');
const watchFrameLive = (house: House) =>
  frameLive(house).evaluate(el => {
    const seen: string[] = [];
    (window as unknown as {frameSaid: string[]}).frameSaid = seen;
    new MutationObserver(() => seen.push(el.textContent ?? '')).observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
const frameSaid = (house: House) => house.page.evaluate(() => (window as unknown as {frameSaid: string[]}).frameSaid);

test.describe('what a screen reader hears', () => {
  test('closing the library says nothing again: the frame’s region is not given its old text back', async ({house}) => {
    await enter(house);
    await expect(frameLive(house)).toHaveText('Edit mode');
    await watchFrameLive(house);
    await openLibrary(house);
    // the sheet's own region starts empty, whatever was said before it opened
    await expect(live(house)).toHaveText('');
    await row(house, 'scene:scene.dinner').click();
    await expect(live(house)).toHaveText('Added Dinner');
    await dialog(house).getByRole('button', {name: 'Close'}).click();
    await expect(dialog(house)).toBeHidden();
    await house.clock.runFor(500);
    await expect(frameLive(house)).toHaveText('Edit mode');
    expect(await frameSaid(house)).toEqual([]);
    // and it opens empty the next time, too
    await openLibrary(house);
    await expect(live(house)).toHaveText('');
  });

  test('"Nothing matches" is a live region that was there before it had anything to say', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    const none = sheet(house).locator('.none[role="status"]');
    await expect(none).toHaveCount(1);
    await expect(none).toHaveText('');
    await sheet(house).getByRole('searchbox', {name: 'Search'}).fill('zzzz');
    await expect(none).toHaveText('Nothing matches “zzzz”.');
  });

  test('the groups are groups, not landmarks', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await expect(sheet(house).locator('section.group, [role="region"]')).toHaveCount(0);
    await expect(sheet(house).getByRole('group', {name: 'Scenes'})).toHaveCount(1);
  });
});

test.describe('a card with nothing to show', () => {
  // a house with no scene: the scenes row hides itself, and a household that removed it earlier can add it back
  test.use({
    houseOpts: {
      house: 'bare',
      cfg: null,
      time: AFTERNOON,
      sysdata: {
        home_panel: {
          layouts: {home: {tablet: {items: [], hidden: ['card:scenes']}, phone: {items: [], hidden: ['card:scenes']}}},
        },
      },
    },
  });

  test('says so when it is added, since nothing appears', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await row(house, 'card:scenes').click();
    await expect(live(house)).toHaveText('Scenes added, but it has nothing to show yet, so it stays hidden');
  });
});

test.describe('leaving edit mode', () => {
  test('after three minutes with the sheet open, focus is not left on the hidden Add button', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await house.clock.runFor(181_000);
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(house.root().locator('#pane-home')).toBeFocused();
  });

  test('a panel taken off the page and put back does not show a library that is gone', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await house.page.evaluate(() => {
      const el = document.querySelector('home-panel')!;
      const parent = el.parentElement!;
      el.remove();
      parent.append(el);
    });
    await expect(dialog(house)).toBeHidden();
    await expect(pane(house)).not.toHaveAttribute('editing');
  });
  test('three minutes without a touch end edit mode and take the sheet with it', async ({house}) => {
    await enter(house);
    await openLibrary(house);
    await house.clock.runFor(181_000);
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(dialog(house)).toBeHidden();
  });
});

test.describe('accessibility', () => {
  test('the library has no serious or critical finding', async ({house}) => {
    await enter(house);
    await removeTarget(house);
    await openLibrary(house);
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map(v => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
