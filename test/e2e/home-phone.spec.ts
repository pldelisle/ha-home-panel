// Home on a phone (spec 30 ticket A7, #647): the status view of the tablet in a phone's sizes, under Liquid Glass. The weather card is a compact hero on the sky, the
// six summary tiles are two across, the scenes row and the room chips start at the pane's gutter, and nothing is cut or sideways-scrolled at the iPhone 16's width and at
// 320 px, in both themes and both languages. Driven as a person sees it: what is on screen, what a tap shows, and axe.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, phoneOnly, fontsLoaded, type House} from './fixtures';
import {setTextSize} from './settings-controls';
import {AFTERNOON, FULL_CFG} from './houses';

// how many tiles sit across a row: the distinct left edges of the six tiles (the page grid's columns are not a style of the grid's own)
const tilesAcross = (house: House) =>
  house
    .root()
    .locator('#hhome hp-glance-tile')
    .evaluateAll(es => new Set(es.map(e => Math.round(e.getBoundingClientRect().left))).size);

test.beforeEach(({house}) => fontsLoaded(house));
test.beforeEach(() => phoneOnly());

for (const width of [393, 320]) {
  for (const lang of ['en', 'fr'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test.describe(`${width} px, ${lang}, ${theme}`, () => {
        test.use({
          viewport: {width, height: 852},
          houseOpts: {cfg: FULL_CFG, lang, theme, time: AFTERNOON, frozen: true},
        });

        test('nothing is cut, and the page does not scroll sideways', async ({house}) => {
          await house.tab('home');
          await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile')).toHaveCount(6);
          const {over, cut} = await house.page.evaluate(() => {
            const found: string[] = [];
            const visit = (root: ParentNode) => {
              for (const el of root.querySelectorAll<HTMLElement>('.name, .state, .line, .sunline, .hc, .hroom span')) {
                if (el.offsetParent === null) continue;
                const style = getComputedStyle(el);
                const ellipsis = style.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
                // a line clamped to two or three lines has more text than its box shows: the text's own lines (its height over the line's, which a glyph's overhang
                // does not change) are more than the clamp
                const lines = el.scrollHeight / parseFloat(style.lineHeight);
                const clamped = style.webkitLineClamp !== 'none' && Math.round(lines) > Number(style.webkitLineClamp);
                if (ellipsis || clamped) found.push(el.textContent?.trim() ?? '');
              }
              for (const el of root.querySelectorAll('*')) if (el.shadowRoot) visit(el.shadowRoot);
            };
            visit(document.querySelector('home-panel')!.shadowRoot!);
            const root = document.documentElement;
            return {over: root.scrollWidth - root.clientWidth, cut: found};
          });
          expect(over).toBeLessThanOrEqual(0);
          expect(cut).toEqual([]);
        });

        test('each tile holds its words, at the text sizes that keep two across: the line ends above the tile’s foot', async ({
          house,
        }) => {
          await house.tab('home');
          const tiles = house.root().locator('#hhome hp-glance-tile hp-device-tile');
          await expect(tiles).toHaveCount(6);
          for (const size of ['normal', 'large'] as const) {
            await setTextSize(house, size);
            await house.page.keyboard.press('Escape');
            await expect(house.root().locator('#pane-home #hwx')).toBeVisible();
            // "Large" still has the tiles two across, and its words are bigger than the box a fixed height would give them
            expect(await tilesAcross(house), size).toBe(2);
            for (const tile of await tiles.all()) {
              const [box, line] = await Promise.all([tile.boundingBox(), tile.locator('.line').boundingBox()]);
              expect(line!.y + line!.height, size).toBeLessThanOrEqual(box!.y + box!.height);
              expect(line!.x + line!.width, size).toBeLessThanOrEqual(box!.x + box!.width);
              const cut = await tile.locator('.line').evaluate(el => {
                const style = getComputedStyle(el);
                return Math.round(el.scrollHeight / parseFloat(style.lineHeight)) > Number(style.webkitLineClamp);
              });
              expect(cut, `${size}: a status line is cut`).toBe(false);
            }
          }
        });

        test('the weather card is a hero on the sky, a phone’s size, and it still opens the forecast', async ({
          house,
        }) => {
          await house.tab('home');
          const hero = house.root().locator('#pane-home #hwx');
          await expect(hero).toBeVisible();
          const {sky, blur} = await hero.evaluate(el => {
            const style = getComputedStyle(el);
            return {sky: style.backgroundImage, blur: style.backdropFilter};
          });
          expect(sky).toContain('linear-gradient');
          // the sky is opaque: the card draws no blur of its own
          expect(blur).toBe('none');
          const size = await hero
            .locator('hp-weather-card .hbig .num')
            .evaluate(el => parseFloat(getComputedStyle(el).fontSize));
          expect(size).toBe(68);
          await hero.getByRole('button').click();
          await expect(house.root().locator('#pane-weather hp-weather-detail')).toBeVisible();
        });

        test('the six summary tiles are two across, the scenes and the room chips start at the gutter', async ({
          house,
        }) => {
          await house.tab('home');
          const lefts = await house
            .root()
            .locator('#hhome hp-glance-tile')
            .evaluateAll(es => new Set(es.map(e => Math.round(e.getBoundingClientRect().left))).size);
          expect(lefts).toBe(2);
          const scene = await house.root().locator('#hscenes .scenetile').first().boundingBox();
          expect(Math.round(scene!.x)).toBe(16);
          const chip = await house.root().locator('#hrooms .hroom').first().boundingBox();
          expect(Math.round(chip!.x)).toBe(16);
        });

        test('has no serious or critical accessibility finding', async ({house}) => {
          await house.tab('home');
          await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile')).toHaveCount(6);
          const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
          expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
        });
      });
    }
  }
}

// the card clips its corners, so the button over it must draw its focus ring inside the card (WCAG 2.4.7)
test.describe('the weather card’s focus ring', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('is drawn inside the card, where it can be seen', async ({house}) => {
    await house.tab('home');
    const button = house.root().locator('#pane-home #hwx .hwx-open');
    for (let i = 0; i < 40 && !(await button.evaluate(el => el.matches(':focus'))); i++)
      await house.page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    const ring = await button.evaluate(el => {
      const style = getComputedStyle(el);
      return {
        style: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
        offset: parseFloat(style.outlineOffset),
        visible: el.matches(':focus-visible'),
      };
    });
    expect(ring.visible).toBe(true);
    expect(ring.style).not.toBe('none');
    expect(ring.width).toBeGreaterThan(0);
    // the ring's outer edge is at or inside the button's box, which fills the card that clips it
    expect(ring.offset + ring.width).toBeLessThanOrEqual(0);
    const [card, box] = await Promise.all([
      house.root().locator('#pane-home #hwx').boundingBox(),
      button.boundingBox(),
    ]);
    expect(box!.x).toBeGreaterThanOrEqual(card!.x);
    expect(box!.y).toBeGreaterThanOrEqual(card!.y);
    expect(box!.x + box!.width).toBeLessThanOrEqual(card!.x + card!.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(card!.y + card!.height);
  });
});

// the house picture stays at the foot of the hero, and Larger text puts the tiles in one column: at the narrowest phone nothing leaves its card or the page
test.describe('with the house picture, at Larger text, at 320 px', () => {
  test.use({
    viewport: {width: 320, height: 852},
    houseOpts: {
      cfg: {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}},
      time: AFTERNOON,
      frozen: true,
    },
  });

  test('the picture ends the hero, the tiles are one column and the page does not scroll sideways', async ({house}) => {
    await house.tab('home');
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#pane-home #hwx')).toBeVisible();
    const hero = house.root().locator('#pane-home #hwx');
    const picture = hero.locator('.house.day');
    await expect(picture).toBeVisible();
    const [card, img] = await Promise.all([hero.boundingBox(), picture.boundingBox()]);
    expect(img!.y + img!.height).toBeLessThanOrEqual(card!.y + card!.height);
    expect(img!.x).toBeGreaterThanOrEqual(card!.x);
    expect(img!.x + img!.width).toBeLessThanOrEqual(card!.x + card!.width);
    expect(await tilesAcross(house)).toBe(1);
    const over = await house.page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
    for (const tile of await house.root().locator('#hhome hp-glance-tile hp-device-tile').all()) {
      const [box, line] = await Promise.all([tile.boundingBox(), tile.locator('.line').boundingBox()]);
      expect(line!.y + line!.height).toBeLessThanOrEqual(box!.y + box!.height);
    }
  });
});

// Material keeps the Home it had on a phone: the card is the card it was, with no sky, and the tiles are two across
test.describe('Material on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test('the weather card has no sky, and the tiles are two across', async ({house}) => {
    await house.tab('home');
    const sky = await house
      .root()
      .locator('#pane-home #hwx')
      .evaluate(el => getComputedStyle(el).backgroundImage);
    expect(sky).toBe('none');
    const lefts = await house
      .root()
      .locator('#hhome hp-glance-tile')
      .evaluateAll(es => new Set(es.map(e => Math.round(e.getBoundingClientRect().left))).size);
    expect(lefts).toBe(2);
  });
});
