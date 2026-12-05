// Home's status view on the new surfaces (spec 30 ticket A6, #646): the header is a glass bar with the house's name over the people and two capsules,
// the weather card is a hero on a sky, the six tiles are summary tiles, and a room card for each room sits under the scenes. Driven as a person drives it:
// what is on screen, what a tap shows, and axe; the phone’s Home is test/e2e/home-phone.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, phoneOnly, fontsLoaded} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {pill} from './live';

test.beforeEach(({house}) => fontsLoaded(house));

test.describe('the full house on a tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test.beforeEach(() => tabletOnly());

  test('the six tiles are summary tiles: the name, a big figure and a line, in order', async ({house}) => {
    await house.tab('home');
    const tiles = house.root().locator('#hhome hp-glance-tile hp-device-tile');
    await expect(tiles).toHaveCount(6);
    for (const tile of await tiles.all()) {
      await expect(tile.locator('.dt.sum')).toBeVisible();
      await expect(tile.locator('.dt-foot .state')).toBeVisible();
      await expect(tile.locator('.chev')).toBeVisible();
    }
  });

  test('a tap on a tile’s chevron is a tap on the tile: it shows the tab', async ({house}) => {
    await house.tab('home');
    const chevron = house.root().locator('#hhome hp-glance-tile[data-key="climate"] hp-device-tile .chev');
    await expect(chevron).toBeVisible();
    // the press goes through the chevron to the tile's tap beneath it (the chevron is a drawing), so the hit target is the tap and not the chevron: the click is forced to the chevron's place
    await chevron.click({force: true});
    await expect(house.root().locator('#pane-climate')).toBeVisible();
  });

  test('the weather card is a hero on a sky, and its figure is large', async ({house}) => {
    await house.tab('home');
    const hero = house.root().locator('#pane-home #hwx');
    await expect(hero).toBeVisible();
    const sky = await hero.evaluate(el => getComputedStyle(el).backgroundImage);
    expect(sky).toContain('linear-gradient');
    const size = await hero
      .locator('hp-weather-card .hbig .num')
      .evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(80);
  });

  test('every room has a card under the scenes, and a tap opens the room', async ({house}) => {
    await house.tab('home');
    const section = house.root().locator('#pane-home');
    await expect(section.getByRole('heading', {name: 'Rooms'})).toBeVisible();
    const cards = section.locator('hp-room-card');
    await expect(cards).toHaveCount(5);
    // the Living room has lights and a thermostat: its capsules say so
    const living = section
      .locator('hp-room-card[areaid="living_room"], hp-room-card')
      .filter({hasText: 'Living room'})
      .first();
    await expect(living).toContainText(/\d+ lights? on|Lights off/);
    await living.click();
    await expect(house.root().locator('#pane-room')).toBeVisible();
    await expect(house.root().locator('#pane-room hp-header-bar h1')).toHaveText('Living room');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#pane-home #hhome hp-room-card')).toHaveCount(5);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('the header bar on a wide tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test.beforeEach(() => tabletOnly());

  test('is a glass bar with two capsules, and each one shows its tab', async ({house}) => {
    await house.page.setViewportSize({width: 1440, height: 900});
    await house.tab('home');
    const caps = house.root().locator('#pane-home hp-header-capsules .hcap, .head hp-header-capsules .hcap');
    await expect(caps.first()).toBeVisible();
    await expect(house.root().locator('.head.bar .hcap[data-key="lights"]')).toContainText(/lights? on|Lights off/);
    await house.root().locator('.head.bar .hcap[data-key="lights"]').click();
    await expect(house.root().locator('#pane-lights')).toBeVisible();
  });

  test('blurs once: the bar’s glass blurs, and nothing in the bar blurs again', async ({house}) => {
    await house.page.setViewportSize({width: 1440, height: 900});
    await house.tab('home');
    await expect(pill(house)).toBeVisible(); // the car charges in this house: the pill is in the bar
    const {bar, again} = await house.page.evaluate(() => {
      const head = document.querySelector('home-panel')!.shadowRoot!.querySelector('.head.bar')!;
      const again: string[] = [];
      const visit = (root: ParentNode) => {
        for (const el of root.querySelectorAll('*')) {
          if (el.matches('.pop, hp-settings-popup, hp-status-popup')) continue; // the popups hang below the bar and blur on their own
          const filter = getComputedStyle(el).backdropFilter;
          if (filter && filter !== 'none') again.push(`${el.localName}.${el.className}`);
          if (el.shadowRoot) visit(el.shadowRoot);
        }
      };
      visit(head);
      return {bar: getComputedStyle(head, '::before').backdropFilter, again};
    });
    expect(bar).toContain('blur(');
    expect(again).toEqual([]);
  });

  test('at 1180 px and at a 12.9-inch iPad’s 1366 px the capsules give way and the greeting, the people and the clock stay on one row', async ({
    house,
  }) => {
    await house.tab('home');
    for (const width of [1180, 1366]) {
      await house.page.setViewportSize({width, height: 1024});
      await expect(house.root().locator('.head.bar .hcap').first()).toBeHidden();
      const [hello, clock, title] = await Promise.all([
        house.root().locator('.head.bar #hello').boundingBox(),
        house.root().locator('.head.bar #clock').boundingBox(),
        house.root().locator('.head.bar #hello h1').boundingBox(),
      ]);
      expect(Math.abs((hello?.y ?? 0) - (clock?.y ?? 0)), `${width}`).toBeLessThan(60);
      // the greeting is one line
      expect(title?.height ?? 0, `${width}`).toBeLessThan(60);
    }
  });
});

test.describe('the house’s name', () => {
  test.use({houseOpts: {house: 'bare', time: AFTERNOON, frozen: true}});

  test('is over the people in the header bar', async ({house}) => {
    tabletOnly();
    await expect(house.root().locator('.head.bar .hhouse')).toHaveText('Maple House');
  });
});

test.describe('on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test.beforeEach(() => phoneOnly());

  test('the tiles draw no chevron, as before: the whole card is the target', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile').first()).toBeVisible();
    await expect(house.root().locator('#hhome hp-device-tile .chev').first()).toBeHidden();
  });

  test('Home has no bar, no capsules and no Rooms section', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('.head.bar')).toHaveCount(0);
    await expect(house.root().locator('.hcap')).toHaveCount(0);
    await expect(house.root().locator('hp-room-card')).toHaveCount(0);
  });
});

// Material keeps no chevron on a tile (the state layer says it is tappable, #468); Home is on the page grid like the other design's, four columns at 1024 px (#693)
test.describe('Material on a tablet', () => {
  test.use({
    viewport: {width: 1024, height: 768},
    houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true},
  });
  test.beforeEach(() => tabletOnly());

  test('the tiles draw no chevron and are three across beside the weather card, on the page grid', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hhome hp-device-tile .chev').first()).toBeHidden();
    // the page grid's four equal columns (spec 40, #693): the weather card takes the first, a tall one, and the tiles the three beside it (the 2.x layout)
    await expect(house.root().locator('#hhome')).toHaveAttribute('columns', '4');
    const columns = await house
      .root()
      .locator('#hhome hp-glance-tile')
      .evaluateAll(es => new Set(es.map(e => Math.round(e.getBoundingClientRect().left))).size);
    expect(columns).toBe(3);
  });
});
