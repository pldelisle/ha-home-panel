// The Automations pane on the glass recipe (spec 30, A13; ADR 0042): its cards are surfaces of the kit's recipe, and on WebKit, where a live blur ghosts the previous flow drawing
// behind it, the pane is drawn with the Light blur: no backdrop filter anywhere on screen, the pre-blurred copy of the wallpaper under each card's fill. The engine here is Chromium
// whose user agent says Safari (the rule reads the user agent: `isWebKit`, src/core/blur.ts), so what is asserted is the panel's decision and the CSS it gives, not WebKit's compositor.
import {test, expect, isPhone, tabletOnly, phoneOnly, chromiumOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.beforeEach(({house}) => fontsLoaded(house));

// an iPad's Safari, and the Chrome of a tablet: both say AppleWebKit, only the first is WebKit
const SAFARI =
  'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const WITH_HOUSE = {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}};

// in a real WebKit the panel decides on the Light blur whatever the setting (that is what this file's WebKit tests prove), so a test of the Live blur has nothing to measure there
const WEBKIT_DRAWS_LIGHT = 'the Live blur is not drawn in WebKit: the pane takes the Light blur (src/core/blur.ts)';

const app = (house: House) => house.root().locator('#app');

// the tab: the rail's on a tablet, More's list on a phone (Automations is not one of the bar's four)
const openAuto = async (house: House) => {
  if (!isPhone(house)) return house.tab('auto');
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="auto"] button').click();
  await expect(house.root().locator('#pane-auto')).toBeVisible();
};

/** every element of the panel on screen, in every shadow root, that filters what is behind it, as `tag.class` */
const blurred = (house: House) =>
  house.page.evaluate(() => {
    const out: string[] = [];
    const walk = (root: ParentNode) => {
      for (const el of root.querySelectorAll('*')) {
        // a sheet that is shut has a scrim that is not drawn
        if (el.shadowRoot) walk(el.shadowRoot);
        if (!el.checkVisibility()) continue;
        const style = getComputedStyle(el);
        if (style.backdropFilter !== 'none' && style.backdropFilter !== '')
          out.push(
            `${el.localName}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`,
          );
      }
    };
    walk(document.querySelector('home-panel')!.shadowRoot!);
    return out;
  });

/** the cards of the pane, with what each draws as its surface */
const cards = (house: House) =>
  house
    .root()
    .locator('#pane-auto .aubox')
    .evaluateAll(els =>
      els.map(el => {
        const style = getComputedStyle(el);
        return {
          cls: String(el.className),
          backdrop: style.backdropFilter,
          image: style.backgroundImage,
          shadow: style.boxShadow,
          radius: style.borderTopLeftRadius,
        };
      }),
    );

test.describe('on Chromium, with the Live blur', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('every card is a surface of the recipe: a fill over a live blur, a rim and a lift, one blur each', async ({
    house,
  }) => {
    tabletOnly();
    chromiumOnly(WEBKIT_DRAWS_LIGHT);
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'live');
    const found = await cards(house);
    // the Today card, a card or two for the flows and the list of every automation
    expect(found.length).toBeGreaterThanOrEqual(3);
    for (const card of found) {
      expect(card.cls).toContain('hp-glass');
      expect(card.backdrop).toMatch(/blur\(28px\)/);
      expect(card.shadow).toContain('inset'); // the rim
      expect(card.radius).toBe('26px'); // the recipe's radius, not the legacy card's
    }
    // nothing inside a card blurs again
    const inside = await house
      .root()
      .locator('#pane-auto .aubox *')
      .evaluateAll(els => els.filter(el => getComputedStyle(el).backdropFilter !== 'none').map(el => el.localName));
    expect(inside).toEqual([]);
  });
});

test.describe('on WebKit', () => {
  test.use({userAgent: SAFARI, houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON, frozen: true}});

  test('the pane is drawn with the Light blur: no backdrop filter on screen, the wallpaper’s copy under each card', async ({
    house,
  }) => {
    tabletOnly();
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    await expect(app(house)).toHaveCSS('--hp-frost-img', /^url\("blob:/);
    expect(await blurred(house)).toEqual([]);
    const found = await cards(house);
    expect(found.length).toBeGreaterThanOrEqual(3);
    for (const card of found) {
      expect(card.cls).toContain('hp-glass');
      expect(card.backdrop).toBe('none');
      expect(card.image).toContain('blob:'); // the copy, fixed to the viewport under the fill
      expect(card.shadow).toContain('inset'); // the rim is still there
    }
  });

  test('a flow drawing has no blurred surface above it, and a layer of its own', async ({house}) => {
    tabletOnly();
    await openAuto(house);
    const graph = house.root().locator('#pane-auto .auc .augraph svg').first();
    await expect(graph).toBeVisible({timeout: 10_000});
    const above = await graph.evaluate(svg => {
      const out: string[] = [];
      let el: Element | null = svg;
      for (; el; el = el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null) {
        const style = getComputedStyle(el);
        if (style.backdropFilter !== 'none' && style.backdropFilter !== '') out.push(el.localName);
      }
      return out;
    });
    expect(above).toEqual([]);
    const box = house.root().locator('#pane-auto .auc .augraph').first();
    await expect(box).toHaveCSS('isolation', 'isolate');
  });

  test('the Live setting is kept for the other panes: Lights blurs live, and Automations is Light again on return', async ({
    house,
  }) => {
    tabletOnly();
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    await house.tab('lights');
    await expect(app(house)).toHaveAttribute('data-blur', 'live');
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    // the person's choice is still Live: nothing was written
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-blur'))).toBeNull();
  });

  test('a person who chose Off keeps it in the pane: solid cards', async ({house}) => {
    tabletOnly();
    // this screen's own look ("Only on this screen", spec 41): the browser's storage is the look's owner
    await house.page.evaluate(() => {
      localStorage.setItem('home-panel-scope', 'device');
      localStorage.setItem('home-panel-blur', 'off');
    });
    await house.page.reload();
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'off');
    for (const card of await cards(house)) {
      expect(card.backdrop).toBe('none');
      expect(card.image).not.toContain('blob:');
    }
  });
});

test.describe('on WebKit, on a phone', () => {
  test.use({userAgent: SAFARI, houseOpts: {cfg: WITH_HOUSE, time: AFTERNOON}});

  test('the flow’s sheet is drawn with the Light blur too, and blurs nothing', async ({house}) => {
    phoneOnly();
    await openAuto(house);
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    expect(await blurred(house)).toEqual([]);
    const pane = house.root().locator('#pane-auto');
    await pane.locator('.aurow[data-au="front_door_light"]').click();
    await expect(pane.locator('hp-sheet .sheet')).toBeVisible();
    await expect(pane.locator('hp-sheet hp-flow-card .augraph svg')).toBeVisible({timeout: 10_000});
    await expect(app(house)).toHaveAttribute('data-blur', 'light');
    expect(await blurred(house)).toEqual([]);
  });
});

// the framed card of the sheet is the sheet's, not a surface of its own
test.describe('the flow in a phone’s sheet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('draws no glass of its own inside the sheet', async ({house}) => {
    phoneOnly();
    chromiumOnly(WEBKIT_DRAWS_LIGHT);
    await openAuto(house);
    const pane = house.root().locator('#pane-auto');
    await pane.locator('.aurow[data-au="front_door_light"]').click();
    const card = pane.locator('hp-sheet hp-flow-card .auc.ausel');
    await expect(card).toBeVisible();
    await expect(card).not.toHaveClass(/hp-glass/);
    await expect(card).toHaveCSS('backdrop-filter', 'none');
    // under the Live blur the scrim behind the sheet still blurs the page, once
    expect((await blurred(house)).filter(b => b.startsWith('div.sheet'))).toHaveLength(1);
  });
});

// Material draws the cards as tonal containers, with no blur or rim
test.describe('under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'}});

  test('the cards are solid: the card colour, no blur, no rim', async ({house}) => {
    tabletOnly();
    await openAuto(house);
    const [first] = await cards(house);
    expect(first.backdrop).toBe('none');
    expect(first.shadow).toBe('none');
    expect(first.image).toBe('none');
  });
});
