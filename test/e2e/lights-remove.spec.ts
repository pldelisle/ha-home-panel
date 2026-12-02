// Remove, Undo and Reset this page on the Lights dashboard (spec 40, tickets C8 and C11; spec 44): a remove badge on each item in edit mode, the edit bar's Undo and Reset this page, which are the shell's and work on the page being
// edited. A room's tile is removed alone: its lamps stay on the page, the room stays in its room view, and a link it has stays.
// Driven as a person drives it; what is read back is the page, the toast, the live region and the system data the harness logs. Every spec here runs with Reduce Motion unless it says otherwise.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, LINK_CFG} from './houses';
import {editLights} from './lights';

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const undo = (house: House) => bar(house).getByRole('button', {name: 'Undo'});
const reset = (house: House) => bar(house).getByRole('button', {name: 'Reset this page'});
const toast = (house: House) => house.root().locator('hp-toast #toast');
const dialog = (house: House) => house.root().locator('hp-dialog dialog[open]');
const confirm = async (house: House) => {
  await reset(house).click();
  await dialog(house).getByRole('button', {name: 'Reset'}).click();
};
/** the names on the room tiles shown (the lamps' small tiles are not read), without a tap on the tab: the focus is what some of these check */
const tileNames = (house: House) =>
  house.root().locator('#hdash-lights > [data-key^="light:"]:visible .name').allTextContents();
/** the keys of the room tiles on the page, in order */
const roomKeys = (house: House) =>
  house
    .root()
    .locator('#hdash-lights > [data-key^="light:"]')
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const controls = (house: House, key: string) =>
  house.root().locator(`#pane-lights hp-item-controls .box[data-key="${key}"]`);
const badge = (house: House, key: string) => controls(house, key).locator('.badge');
const blocks = (house: House) =>
  house
    .root()
    .locator('#hdash-lights > [data-key^="light:"]')
    .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));

type Saved = {items: {key: string; size: string}[]; hidden: string[]};
const writes = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
const lastSave = (house: House) =>
  writes(house).at(-1) as
    {value: {light_order?: string[]; light_links?: unknown; layouts?: {lights?: Record<string, Saved>}}} | undefined;
/** what the house has saved for this screen's class on the Lights page, from the last write the panel sent (undefined: none) */
const saved = (house: House): Saved | undefined => lastSave(house)?.value.layouts?.lights?.[cls()];

test.describe('a room’s tile', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('has a badge named for it, and a tap removes it: out of the items, in hidden, with a toast and the live region saying so', async ({
    house,
  }) => {
    await editLights(house);
    await expect(badge(house, 'light:kitchen')).toHaveAccessibleName('Remove Kitchen lights');
    const box = (await badge(house, 'light:kitchen').boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    await badge(house, 'light:kitchen').click();
    await expect.poll(() => tileNames(house)).toEqual(['Living room', 'Office']);
    await expect.poll(() => saved(house)?.hidden).toEqual(['light:kitchen']);
    // the kitchen's lamps, which are items of their own, stay on the page
    expect(saved(house)?.items.map(i => i.key)).toEqual([
      'lamp:light.kitchen_island',
      'lamp:light.kitchen_sink',
      'light:living_room',
      'light:office',
      'lights:al',
      'card:scenes',
    ]);
    expect(Object.keys(lastSave(house)!.value)).toEqual(['layouts']);
    await expect(live(house)).toHaveText('Removed, undo available');
    await expect(toast(house)).toContainText('Removed');
    await expect(undo(house)).toBeEnabled();
  });

  test('the menu’s Remove removes it too, and the toast’s Undo brings it back where it was', async ({house}) => {
    await editLights(house);
    await controls(house, 'light:living_room').locator('.menu-btn').click();
    await controls(house, 'light:living_room').getByRole('menuitem', {name: 'Remove'}).click();
    await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Office']);
    await toast(house).getByRole('button', {name: 'Undo'}).click();
    await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
    await expect(live(house)).toHaveText('Change undone');
    // nothing was saved before the removal: the class's layout is taken away, not left empty
    await expect.poll(() => saved(house)).toBeUndefined();
  });

  test('a lamp, the Adaptive Lighting card and the Scenes row are removed as a room’s tile is', async ({house}) => {
    await editLights(house);
    await badge(house, 'lamp:light.kitchen_sink').click();
    await badge(house, 'lights:al').click();
    await badge(house, 'card:scenes').click();
    await expect.poll(() => saved(house)?.hidden).toEqual(['lamp:light.kitchen_sink', 'lights:al', 'card:scenes']);
    expect(await roomKeys(house)).toEqual(['light:kitchen', 'light:living_room', 'light:office']);
    await expect(house.root().locator('#hdash-lights > [data-key="lamp:light.kitchen_sink"]')).toHaveCount(0);
  });

  test('the edit bar’s Undo takes back a resize, then a removal, in turn, and is disabled when nothing is left', async ({
    house,
  }) => {
    await editLights(house);
    await expect(undo(house)).toBeDisabled();
    // the handle gives the next size: a room's tile is large, and wraps to small
    await controls(house, 'light:office').locator('.handle').click();
    await expect.poll(async () => (await blocks(house)).find(b => b.key === 'light:office')?.size).toBe('s');
    await badge(house, 'light:kitchen').click();
    await expect.poll(() => tileNames(house)).toEqual(['Living room', 'Office']);
    await undo(house).click();
    await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
    expect((await blocks(house)).find(b => b.key === 'light:office')?.size).toBe('s');
    await undo(house).click();
    await expect.poll(async () => (await blocks(house)).find(b => b.key === 'light:office')?.size).toBe('l');
    await expect(undo(house)).toBeDisabled();
    await expect(reset(house)).toBeFocused();
  });

  test('a save Home Assistant refuses puts it back, and nothing is offered to undo', async ({house}) => {
    await editLights(house);
    await house.failNext('set_system_data');
    await badge(house, 'light:kitchen').click();
    await expect(toast(house)).toContainText("Couldn't save the layout: the save failed on purpose");
    await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
    await expect(undo(house)).toBeDisabled();
    await expect(live(house)).not.toHaveText('Removed, undo available');
  });

  test('with motion allowed it fades before it goes (180 ms), its controls gone meanwhile', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await editLights(house);
    const block = house.root().locator('#hdash-lights > [data-key="light:kitchen"]');
    await block.evaluate(el => {
      (window as unknown as {seen: string[]}).seen = [];
      new MutationObserver(() => {
        const style = getComputedStyle(el);
        (window as unknown as {seen: string[]}).seen.push(
          `${el.hasAttribute('data-leaving')} ${style.transitionDuration} ${style.animationName}`,
        );
      }).observe(el, {attributes: true, attributeFilter: ['data-leaving']});
    });
    await badge(house, 'light:kitchen').click();
    await expect(controls(house, 'light:kitchen')).toBeHidden();
    await expect(block).toHaveCount(0);
    expect(await house.page.evaluate(() => (window as unknown as {seen: string[]}).seen[0])).toBe('true 0.18s none');
    await expect.poll(() => writes(house).length).toBe(1);
  });
});

test.describe('a linked room', () => {
  test.use({houseOpts: {cfg: LINK_CFG, time: AFTERNOON}});

  test('is removed alone, the link left as it was, and the room stays in its room view', async ({house}) => {
    await editLights(house);
    await badge(house, 'light:office').click();
    await expect.poll(() => tileNames(house)).toEqual(['Island', 'Sink', 'Living room']);
    await expect.poll(() => saved(house)?.hidden).toEqual(['light:office']);
    // only the layout was written: the links are the system data's own and stay
    expect(Object.keys(lastSave(house)!.value)).toEqual(['layouts']);
    await expect(live(house)).toHaveText('Removed, undo available');
    await undo(house).click();
    await expect.poll(() => tileNames(house)).toEqual(['Island', 'Sink', 'Office', 'Living room']);
    await expect(undo(house)).toBeDisabled();
  });

  test('a room whose tile was removed is still in its room view', async ({house}) => {
    test.skip(test.info().project.name === 'phone', 'the tablet’s room cards');
    await editLights(house);
    await badge(house, 'light:office').click();
    await expect.poll(() => tileNames(house)).toEqual(['Island', 'Sink', 'Living room']);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await house.tab('home');
    await house.root().locator('hp-room-card[area-id="office"]').click();
    await expect(house.root().locator('#pane-room hp-light-item[data-key="light:office"] hp-light-tile')).toBeVisible();
  });
});

test.describe('Reset this page', () => {
  const layouts = {
    lights: {
      tablet: {items: [{key: 'light:office', size: 'w'}], hidden: ['light:kitchen']},
      phone: {items: [{key: 'light:office', size: 'w'}], hidden: ['light:kitchen']},
    },
  };

  test.describe('with nothing saved', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

    test('asks first, in the page’s name; Escape cancels and nothing is written', async ({house}) => {
      await editLights(house);
      await reset(house).click();
      await expect(dialog(house).getByRole('heading')).toHaveText("Reset Lights to the panel's layout?");
      await house.page.keyboard.press('Escape');
      await expect(dialog(house)).toBeHidden();
      await expect(reset(house)).toBeFocused();
      expect(writes(house)).toEqual([]);
    });

    test('has nothing to reset: nothing is written and nothing is said', async ({house}) => {
      await editLights(house);
      await confirm(house);
      await expect(dialog(house)).toBeHidden();
      await house.clock.runFor(500);
      expect(writes(house)).toEqual([]);
      await expect(live(house)).not.toHaveText('Page reset');
    });
  });

  test.describe('with a layout saved for the house', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata: {home_panel: {layouts, future: {a: 1}}}}});

    test('takes this screen’s class away, the key removed and not an empty list, and the page is by area again', async ({
      house,
    }) => {
      await house.tab('lights');
      await expect.poll(() => roomKeys(house)).toEqual(['light:office', 'light:living_room']);
      await editLights(house);
      await confirm(house);
      await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
      await expect(live(house)).toHaveText('Page reset');
      await expect(reset(house)).toBeFocused();
      expect(saved(house)).toBeUndefined();
      // the other screen's layout and what a newer panel wrote stay
      const value = lastSave(house)!.value as {future?: unknown; layouts?: {lights?: Record<string, unknown>}};
      expect(Object.keys(value.layouts!.lights!)).toEqual([cls() === 'phone' ? 'tablet' : 'phone']);
      expect(value.future).toEqual({a: 1});
    });

    test('can be undone: the layout from before the Reset is saved again', async ({house}) => {
      await editLights(house);
      await confirm(house);
      await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
      await undo(house).click();
      await expect.poll(() => roomKeys(house)).toEqual(['light:office', 'light:living_room']);
      await expect.poll(() => saved(house)?.hidden).toEqual(['light:kitchen']);
    });
  });

  test.describe('with the order a house saved before layouts', () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        sysdata: {home_panel: {light_order: ['office', 'kitchen']}},
      },
    });

    test('writes an empty layout of this class, so that the old order does not come back; light_order is left alone', async ({
      house,
    }) => {
      await house.tab('lights');
      await expect.poll(() => tileNames(house)).toEqual(['Office', 'Kitchen', 'Living room']);
      await editLights(house);
      await confirm(house);
      await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
      expect(saved(house)).toEqual({items: [], hidden: []});
      await expect(live(house)).toHaveText('Page reset');
      expect((lastSave(house)!.value as {light_order?: string[]}).light_order).toEqual(['office', 'kitchen']);
      // the page shows the default now: a second Reset has nothing to write
      await confirm(house);
      await house.clock.runFor(500);
      expect(writes(house)).toHaveLength(1);
    });

    test('Undo gives the old order back', async ({house}) => {
      await editLights(house);
      await confirm(house);
      await expect.poll(() => tileNames(house)).toEqual(['Kitchen', 'Living room', 'Office']);
      await undo(house).click();
      await expect.poll(() => tileNames(house)).toEqual(['Office', 'Kitchen', 'Living room']);
      await expect.poll(() => saved(house)).toBeUndefined();
    });
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: LINK_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the bar, the badge, the toast, the dialog and what a screen reader hears are in French', async ({house}) => {
    await editLights(house);
    const frBar = house.root().getByRole('toolbar', {name: 'Modification de la page'});
    await expect(frBar.getByRole('button', {name: 'Défaire'})).toBeDisabled();
    await expect(badge(house, 'light:light.kitchen_island')).toHaveAccessibleName(/^Retirer /);
    await badge(house, 'light:light.kitchen_island').click();
    await expect(live(house)).toHaveText('Retiré, annulation possible');
    await expect(toast(house).getByRole('button', {name: 'Défaire'})).toBeVisible();
    await frBar.getByRole('button', {name: 'Réinitialiser cette page'}).click();
    await expect(dialog(house).getByRole('heading')).toHaveText('Réinitialiser Lumières à la disposition du panneau ?');
    await dialog(house).getByRole('button', {name: 'Réinitialiser'}).click();
    await expect(live(house)).toHaveText('Page réinitialisée');
  });
});

test.describe('for a screen reader', () => {
  test.use({houseOpts: {cfg: LINK_CFG, time: AFTERNOON}});

  test('axe finds nothing serious in edit mode with the badges and the open question', async ({house}) => {
    await editLights(house);
    await reset(house).click();
    await expect(dialog(house)).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});
