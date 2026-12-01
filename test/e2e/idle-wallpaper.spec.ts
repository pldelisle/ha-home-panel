// The idle screen over the wallpaper (spec 30, A13; ADR 0042): the clock and the smart stack's card sit over the same wallpaper the panes do (the house's picture, blurred, under its veil),
// the stack's card is a surface of the glass recipe, and the Blur setting reaches it. Material draws no wallpaper, so its idle screen is the page. Phones never go idle on their own:
// they are put to sleep from the settings popup, as idle.ts does.
import {test, expect, tabletOnly, fontsLoaded, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {NIGHT, goIdle} from './idle';
import {backToModules, openSubmenu, popup} from './settings-controls';

test.beforeEach(({house}) => fontsLoaded(house));

const WITH_HOUSE = {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}};

const app = (house: House) => house.root().locator('#app');
const card = (house: House) => house.root().locator('#istk .sc');

/** what the frame's wallpaper layer draws: its pseudo-element's background, opacity and filter */
const wall = (house: House) =>
  app(house).evaluate(el => {
    const style = getComputedStyle(el, '::before');
    return {image: style.backgroundImage, opacity: style.opacity, display: style.display, filter: style.filter};
  });

/** Live, Light or Off, as the Glass submenu offers them; the popup is closed after, so that the panel can go idle */
async function chooseBlur(house: House, blur: 'light' | 'off') {
  await openSubmenu(house, 'glass');
  await popup(house).locator(`[data-blur-set="${blur}"]`).dispatchEvent('click');
  await expect(app(house)).toHaveAttribute('data-blur', blur);
  await backToModules(house);
  await house.page.keyboard.press('Escape');
}

const surface = (house: House) =>
  card(house).evaluate(el => {
    const style = getComputedStyle(el);
    return {backdrop: style.backdropFilter, image: style.backgroundImage, shadow: style.boxShadow};
  });

test.describe('with the house’s picture', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: NIGHT, theme: 'dark'}});

  test('the clock is over the wallpaper the panes have: the frame fades, the wallpaper stays', async ({house}) => {
    await goIdle(house);
    await expect(app(house)).toHaveAttribute('data-house', '');
    await expect(app(house)).toHaveClass(/\bidle\b/);
    const idle = await wall(house);
    expect(idle.display).not.toBe('none');
    expect(idle.opacity).toBe('1');
    expect(idle.image).toContain('house-night'); // the night picture, in the dark theme
    expect(idle.filter).toContain('blur('); // still blurred and saturated: a picture is never shown sharp
    // the page behind the clock is the one that fades; the wallpaper is the frame's own layer, not a child of it
    await expect(house.root().locator('.wrap')).toHaveCSS('opacity', '0');
    // and the same wallpaper as before the panel went idle
    await house
      .root()
      .locator('#idle')
      .click({position: {x: 10, y: 10}});
    await expect(house.root().locator('#idle')).toBeHidden();
    expect((await wall(house)).image).toBe(idle.image);
  });

  test('the stack’s card is a surface of the recipe: a live blur, a rim and a lift', async ({house}) => {
    await goIdle(house);
    const found = await surface(house);
    expect(found.backdrop).toMatch(/blur\(28px\)/);
    expect(found.shadow).toContain('inset');
    // the recipe's fill, not the navigation layer's thin glass
    expect(found.image).toBe('none');
  });

  test('the Light blur reaches the card: no backdrop filter, the copy of the wallpaper under its fill', async ({
    house,
  }) => {
    await chooseBlur(house, 'light');
    await goIdle(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    const found = await surface(house);
    expect(found.backdrop).toBe('none');
    expect(found.image).toContain('blob:');
    // the wallpaper behind it is the copy too, which is already blurred
    expect((await wall(house)).image).toContain('blob:');
  });

  test('the Off blur makes the card solid', async ({house}) => {
    await chooseBlur(house, 'off');
    await goIdle(house);
    const found = await surface(house);
    expect(found.backdrop).toBe('none');
    expect(found.image).not.toContain('blob:');
  });
});

test.describe('under Material', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: NIGHT, theme: 'dark', design: 'material'}});

  test('draws no wallpaper and no blur: the page and a plain card', async ({house}) => {
    tabletOnly();
    await goIdle(house);
    await expect(app(house)).not.toHaveAttribute('data-house', '');
    expect((await wall(house)).image).toBe('none');
  });
});
