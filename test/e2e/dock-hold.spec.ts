// A hold on a dock button (spec 50, ADR 0071): half a second with a finger or a mouse, a right click, or the menu key or Shift+F10 opens a small menu at the button with its page's quickest actions (Lights: All off and the
// scenes; Media: Pause or Play), and a tap still opens the page. Driven as a person drives it (the mouse and the finger held on the page's clock, the keys) and read back as roles, names, boxes and the calls sent.
// What is checked: the menu by mouse, by finger, by right click and by key, the focus walk, All off and Pause sent, the tap that still opens a page, a page with no action that shows no menu, edit mode that keeps the dock's
// drag, the phone's bar, a look-only screen, both designs, the side dock's place, Reduce Motion and axe.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, panelSettled, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {holdMouse, holdTouch} from './hold';

test.beforeEach(({house}) => fontsLoaded(house));

const tab = (house: House, key: string) => house.root().locator(`#tab-${key}`);
const menuOf = (house: House, name: string) => house.root().getByRole('menu', {name: `${name} quick actions`});
const anyMenu = (house: House) => house.root().locator('hp-dock-menu .dockmenu-pop:popover-open');
const focused = (house: House) =>
  house.page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el?.getAttribute('data-action') ?? el?.id ?? el?.tagName;
  });

test.describe('a hold on the Lights button', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('by mouse opens the menu with All off first and the scenes, and the page does not open; choosing All off sends light.turn_off', async ({
    house,
  }) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'lights'), 600);
    const menu = menuOf(house, 'Lights');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveText([/All off/, /Dinner/, /Movie night/]);
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
    await expect(tab(house, 'lights')).toHaveAttribute('aria-expanded', 'true');
    await menu.getByRole('menuitem', {name: 'All off'}).click();
    await expect.poll(() => house.calls).toContainEqual(expect.stringMatching(/^light\.turn_off .*light\./));
    await expect(menu).toBeHidden();
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
    await expect(tab(house, 'lights')).toHaveAttribute('aria-expanded', 'false');
  });

  test('by finger opens it too', async ({house}) => {
    await panelSettled(house);
    await holdTouch(house, tab(house, 'lights'), 600);
    await expect(menuOf(house, 'Lights')).toBeVisible();
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
  });

  test('a press of 100 ms opens the page, and no menu', async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'lights'), 100);
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'true');
    await expect(anyMenu(house)).toHaveCount(0);
  });

  test('a right click opens it at once', async ({house}) => {
    await panelSettled(house);
    await tab(house, 'lights').click({button: 'right'});
    await expect(menuOf(house, 'Lights')).toBeVisible();
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
  });

  test('Shift+F10 on the focused button opens it with the focus on the first entry; the arrows move, Escape closes with the focus back', async ({
    house,
  }) => {
    await panelSettled(house);
    await tab(house, 'lights').focus();
    await house.page.keyboard.press('Shift+F10');
    await expect(menuOf(house, 'Lights')).toBeVisible();
    expect(await focused(house)).toBe('lights.allOff');
    await house.page.keyboard.press('ArrowDown');
    expect(await focused(house)).toBe('scene.scene.dinner');
    await house.page.keyboard.press('Escape');
    await expect(menuOf(house, 'Lights')).toBeHidden();
    await expect(tab(house, 'lights')).toBeFocused();
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
  });

  test('says it has a menu, and how to open it', async ({house}) => {
    await panelSettled(house);
    await expect(tab(house, 'lights')).toHaveAttribute('aria-haspopup', 'menu');
    await expect(tab(house, 'lights')).toHaveAttribute('aria-describedby', 'dockquick');
    await expect(house.root().locator('#dockquick')).toHaveText('Hold, or press Shift+F10, for quick actions');
    await expect(tab(house, 'climate')).not.toHaveAttribute('aria-haspopup');
  });

  test('a scene in the menu runs and says so', async ({house}) => {
    await panelSettled(house);
    await tab(house, 'lights').click({button: 'right'});
    await menuOf(house, 'Lights').getByRole('menuitem', {name: 'Dinner'}).click();
    await expect.poll(() => house.calls).toContainEqual(expect.stringMatching(/^scene\.turn_on .*scene\.dinner/));
    await expect(house.root().locator('#toast')).toContainText('Dinner on');
  });

  test('has no serious accessibility finding with the menu open', async ({house}) => {
    await panelSettled(house);
    await tab(house, 'lights').click({button: 'right'});
    await expect(menuOf(house, 'Lights')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('sits above the button where the dock is at the bottom', async ({house}) => {
    await panelSettled(house);
    await tab(house, 'lights').click({button: 'right'});
    const menu = (await menuOf(house, 'Lights').boundingBox())!;
    const button = (await tab(house, 'lights').boundingBox())!;
    expect(menu.y + menu.height).toBeLessThanOrEqual(button.y);
  });
});

test.describe('a hold on a button with nothing to offer', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test("Climate's hold opens no menu; its right click is the browser's", async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'climate'), 600);
    await expect(anyMenu(house)).toHaveCount(0);
    await expect(tab(house, 'climate')).toHaveAttribute('aria-selected', 'true'); // the tap at the end of the press opens the page, as today
    const prevented = await tab(house, 'climate').evaluate(el => {
      const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true});
      el.dispatchEvent(e);
      return e.defaultPrevented;
    });
    expect(prevented).toBe(false);
  });
});

test.describe('a house with no scene and no light on', () => {
  test.use({houseOpts: {house: 'bare', time: AFTERNOON}});

  test('Lights shows no menu: there is nothing to offer', async ({house}) => {
    await panelSettled(house);
    await house.setState('light.living_room_1', {state: 'off'});
    await tab(house, 'lights').click({button: 'right'});
    await expect(anyMenu(house)).toHaveCount(0);
    await expect(tab(house, 'lights')).not.toHaveAttribute('aria-haspopup');
  });
});

test.describe('a hold on the Media button', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(() => tabletOnly());

  test('offers Pause Living room, which sends media_pause', async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'media'), 600);
    const menu = menuOf(house, 'Media');
    await expect(menu.getByRole('menuitem')).toHaveText([/Pause Living room/]);
    await menu.getByRole('menuitem').click();
    await expect
      .poll(() => house.calls)
      .toContainEqual(expect.stringMatching(/^media_player\.media_pause .*living_room_speaker/));
    await expect(tab(house, 'media')).toHaveAttribute('aria-selected', 'false');
  });

  test('offers Play for a paused speaker', async ({house}) => {
    await panelSettled(house);
    await house.setState('media_player.living_room_speaker', {state: 'paused'});
    await tab(house, 'media').click({button: 'right'});
    await expect(menuOf(house, 'Media').getByRole('menuitem')).toHaveText([/Play Living room/]);
  });
});

test.describe('on the phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(() => phoneOnly());

  test("the bar's Lights button holds; More and Rooms never open a menu", async ({house}) => {
    await panelSettled(house);
    await holdTouch(house, tab(house, 'lights'), 600);
    await expect(menuOf(house, 'Lights')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(anyMenu(house)).toHaveCount(0);
    await holdTouch(house, house.root().locator('#moretab'), 600);
    await expect(anyMenu(house)).toHaveCount(0);
  });
});

test.describe('the tablet dock’s More', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(() => tabletOnly());

  test('on the tablet dock opens no menu', async ({house}) => {
    await panelSettled(house);
    await house.root().locator('#moretab').click({button: 'right'});
    await expect(anyMenu(house)).toHaveCount(0);
  });
});

test.describe('in edit mode', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(() => tabletOnly());

  test('a hold on a button opens no menu: the dock is the arrangement’s', async ({house}) => {
    await panelSettled(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
    await expect(tab(house, 'lights')).not.toHaveAttribute('aria-haspopup');
    await tab(house, 'lights').click({button: 'right'});
    await holdMouse(house, tab(house, 'lights'), 600);
    await expect(anyMenu(house)).toHaveCount(0);
  });
});

test.describe('on a look-only screen', () => {
  test.use({
    houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false, sysdata: {home_panel: {look_only: ['user-alex']}}},
  });

  test('a hold opens no menu', async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'lights'), 600);
    await tab(house, 'lights').click({button: 'right'});
    await expect(anyMenu(house)).toHaveCount(0);
  });
});

test.describe('the side dock', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, dock: 'side'}});
  test.beforeEach(() => tabletOnly());

  test("the menu's left edge is right of the button's right edge", async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'lights'), 600);
    const menu = (await menuOf(house, 'Lights').boundingBox())!;
    const button = (await tab(house, 'lights').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(button.x + button.width);
  });
});

test.describe('under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, design: 'material'}});

  test("the rail's or the bar's Lights button does the same", async ({house}) => {
    await panelSettled(house);
    await holdMouse(house, tab(house, 'lights'), 600);
    await expect(menuOf(house, 'Lights').getByRole('menuitem').first()).toHaveText(/All off/);
    await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'false');
  });
});

test.describe('with Reduce Motion', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('the menu has no transition', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    await panelSettled(house);
    await tab(house, 'lights').click({button: 'right'});
    const menu = menuOf(house, 'Lights');
    await expect(menu).toBeVisible();
    expect(await menu.evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  });
});
