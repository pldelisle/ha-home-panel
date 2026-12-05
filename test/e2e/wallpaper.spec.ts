// The wallpaper from the house and the Blur setting (spec 30, ticket A3, ADR 0042): the house picture behind every pane, the frosted copy that
// Light paints under a surface, and Live, Light and Off as a person chooses them in the Glass submenu. What is read back is what the frame
// shows: attributes on `.app`, custom properties, and computed styles of the rail and of the layer behind the page.
// The pictures are made-up SVGs under test/e2e/wallpapers/ (a house by day and by night, plain white and plain black); no real place.
// Reduce Transparency cannot be emulated by Playwright, so it and the WebKit rule are tested as the pure function `resolveBlur`.
import {test, expect, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {backToModules, openSubmenu, popup, setTheme} from './settings-controls';

const PICTURES = {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'};
const WITH_HOUSE = {...FULL_CFG, house_image: PICTURES};

const app = (house: House) => house.root().locator('.app');
const rail = (house: House) => house.root().locator('.rail');
/** the layer behind the page, as the browser computes it */
const behind = (house: House) =>
  app(house).evaluate(el => {
    const style = getComputedStyle(el, '::before');
    return {image: style.backgroundImage, filter: style.filter, transform: style.transform};
  });
const surface = (house: House) =>
  rail(house).evaluate(el => {
    const style = getComputedStyle(el);
    return {
      backdrop: style.backdropFilter,
      image: style.backgroundImage,
      attachment: style.backgroundAttachment,
      color: style.backgroundColor,
    };
  });
/** the content layer's surfaces, as the recipe draws them: a frame card (the Home pane's) and a device tile (a lock's, on the Security pane) */
async function content(house: House) {
  const read = (el: Element) => {
    const style = getComputedStyle(el);
    return {backdrop: style.backdropFilter, image: style.backgroundImage, color: style.backgroundColor};
  };
  // not the weather card: on a tablet it is a hero on an opaque sky of its own. A tablet's Home has no Who's home card (the header's
  // avatars say it), so the first glass surface of the Home pane, drawn with the content layer's recipe, stands in for it there
  const card = await house.root().locator('.card:not(#hwx), #pane-home .hp-glass').first().evaluate(read);
  // the settings popup the Blur was chosen in is still open, and on a tablet it now reaches over the dock: Escape closes it, as a person would, before the tab
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('#setpop')).toBeHidden();
  if (isPhone(house)) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="cams"] button').click();
    await expect(house.root().locator('#pane-cams')).toBeVisible();
  } else await house.tab('cams');
  const tile = await house.root().locator('#pane-cams hp-device-tile .dt').first().evaluate(read);
  return {card, tile};
}
/** Live, Light or Off, as the Glass submenu offers them */
async function chooseBlur(house: House, blur: 'live' | 'light' | 'off') {
  await openSubmenu(house, 'glass');
  await popup(house).locator(`[data-blur-set="${blur}"]`).dispatchEvent('click');
  await expect(app(house)).toHaveAttribute('data-blur', blur);
  await backToModules(house);
}

test.describe('the house picture as the wallpaper', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON}});

  test('is the day picture in light, blurred, saturated and scaled, with the veil over it', async ({house}) => {
    await expect(app(house)).toHaveAttribute('data-house', '');
    await expect(app(house)).toHaveCSS('--hp-wall', /house-day\.svg/);
    const wall = await behind(house);
    expect(wall.image).toContain('house-day.svg');
    expect(wall.image).toContain('linear-gradient'); // the veil
    expect(wall.filter).toBe(`blur(${isPhone(house) ? 30 : 34}px) saturate(1.25)`); // 30 px on a phone
    expect(wall.transform).toBe('matrix(1.15, 0, 0, 1.15, 0, 0)');
  });

  test('is the night picture in dark', async ({house}) => {
    await setTheme(house, 'dark');
    await expect(app(house)).toHaveCSS('--hp-wall', /house-night\.svg/);
    expect((await behind(house)).image).toContain('house-night.svg');
  });

  test('keeps the glass wallpaper of the Glass setting for its base colour, and None takes the picture away with the glass', async ({
    house,
  }) => {
    await expect(app(house)).toHaveAttribute('data-wp', 'dawn');
    await openSubmenu(house, 'glass');
    await popup(house).locator('[data-gl="none"]').dispatchEvent('click');
    await expect(app(house)).not.toHaveAttribute('data-house', /.*/);
    await expect(app(house)).not.toHaveClass(/\bgl\b/);
  });

  test('the Glass submenu offers the Surface: Glass, Frosted and Paper, with Glass chosen', async ({house}) => {
    await openSubmenu(house, 'glass');
    const options = popup(house).locator('[data-blur-set]');
    await expect(options).toHaveText(['Glass', 'Frosted', 'Paper']);
    await expect(popup(house).locator('[data-blur-set="live"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(popup(house).getByRole('group', {name: 'Surface'})).toBeVisible();
  });
});

test.describe('choosing a wallpaper over the house picture', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON}});

  test('House is offered and chosen at first; a glass wallpaper takes the picture away, and House brings it back', async ({
    house,
  }) => {
    await openSubmenu(house, 'glass');
    await expect(popup(house).locator('[data-gl="house"]')).toBeChecked();
    await expect(popup(house).locator('[data-gl="house"] .swn')).toHaveText('House');
    await popup(house).locator('[data-gl="lake"]').dispatchEvent('click');
    await expect(app(house)).toHaveAttribute('data-wp', 'lake');
    await expect(app(house)).not.toHaveAttribute('data-house', /.*/);
    expect((await behind(house)).image).not.toContain('house-day.svg');
    await expect(popup(house).locator('[data-gl="lake"]')).toBeChecked();
    await expect(popup(house).locator('[data-gl="house"]')).not.toBeChecked();
    // the choice is kept on this device
    await house.page.reload();
    await expect(house.root().locator('.app')).toHaveAttribute('data-wp', 'lake');
    await expect(house.root().locator('.app')).not.toHaveAttribute('data-house', /.*/);
    await openSubmenu(house, 'glass');
    await popup(house).locator('[data-gl="house"]').dispatchEvent('click');
    await expect(app(house)).toHaveAttribute('data-house', '');
    await expect(app(house)).toHaveCSS('--hp-wall', /house-day\.svg/);
  });

  test('House after None turns the glass back on, under the picture', async ({house}) => {
    await openSubmenu(house, 'glass');
    await popup(house).locator('[data-gl="none"]').dispatchEvent('click');
    await expect(app(house)).not.toHaveClass(/\bgl\b/);
    await popup(house).locator('[data-gl="house"]').dispatchEvent('click');
    await expect(app(house)).toHaveClass(/\bgl\b/);
    await expect(app(house)).toHaveAttribute('data-house', '');
    await expect(popup(house).locator('[data-gl="house"]')).toBeChecked();
  });
});

test.describe('wallpaper: none in the config', () => {
  test.use({houseOpts: {cfg: {...WITH_HOUSE, wallpaper: 'none'}, time: AFTERNOON}});

  test('turns the house wallpaper off and leaves the glass wallpapers working', async ({house}) => {
    await expect(app(house)).not.toHaveAttribute('data-house', /.*/);
    await openSubmenu(house, 'glass');
    await expect(popup(house).locator('[data-gl="house"]')).toHaveCount(0);
    await backToModules(house);
    await expect(app(house)).toHaveAttribute('data-wp', 'dawn');
    await expect(app(house)).toHaveClass(/\bgl\b/);
    expect(await app(house).evaluate(el => (el as HTMLElement).style.getPropertyValue('--hp-wall'))).toBe('');
    expect((await behind(house)).image).not.toContain('house-day.svg');
  });
});

test.describe('without a house picture', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('the glass wallpapers show as they did, and Light paints the wallpaper colour under the fill', async ({
    house,
  }) => {
    await expect(app(house)).not.toHaveAttribute('data-house', /.*/);
    await expect(app(house)).toHaveAttribute('data-wp', 'dawn');
    expect((await behind(house)).filter).toBe('none');
    await chooseBlur(house, 'light');
    const light = await surface(house);
    expect(light.backdrop).toBe('none');
    expect(light.image).toContain('linear-gradient'); // the fill and the veil; there is no picture to copy
    expect(light.image).not.toContain('blob:');
  });
});

test.describe('the Blur setting', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON}});

  test('is Live at first: the rail blurs what is behind it', async ({house}) => {
    await expect(app(house)).toHaveAttribute('data-blur', 'live');
    const live = await surface(house);
    expect(live.backdrop).not.toBe('none');
    expect(live.image).toBe('none');
  });

  test('Light draws the pre-blurred copy under the fill, fixed to the viewport, and no backdrop filter', async ({
    house,
  }) => {
    await chooseBlur(house, 'light');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-blur'))).toBe('light');
    // the copy is drawn once, offscreen: an object URL the frame holds
    await expect(app(house)).toHaveCSS('--hp-frost-img', /^url\("blob:/);
    const light = await surface(house);
    expect(light.backdrop).toBe('none');
    expect(light.image).toContain('blob:');
    expect(light.attachment).toContain('fixed');
    // the content layer's cards and tiles too: the copy under their fill, and not a backdrop filter
    const {card, tile} = await content(house);
    for (const one of [card, tile]) {
      expect(one.backdrop).toBe('none');
      expect(one.image).toContain('blob:');
    }
    // and the copy is small, an image, and blurred past recognition: a few kilobytes at most
    const copy = await app(house).evaluate(async el => {
      const url = (el as HTMLElement).style.getPropertyValue('--hp-frost-img').replace(/^url\("|"\)$/g, '');
      const blob = await (await fetch(url)).blob();
      return {type: blob.type, size: blob.size};
    });
    expect(copy.type).toMatch(/^image\//);
    expect(copy.size).toBeLessThan(30_000);
    // it is drawn once per picture: choosing Light again, or Live and Light, asks for no second copy
    const first = await app(house).evaluate(el => (el as HTMLElement).style.getPropertyValue('--hp-frost-img'));
    await chooseBlur(house, 'live');
    await chooseBlur(house, 'light');
    await expect(app(house)).toHaveCSS('--hp-frost-img', first);
  });

  test('Light gives the glass lens up, which a backdrop filter needs', async ({house, browserName}) => {
    test.skip(browserName !== 'chromium', 'the lens is Chromium only');
    await expect(app(house)).toHaveClass(/\bmc\b/);
    await chooseBlur(house, 'light');
    await expect(app(house)).not.toHaveClass(/\bmc\b/);
    await chooseBlur(house, 'live');
    await expect(app(house)).toHaveClass(/\bmc\b/);
  });

  test('Off is Paper: the rail takes the opaque paper colour and no filter, no picture', async ({house}) => {
    await chooseBlur(house, 'off');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-blur'))).toBe('off');
    const off = await surface(house);
    expect(off.backdrop).toBe('none');
    expect(off.image).toBe('none');
    expect(off.color).toBe('rgb(255, 252, 247)');
    // the cards and the tiles are solid too: no filter, no picture, the paper's own colour
    const {card, tile} = await content(house);
    for (const one of [card, tile]) {
      expect(one.backdrop).toBe('none');
      expect(one.image).not.toContain('blob:');
      expect(one.color).toBe('rgb(255, 252, 247)');
    }
    await house.tab('home');
    await setTheme(house, 'dark');
    expect((await surface(house)).color).toBe('rgb(48, 45, 41)');
  });

  test('is kept on this device: a panel that starts with Light stored is Light', async ({house}) => {
    await chooseBlur(house, 'light');
    await house.page.reload();
    await expect(house.root().locator('.app')).toHaveAttribute('data-blur', 'light');
  });
});

test.describe('the Surface setting in French', () => {
  test.use({houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON, lang: 'fr'}});

  test('is Verre, Givré and Papier under Surface', async ({house}) => {
    await openSubmenu(house, 'glass');
    await expect(popup(house).locator('[data-blur-set]')).toHaveText(['Verre', 'Givré', 'Papier']);
    await expect(popup(house).getByRole('group', {name: 'Surface'})).toBeVisible();
  });
});
