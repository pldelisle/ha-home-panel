// The dock in edit mode (spec 40, ticket C13): an admin drags the dock's sections into order, hides the ones the house never opens and shows them again from the edit bar's "Hidden sections", and the
// phone's bar and its More sheet follow the order. Driven as a person drives it (the pointer, the keys, the Settings popup's way in); what is read back is the dock, the sheet, the live region and the system data
// the harness logs. Every spec here runs with Reduce Motion, so the units take a dashed outline.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, PHONE_TABS, TABLET_TABS} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const phone = () => test.info().project.name.startsWith('phone');
const rail = (house: House) => house.root().locator('#rail');
/** the dock's buttons that are on screen, in order: the keys of the sections (the phone's bar, or the tablet's dock without Rooms) */
const dock = (house: House) =>
  rail(house)
    .locator('.rtab[data-tab]:visible')
    .evaluateAll(els => els.map(el => el.getAttribute('data-tab')!));
/** the sections the More sheet lists, in order, once it is open */
const moreKeys = async (house: House) => {
  await house.root().locator('#moretab').click();
  await expect(house.root().locator('hp-more-sheet').getByRole('dialog')).toBeVisible();
  return house
    .root()
    .locator('#morelist hp-stat-tile')
    .evaluateAll(els => els.map(el => el.getAttribute('key')));
};
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const tab = (house: House, key: string) => house.root().locator(`#tab-${key}`);

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const edit = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
};

const centre = async (house: House, key: string) => {
  const box = (await tab(house, key).boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** a button of the dock dragged onto another's place, as a finger does it, and the drop's settle let go */
const drag = async (house: House, from: string, to: string) => {
  const a = await centre(house, from);
  const b = await centre(house, to);
  await house.page.mouse.move(a.x, a.y);
  await house.page.mouse.down();
  await house.page.mouse.move(b.x, b.y, {steps: 4});
  await house.page.mouse.up();
  await house.clock.runFor(100);
};

/** the last write of the house's system data the panel sent */
const lastSave = (house: House) =>
  house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as
    {key: string; value: {dock?: {order: string[]; hidden: string[]}; layouts?: unknown}} | undefined;

/** the dock a house saved before the page loads */
const savedDock = (dockValue: {order: string[]; hidden: string[]}) => ({
  houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata: {home_panel: {dock: dockValue}}},
});

/** what the first row of the order is, on the screen the project has: the phone draws four and More, the tablet every section */
const visibleKeys = () => (phone() ? PHONE_TABS : TABLET_TABS);

test.describe('the dock as it is saved', () => {
  test('with nothing saved the dock and the phone bar are what they were', async ({house}) => {
    await expect(tab(house, 'home')).toBeVisible();
    expect(await dock(house)).toEqual(visibleKeys());
  });

  test.describe('with an order saved', () => {
    test.use(savedDock({order: ['air', 'weather', 'ghost'], hidden: []}));

    test('the saved order comes first after Home, the rest follow in the registry order, and a key nothing registers is dropped', async ({
      house,
    }) => {
      const order = [
        'home',
        'air',
        'weather',
        'lights',
        'climate',
        'car',
        'energy',
        'review',
        'media',
        'cams',
        'network',
        'auto',
      ];
      expect(await dock(house)).toEqual(phone() ? order.slice(0, 4) : order);
    });

    test('the phone bar is the first four rows and More holds the rest, in the same order', async ({house}) => {
      test.skip(!phone(), 'the phone has a bar and a More sheet');
      const keys = await moreKeys(house);
      expect(keys).toEqual(['climate', 'car', 'energy', 'review', 'media', 'cams', 'network', 'auto']);
    });

    test('a swipe on a phone walks the rows in the saved order', async ({house}) => {
      test.skip(!phone(), 'the phone swipes between sections');
      const box = (await house.root().locator('#pane-home').boundingBox())!;
      await house.page.mouse.move(box.x + box.width - 2, 420);
      await house.page.mouse.down();
      await house.page.mouse.move(box.x + box.width - 122, 420, {steps: 10});
      await house.page.mouse.up();
      await expect(tab(house, 'air')).toHaveAttribute('aria-selected', 'true');
    });
  });

  test.describe('with a section hidden', () => {
    test.use(savedDock({order: [], hidden: ['lights', 'home', 'energy']}));

    test('it is left out of the dock, of More and of the swipe, and Home cannot be hidden', async ({house}) => {
      const keys = TABLET_TABS.filter(k => k !== 'lights' && k !== 'energy');
      expect(await dock(house)).toEqual(phone() ? ['home', 'climate', 'car', 'weather'] : keys);
      await expect(tab(house, 'lights')).toBeHidden();
      if (phone()) {
        const more = await moreKeys(house);
        expect(more).toEqual(['review', 'air', 'media', 'cams', 'network', 'auto']);
      }
    });

    test('a `tab` setting that names it shows Home', async ({house}) => {
      await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'lights'));
      await house.page.reload();
      await expect(house.root().locator('#pane-home')).toBeVisible();
      await expect(tab(house, 'home')).toHaveAttribute('aria-selected', 'true');
      await expect(house.root().locator('#pane-lights')).toBeHidden();
    });
  });
});

test.describe('in edit mode', () => {
  test('the buttons but Home take a dashed outline and a remove badge, and Done takes them back', async ({house}) => {
    await edit(house);
    await expect(tab(house, 'home')).not.toHaveAttribute('data-unit');
    await expect(tab(house, 'home').locator('.dockrm')).toHaveCount(0);
    await expect(tab(house, 'lights')).toHaveAttribute('data-unit');
    await expect(tab(house, 'lights').locator('.dockrm')).toHaveCount(1);
    await expect(tab(house, 'lights')).toHaveCSS('outline-style', 'dashed');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(tab(house, 'lights')).not.toHaveAttribute('data-unit');
    await expect(tab(house, 'lights').locator('.dockrm')).toHaveCount(0);
    await tab(house, 'lights').click();
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  });

  test('a tap on a button shows its section and ends edit mode, as before; a drag does neither', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    await drag(house, before[2], before[1]);
    await expect(tab(house, 'home')).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
    await tab(house, 'lights').click({position: {x: 25, y: 35}});
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeHidden();
  });

  test('without Reduce Motion the buttons wobble in two alternating phases', async ({house}) => {
    await edit(house);
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    const names = await Promise.all(
      ['lights', 'climate'].map(key => tab(house, key).evaluate(el => getComputedStyle(el).animationName)),
    );
    expect(names.sort()).toEqual(['hp-wobble-dock-a', 'hp-wobble-dock-b']);
    await expect(tab(house, 'home')).toHaveCSS('animation-name', 'none');
  });

  test('a drag puts a section where it was dropped, saves the dock for the house and says where', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    // the third button is dragged onto the second's place
    await drag(house, before[2], before[1]);
    const moved = [before[0], before[2], before[1], ...before.slice(3)];
    expect(await dock(house)).toEqual(moved);
    await expect.poll(() => lastSave(house)).toBeTruthy();
    const save = lastSave(house)!;
    expect(save.key).toBe('home_panel');
    expect(save.value.dock!.hidden).toEqual([]);
    expect(save.value.dock!.order.slice(0, moved.length)).toEqual(moved);
    expect(save.value.dock!.order[0]).toBe('home');
    await expect(live(house)).toContainText('position 2 of 12');
    expect(save.value.dock!.order).toHaveLength(12);
  });

  test('Home does not move: nothing is dropped before it and it cannot be lifted', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    await drag(house, before[1], 'home');
    expect(await dock(house)).toEqual(before);
    await drag(house, 'home', before[2]);
    expect(await dock(house)).toEqual(before);
    expect(lastSave(house)).toBeUndefined();
  });

  test('the arrow keys move a focused button, and focus stays on it', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    await tab(house, before[1]).focus();
    await house.page.keyboard.press('ArrowRight');
    expect(await dock(house)).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await expect(tab(house, before[1])).toBeFocused();
    await expect.poll(() => lastSave(house)?.value.dock?.order.slice(0, 3)).toEqual([before[0], before[2], before[1]]);
    // the first of the others cannot go before Home
    await tab(house, before[2]).focus();
    await house.page.keyboard.press('ArrowLeft');
    expect(await dock(house)).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
  });

  test('every movable button is a stop of the keyboard, with its hint', async ({house}) => {
    await edit(house);
    await expect(tab(house, 'lights')).toHaveAttribute('tabindex', '0');
    await expect(tab(house, 'lights')).toHaveAttribute('aria-describedby', 'dockhint');
    await expect(house.root().locator('#dockhint')).toHaveText(
      'Arrow keys move this section, Delete or Backspace hides it from the dock',
    );
    await house.root().getByRole('button', {name: 'Done'}).click();
    // out of edit mode the button describes its hold instead (spec 50)
    await expect(tab(house, 'lights')).toHaveAttribute('aria-describedby', 'dockquick');
    await expect(tab(house, 'climate')).not.toHaveAttribute('aria-describedby');
  });

  test('the badge hides a section, the edit bar lists it under Hidden sections, a tap shows it again where the order puts it', async ({
    house,
  }) => {
    await edit(house);
    const before = await dock(house);
    const hidden = before[1];
    await expect(house.root().locator('.edithidden')).toHaveCount(0);
    await tab(house, hidden).locator('.dockrm').click();
    // on a phone the next section after the bar comes in
    expect(await dock(house)).toEqual(
      phone() ? ['home', 'climate', 'car', 'weather'] : before.filter(k => k !== hidden),
    );
    await expect(tab(house, hidden)).toBeHidden();
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual([hidden]);
    // hiding changes `hidden` alone: no order is written
    expect(lastSave(house)!.value.dock!.order).toEqual([]);
    await expect(live(house)).toContainText('hidden from the dock');
    const list = house.root().getByRole('group', {name: 'Hidden sections'});
    await expect(list).toBeVisible();
    await expect(list.getByRole('button')).toHaveCount(1);
    // show it again: with no order saved it returns to its default place
    await list.getByRole('button').click();
    await expect(house.root().locator('.edithidden')).toHaveCount(0);
    expect(await dock(house)).toEqual(before);
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual([]);
    expect(lastSave(house)!.value.dock!.order).toEqual([]);
    await expect(live(house)).toContainText('shown');
  });

  test('the keys are said in a line above the edit bar while a dock button has focus, and the floating rows are cleared by the page and a toast', async ({
    house,
  }) => {
    await edit(house);
    await expect(house.root().locator('.edithint')).toHaveCount(0);
    await tab(house, 'lights').focus();
    await expect(house.root().locator('.edithint')).toHaveText(
      'Arrow keys move this section, Delete or Backspace hides it from the dock',
    );
    const height = () =>
      house
        .root()
        .locator('#app')
        .evaluate(el => el.style.getPropertyValue('--edithidden-h'));
    await expect.poll(height).not.toBe('0px');
    await tab(house, 'lights').locator('.dockrm').click();
    await tab(house, 'home').focus();
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect.poll(height).toBe('0px');
  });

  test('Backspace hides too', async ({house}) => {
    await edit(house);
    await tab(house, 'lights').focus();
    await house.page.keyboard.press('Backspace');
    await expect(tab(house, 'lights')).toBeHidden();
  });

  test('Delete hides the focused section and focus goes to its neighbour; Home ignores Delete', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    await tab(house, before[1]).focus();
    await house.page.keyboard.press('Delete');
    await expect(tab(house, before[1])).toBeHidden();
    await expect(tab(house, before[2])).toBeFocused();
    await tab(house, 'home').focus();
    await house.page.keyboard.press('Delete');
    await expect(tab(house, 'home')).toBeVisible();
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual([before[1]]);
  });

  test('Undo takes back a move and a hiding of the dock, newest first, on the stack the page layouts use', async ({
    house,
  }) => {
    await edit(house);
    const undo = house.root().getByRole('button', {name: 'Undo'});
    await expect(undo).toBeDisabled();
    const before = await dock(house);
    await drag(house, before[2], before[1]);
    await expect(undo).toBeEnabled();
    await tab(house, before[3]).locator('.dockrm').click();
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual([before[3]]);
    await expect(undo).toBeEnabled();
    // newest first: the hiding comes back, then the move is taken back
    await undo.click();
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual([]);
    expect(await dock(house)).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await expect(live(house)).toContainText('Change undone');
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect.poll(() => lastSave(house)?.value.dock?.order).toEqual([]);
    expect(await dock(house)).toEqual(before);
    await expect(undo).toBeDisabled();
  });

  test('the dock in edit mode has no accessibility violations', async ({house}) => {
    await edit(house);
    const before = await dock(house);
    await tab(house, before[1]).locator('.dockrm').click();
    await expect(house.root().locator('.edithidden')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});

test.describe('under Material', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      design: 'material',
      sysdata: {home_panel: {dock: {order: ['air', 'weather'], hidden: ['lights']}}},
    },
  });

  test('the rail and the bar follow the same rows, and in edit mode their buttons carry the badge', async ({house}) => {
    const order = ['home', 'air', 'weather', 'climate', 'car', 'energy', 'review', 'media', 'cams', 'network', 'auto'];
    expect(await dock(house)).toEqual(phone() ? order.slice(0, 4) : order);
    await edit(house);
    await expect(tab(house, 'air').locator('.dockrm')).toHaveCount(1);
    await expect(tab(house, 'air')).toHaveCSS('outline-style', 'dashed');
    await drag(house, 'weather', 'air');
    expect(await dock(house)).toEqual(
      phone() ? ['home', 'weather', 'air', 'climate'] : ['home', 'weather', 'air', ...order.slice(3)],
    );
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual(['lights']);
  });
});

test.describe('with other keys saved by another screen', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      sysdata: {home_panel: {light_order: ['office'], layouts: {home: {tablet: {items: [], hidden: []}}}, future: 1}},
    },
  });

  test('a save of the dock writes the others back as they were', async ({house}) => {
    await edit(house);
    await tab(house, 'climate').locator('.dockrm').click();
    await expect.poll(() => lastSave(house)).toBeTruthy();
    const value = lastSave(house)!.value as Record<string, unknown>;
    expect(value.light_order).toEqual(['office']);
    expect(value.future).toBe(1);
    expect(value.layouts).toEqual({home: {tablet: {items: [], hidden: []}}});
    expect((value.dock as {hidden: string[]}).hidden).toEqual(['climate']);
  });
});

test.describe('on a phone', () => {
  test('a section hidden from the bar brings the next one in', async ({house}) => {
    test.skip(!phone(), 'the phone has a bar');
    await edit(house);
    await tab(house, 'lights').locator('.dockrm').click();
    expect(await dock(house)).toEqual(['home', 'climate', 'car', 'weather']);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await moreKeys(house)).toEqual(['energy', 'review', 'air', 'media', 'cams', 'network', 'auto']);
  });

  test('a section under More is hidden from the More sheet in edit mode, by its badge and by Delete, without being brought into the bar', async ({
    house,
  }) => {
    test.skip(!phone(), 'the phone has a More sheet');
    await edit(house);
    await house.root().locator('#moretab').click();
    const sheet = house.root().locator('hp-more-sheet').getByRole('dialog');
    await expect(sheet).toBeVisible();
    const keys = () =>
      house
        .root()
        .locator('#morelist hp-stat-tile')
        .evaluateAll(els => els.map(el => el.getAttribute('key')));
    expect(await keys()).toEqual(['weather', 'energy', 'review', 'air', 'media', 'cams', 'network', 'auto']);
    await house.root().locator('#morelist').getByRole('button', {name: 'Remove Air'}).click();
    await expect.poll(keys).toEqual(['weather', 'energy', 'review', 'media', 'cams', 'network', 'auto']);
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual(['air']);
    // the bar is what it was: nothing moved into it
    expect(await dock(house)).toEqual(['home', 'lights', 'climate', 'car']);
    // Delete on a tile hides it, and focus goes to the next tile
    await house.root().locator('#morelist').getByRole('button', {name: 'Remove Weather'}).focus();
    await house
      .root()
      .locator('#morelist .morecell[data-key="weather"] hp-stat-tile')
      .evaluate(el => {
        (el.shadowRoot!.querySelector('button') as HTMLElement).focus();
      });
    await house.page.keyboard.press('Delete');
    await expect.poll(keys).toEqual(['energy', 'review', 'media', 'cams', 'network', 'auto']);
    await expect.poll(() => lastSave(house)?.value.dock?.hidden).toEqual(['air', 'weather']);
  });

  test('a drag in the bar changes the bar, and the sections under More keep their place after it', async ({house}) => {
    test.skip(!phone(), 'the phone has a bar');
    await edit(house);
    await drag(house, 'car', 'lights');
    expect(await dock(house)).toEqual(['home', 'car', 'lights', 'climate']);
    await expect
      .poll(() => lastSave(house)?.value.dock?.order)
      .toEqual([
        'home',
        'car',
        'lights',
        'climate',
        'weather',
        'energy',
        'review',
        'air',
        'media',
        'cams',
        'network',
        'auto',
      ]);
  });
});
