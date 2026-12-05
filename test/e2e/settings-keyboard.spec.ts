// The Settings popup without a pointer, and at the narrowest phone (spec 41, D17): the gear opens it from the keyboard, every module opens its submenu with Enter, Escape returns to the
// modules with the focus on the module that opened it, and the focus never leaves the popup. At 320 px of width the popup scrolls inside itself and no module is cut off at either side.
import {test, expect, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {popup} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the module buttons that open a submenu, in the popup's order */
const modules = (house: House) =>
  popup(house)
    .locator('[data-open]')
    .evaluateAll(els => els.map(el => el.getAttribute('data-open')!));
/** what has the focus: the deepest active element, through the shadow roots */
const focused = (house: House) =>
  house.page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el ? {open: el.getAttribute('data-open'), back: el.hasAttribute('data-back'), tag: el.localName} : null;
  });
/** the popup holds the focus: the focused element is inside `hp-settings-popup` */
const inPopup = (house: House) =>
  house.page.evaluate(() => {
    const host = document.querySelector('home-panel')?.shadowRoot?.querySelector('hp-settings-popup');
    return host?.shadowRoot?.activeElement != null;
  });

test('every module opens from the keyboard, and Escape comes back to the module that opened it', async ({house}) => {
  await house.root().locator('#gear').focus();
  await house.page.keyboard.press('Enter');
  await expect(house.root().locator('#setpop')).toBeVisible();
  const names = await modules(house);
  // Appearance, Text size, Design and Glass on every screen; This screen on a tablet; People for an admin
  expect(names).toEqual(expect.arrayContaining(['appearance', 'text', 'design', 'glass', 'people']));
  if (!isPhone(house)) expect(names).toContain('screen');
  for (const name of names) {
    await popup(house).locator(`[data-open="${name}"]`).focus();
    await house.page.keyboard.press('Enter');
    await expect(popup(house).locator('[data-back]')).toBeVisible();
    await expect.poll(() => focused(house)).toMatchObject({back: true});
    await house.page.keyboard.press('Escape');
    await expect(popup(house).locator(`[data-open="${name}"]`)).toBeVisible();
    await expect.poll(() => focused(house), `focus is back on ${name}`).toMatchObject({open: name});
    expect(await inPopup(house), `the focus stays in the popup after ${name}`).toBe(true);
  }
  // Escape at the modules closes the popup, as a dialog does
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('#setpop')).toBeHidden();
});

test.describe('at 320 px of width', () => {
  test.use({viewport: {width: 320, height: 568}});

  test('the popup scrolls inside itself and no module is cut off', async ({house}) => {
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    const box = (await house.root().locator('#setpop').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320 + 0.5);
    for (const name of await modules(house)) {
      const module = popup(house).locator(`[data-open="${name}"]`);
      await module.scrollIntoViewIfNeeded();
      const own = (await module.boundingBox())!;
      expect(own.x, `${name} starts inside the screen`).toBeGreaterThanOrEqual(box.x - 0.5);
      expect(own.x + own.width, `${name} ends inside the screen`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
    // whatever is under the fold is reached by scrolling the popup, not the page
    const scroller = await popup(house).evaluate(el => {
      const cc = el.shadowRoot!.querySelector<HTMLElement>('.cc')!;
      for (
        let node: HTMLElement | null = cc;
        node;
        node = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host as HTMLElement)
      ) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY)) return true;
        if (node.id === 'setpop') break;
      }
      return false;
    });
    expect(scroller, 'the popup scrolls inside itself').toBe(true);
  });
});
