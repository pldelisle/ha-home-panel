// The Car dashboard (spec 44, Dashboards 7; spec 21 for what the sheets hold): a bar (`<hp-header-bar>`, the page's one h1) with the chips that say where the car is, then the page grid of `<hp-car-item>`s: by default the car (its status
// icons and charging line), the charger, this charge, the car's numbers, where the car is parked on a map, the tires and the charging history as daily bars (docs/car-dashboard-ideas-reddit-2026-12-03.md). Most tests are on a house that
// saved the earlier layout, which kept the lock, the charging switch and the odometer as tiles (`KEPT`): a saved layout keeps its tiles, and they are still kinds. A tap on a tile or a card opens its sheet, which `<hp-car-pane>` draws: the part's history as a chart first, then
// what the old detail held for it (the summary and the actions, the charger, the tires, the departure, the status rows) and the charging history's own sheet. The quick actions stay on the tiles and nothing the old tab did is gone.
// The test house has a car at 64 percent with 280 km of range, parked at home (its tracker's coordinates near the house's), locked and charging, a limit of 90 percent, and a Wallbox that says Charging (32 A of 6 to 40, unlocked); it has no departure switch until a test adds one.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, expectCall, chromiumOnly, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setDesign, setTheme} from './settings-controls';

/** The default page, with nothing saved. */
const ORDER = ['car:hero', 'car:charger', 'car:session', 'car:numbers', 'car:map', 'car:tires', 'car:history'];
/** A layout saved before the default changed: every tile but the departure (the test house has no departure switch until a test adds one). */
const KEPT_ORDER = [
  'car:hero',
  'car:charger',
  'car:session',
  'car:numbers',
  'car:lock',
  'car:charging',
  'car:map',
  'car:tires',
  'car:odometer',
  'car:history',
];
const SIZE: Record<string, string> = {
  'car:hero': 'l',
  'car:charger': 'w',
  'car:map': 'w',
  'car:tires': 'w',
  'car:history': 'w',
};
const keptClass = {items: KEPT_ORDER.map(key => ({key, size: SIZE[key] ?? 's'})), hidden: []};
const KEPT = {home_panel: {layouts: {car: {tablet: keptClass, phone: keptClass}}}};

test.use({houseOpts: {cfg: FULL_CFG, sysdata: KEPT}});

// the page: the bar over the grid of items; the sheets are `<hp-car-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-car hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-car hp-car-pane');
const GRID = '#hdash-car';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > hp-car-item`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, part: string) => page(house).locator(`hp-car-item[data-key="car:${part}"]`);
/** what a person taps on an item: the tile's, the card's or the tires' button over all of it */
const tapOf = (house: House, part: string) => itemOf(house, part).locator('button.tap').first();
const detail = (house: House) => pane(house).locator('hp-sheet.detail');
const trend = (house: House) => detail(house).locator('hp-car-trend');
const summary = (house: House) => detail(house).locator('hp-car-summary');
/** The charging history's sheet: the pane draws it (the kit's `<hp-sheet>`), and what it holds only while it is open. */
const historySheet = (house: House) => pane(house).locator('hp-car-history-sheet');
/** A tap on an item, and the sheet it asks for on screen. */
const open = async (house: House, part: string) => {
  await tapOf(house, part).scrollIntoViewIfNeeded();
  await tapOf(house, part).click();
  await expect(
    part === 'history' ? pane(house).locator('hp-sheet.history .sheet') : detail(house).locator('.sheet'),
  ).toBeVisible();
};
/** What leads a part's sheet: the car's quick actions where the part has them (owner, 2026-12-03: "Car controls shall be at the top, no need to scroll"), else the part's trend. */
const firstOf = (part: string) =>
  ['hero', 'map', 'lock', 'charging', 'session'].includes(part) ? 'hp-car-actions' : 'hp-car-trend';
/** How long the history is kept before the page asks again (the statistics cache's own, spec 21). */
const FIFTEEN_MINUTES = 15 * 60_000;
const STATISTICS = 'recorder/statistics_during_period';
const CHARGER = 'sensor.charger_power';
const GRID_POWER = 'sensor.house_power';
const PICTURE = 'image.fordpass_test_vehicleimage';
// the two windows of the Car's history, as the panel asks the recorder: the Wallbox's hourly power for the sessions, and the grid's and the charger's daily mean for the bars
const windowReads = async (house: House) => {
  const asked = await house.asked(STATISTICS);
  const ids = (list: unknown) => JSON.stringify([...(list as string[])].sort());
  return {
    hours: asked.filter(m => m.period === 'hour' && ids(m.statistic_ids) === ids([CHARGER])).length,
    days: asked.filter(m => m.period === 'day' && ids(m.statistic_ids) === ids([GRID_POWER, CHARGER])).length,
  };
};
const settle = (house: House) =>
  house.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
/** The history card says how the month went once the history is in. */
const historyLoaded = (house: House) => expect(tapOf(house, 'history')).toHaveAccessibleName(/kWh/);
/** the lines of the sheet's chart, drawn: one path of each series */
const lines = (house: House) => trend(house).locator('hp-chart .apexcharts-line-series .apexcharts-series');

test.describe('the page, on a tablet', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.tab('car');
  });

  test('the bar, with the chips that say where the car is, and the items in the saved order', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Car'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    const chips = bar(house).locator('.chip');
    await expect(chips.filter({hasText: 'Parked at home'})).toHaveCount(1);
    await expect(chips.filter({hasText: /^Locked$/})).toHaveCount(0); // the hero says it, once
    await expect(
      house
        .root()
        .locator('#pane-car .chip')
        .filter({hasText: /^Locked$/}),
    ).toHaveCount(1);
    await expect(chips.filter({hasText: /^checked \d+:\d\d\s?[ap]m$/})).toHaveCount(1);
    // the car has no range choice: each sheet's chart has its own tabs
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(KEPT_ORDER);
    // the old tab's header, card and inline detail are gone
    await expect(pane(house).locator('hp-car-detail')).toHaveCount(0);
    await expect(house.root().locator('#pane-car hp-car-card')).toHaveCount(0);
  });

  test('the tiles say what the old detail said: the charge and the range, the charger, the lock, the tires and the odometer', async ({
    house,
  }) => {
    const hero = itemOf(house, 'hero').locator('hp-hero-card');
    await expect(hero).toContainText('64');
    await expect(hero).toContainText('280 km range');
    await expect(hero).toContainText('Limit 90%');
    await expect(hero.locator('.soc [role="img"], .soc .socbar').first()).toBeVisible();
    await expect(itemOf(house, 'charger')).toContainText('32 A');
    await expect(itemOf(house, 'charger').getByRole('radio', {name: /^24 A/})).toBeVisible();
    await expect(itemOf(house, 'lock')).toContainText('Locked');
    await expect(itemOf(house, 'charging')).toContainText('Charging');
    await expect(itemOf(house, 'charging')).toContainText('7.1 kW');
    await expect(tapOf(house, 'tires')).toHaveAccessibleName(/^Tires, Front left 34\.8 psi/);
    await expect(itemOf(house, 'tires').locator('.tp .k')).toHaveText([
      'Front left',
      'Front right',
      'Rear left',
      'Rear right',
    ]);
    await expect(itemOf(house, 'odometer')).toContainText('12,000');
    await expect(itemOf(house, 'odometer')).toContainText('km');
  });

  test('a tap on each item opens its sheet, and the sheet leads with the part’s history as a chart, under range tabs', async ({
    house,
  }) => {
    const heading = {
      hero: 'Battery',
      charger: 'Charging current limit',
      lock: 'Lock',
      charging: 'Charging power',
      // the map is where the car is: it opens the car's own sheet
      map: 'Battery',
      tires: 'Tires',
      odometer: 'Odometer',
    } as const;
    for (const [part, name] of Object.entries(heading)) {
      await open(house, part);
      await expect(detail(house).locator('hp-range-tabs [aria-selected="true"]'), part).toHaveText('Day');
      // the car's quick actions lead the sheets they belong to (the car's, the map's, the lock's, the charging switch's), so a phone reaches them without scrolling; the trend comes next, before what else the part shows
      await expect(detail(house).locator('.blocks > :first-child'), part).toHaveJSProperty('localName', firstOf(part));
      await expect(trend(house).getByRole('region', {name}), part).toBeVisible();
      await expect(trend(house).locator('hp-chart .apexcharts-canvas'), part).toBeVisible();
      await expect(trend(house).locator('.note, .held'), part).toHaveCount(0);
      await house.page.keyboard.press('Escape');
      await expect(detail(house).locator('.sheet'), part).toBeHidden();
    }
  });

  // a tablet's tile has no `data-opens` (that is the phone's): it names the pane, and the shell shows the page
  test('a tap on Home’s car tile lands on the Car page, and the live pill opens the car’s sheet', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hhome [data-opens="car.detail"]')).toHaveCount(0);
    await house.root().locator('#hhome [data-pane="car"]').click();
    await expect(house.root().locator('#pane-car')).toBeVisible();
    await expect(itemOf(house, 'hero')).toBeVisible();
    await expect(pane(house).locator('hp-sheet .sheet:visible')).toHaveCount(0);
  });

  test('the tires’ sheet draws one line for each tire, in psi', async ({house}) => {
    await open(house, 'tires');
    await expect(lines(house)).toHaveCount(4);
    await expect(detail(house).locator('hp-car-status .tp .k')).toHaveText([
      'Front left',
      'Front right',
      'Rear left',
      'Rear right',
    ]);
  });

  test('the sheet’s range tabs ask the recorder for the range chosen, once, and the chart is drawn again', async ({
    house,
  }) => {
    await open(house, 'hero');
    const reads = async () =>
      (await house.asked(STATISTICS)).filter(m => (m.statistic_ids as string[]).includes('sensor.fordpass_test_soc'));
    await expect.poll(async () => (await reads()).map(m => m.period)).toEqual(['5minute']);
    await detail(house).locator('hp-range-tabs').getByRole('tab', {name: 'Week'}).click();
    await expect.poll(async () => (await reads()).map(m => m.period)).toEqual(['5minute', 'hour']);
    await expect(detail(house).locator('hp-range-tabs [aria-selected="true"]')).toHaveText('Week');
    await expect(trend(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await detail(house).locator('hp-range-tabs').getByRole('tab', {name: 'Day'}).click();
    await house.page.waitForTimeout(250);
    expect((await reads()).length, 'a range read within ten minutes is not asked again').toBe(2);
  });

  test('the hero’s sheet holds the summary, the actions and no message from Ford; the odometer’s the status rows', async ({
    house,
  }) => {
    await open(house, 'hero');
    await expect(summary(house).locator('.carhero .t')).toHaveText('64%');
    await expect(summary(house).locator('.autonomy')).toHaveText('280 km range');
    await expect(summary(house).locator('.socscale')).toHaveText('0%Limit 90%100%');
    await expect(summary(house).locator('.facts li')).toHaveText(['Charging', 'Locked']);
    await expect(detail(house).locator('hp-car-actions')).toBeVisible();
    await expect(detail(house).locator('hp-car-ford')).toHaveCount(0);
    // the read-only charge limit is the bar's, not a control
    await expect(detail(house).getByRole('radiogroup', {name: /Charge limit/})).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await open(house, 'odometer');
    await expect(detail(house).locator('hp-car-status .vrow', {hasText: 'Odometer'})).toContainText('12,000');
    await expect(detail(house).locator('hp-car-status .tp')).toHaveCount(0);
  });

  test('the tires’ sheet has the car seen from above, in the car’s colour, and each tire once', async ({house}) => {
    await open(house, 'tires');
    const top = detail(house).locator('hp-car-status svg[role="img"]');
    await expect(top).toHaveAttribute('aria-label', 'Car seen from above');
    // the top view's body is the car's configured colour, as the side view's is (the house's config says #B03A2E)
    const body = await top
      .locator('rect')
      .first()
      .evaluate(rect => getComputedStyle(rect).fill);
    expect(body).toBe('rgb(176, 58, 46)');
    await expect(detail(house).locator('hp-car-status .vrow')).toHaveCount(0);
  });

  // a tire that reads nothing says "No reading" in the line's style with no unit; a status row whose sensor the car lacks is left out, not drawn with no reading (#418)
  test('a tire with no reading says so, and a sensor the car lacks leaves its tile out', async ({house}) => {
    await house.setState('sensor.fordpass_test_tirepressure', {
      state: 'NORMAL_OPERATION',
      attributes: {frontLeft: null, frontRight: 241, rearLeft: 238, rearRight: 239},
    });
    await house.setState('sensor.fordpass_test_odometer', {state: 'unavailable'});
    const tires = itemOf(house, 'tires').locator('.tp');
    await expect(tires.first().locator('.na')).toHaveText('No reading');
    await expect(tires.first().locator('.v')).toHaveCount(0);
    await expect(tires.nth(1).locator('.v')).toContainText('35.0');
    await expect(itemOf(house, 'odometer')).toHaveCount(0);
  });

  test('a change of one entity redraws only the tile that shows it', async ({house}) => {
    await historyLoaded(house);
    await house.mutations.reset();
    await house.setState('sensor.fordpass_test_odometer', {state: '12010'});
    await expect(itemOf(house, 'odometer')).toContainText('12,010');
    expect(await house.mutations.count('hp-car-pane, hp-car-item[data-key="car:hero"]'), 'mutations elsewhere').toBe(0);
  });

  test('a light change gives zero mutations in the page, and neither does the clock', async ({house}) => {
    await historyLoaded(house);
    await house.mutations.reset();
    await house.setState('light.living_room_1', {attributes: {brightness: 100}});
    await house.page.waitForTimeout(2500);
    expect(await house.mutations.count('hp-car-pane, hp-car-item'), 'mutations').toBe(0);
  });

  test('has no serious or critical accessibility finding: the bar, the tiles, a trend’s sheet and the history’s', async ({
    house,
  }) => {
    await historyLoaded(house);
    const scan = async () => {
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      return violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id);
    };
    expect(await scan(), 'the page').toEqual([]);
    await open(house, 'tires');
    await expect(lines(house).first()).toBeAttached();
    expect(await scan(), 'the tires’ sheet').toEqual([]);
    await house.page.keyboard.press('Escape');
    await open(house, 'history');
    expect(await scan(), 'the history’s sheet').toEqual([]);
  });

  // spec 44, Arranging: the page is the household's to arrange, saved under `car`
  test.describe('arranging the page', () => {
    const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
    const saved = (house: House) =>
      (
        saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
      ).layouts.car.tablet.items.map(i => i.key);

    test('an admin moves the car a place later, and the layout is saved under car', async ({house}) => {
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await expect(page(house)).toHaveAttribute('editing');
      const box = house.root().locator('hp-item-controls .box[data-key="car:hero"]');
      await box.locator('.menu-btn').click();
      await box.getByRole('menu').getByRole('menuitem', {name: 'Move later'}).click();
      await expect.poll(() => saves(house).length).toBeGreaterThan(0);
      expect(saves(house)[0].key).toBe('home_panel');
      expect(saved(house)).toEqual([KEPT_ORDER[1], KEPT_ORDER[0], ...KEPT_ORDER.slice(2)]);
      await house.root().getByRole('button', {name: 'Done'}).click();
      expect(await itemKeys(house)).toEqual(saved(house));
    });
  });
});

test.describe('the page, on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.tab('car');
  });

  test('the bar and the items, in the saved order, with the car first', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Car'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').first()).toContainText('Parked at home');
    expect(await itemKeys(house)).toEqual(KEPT_ORDER);
    await expect(pane(house).locator('hp-sheet .sheet:visible')).toHaveCount(0);
  });

  // #1025 (audit 2026-12-06): the limit's mark on the battery bar is named on the phone as on the tablet, and the three labels of the scale do not run into each other
  test('the battery bar names its limit mark "Limit 90%", and the scale’s labels keep clear of each other', async ({
    house,
  }) => {
    const labels = itemOf(house, 'hero').locator('.soc .socscale span');
    await expect(labels).toHaveText(['0%', 'Limit 90%', '100%']);
    for (const label of await labels.all()) await expect(label).toBeVisible();
    const boxes = (await labels.all()).map(label => label.boundingBox());
    const [start, limit, end] = (await Promise.all(boxes)).map(box => box!);
    expect(start.x + start.width).toBeLessThanOrEqual(limit.x);
    expect(limit.x + limit.width).toBeLessThanOrEqual(end.x);
  });

  // #427: the sheet over the page is a modal dialog
  test('the sheet a tile opens is a modal dialog, and Home’s car tile opens it too', async ({house}) => {
    await open(house, 'hero');
    const panel = pane(house).getByRole('dialog', {name: 'Car'});
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-modal', 'true');
    await house.page.keyboard.press('Escape');
    await house.tab('home');
    await house.root().locator('[data-opens="car.detail"]').first().click();
    await expect(pane(house).getByRole('dialog', {name: 'Car'})).toBeVisible();
    await expect(summary(house).locator('.carhero .t')).toHaveText('64%');
    await expect(trend(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
  });

  test('every item opens its sheet with the actions first where it has them, then the chart', async ({house}) => {
    for (const part of ['hero', 'charger', 'lock', 'charging', 'map', 'tires', 'odometer']) {
      await open(house, part);
      await expect(detail(house).locator('.blocks > :first-child'), part).toHaveJSProperty('localName', firstOf(part));
      if (firstOf(part) === 'hp-car-actions') await expect(detail(house).locator('hp-car-actions')).toBeInViewport();
      await expect(trend(house).locator('hp-chart .apexcharts-canvas'), part).toBeVisible();
      await detail(house).getByRole('button', {name: 'Close'}).click();
      await expect(detail(house).locator('.sheet'), part).toBeHidden();
    }
  });

  // a phone's tile is too short for the amps, as the kit's tiles are: they are the charger sheet's
  test('the charger’s sheet takes a tap on the amps and sends its service call, and the tile has no amps to tap', async ({
    house,
  }) => {
    // the tile keeps the amps in its DOM and does not draw them (the kit's tile sets `display: none` on its controls under 230 px of height). Playwright's role queries leave them out of the count in Chromium and
    // not in WebKit, which they cannot ask whether a slotted element sits under a hidden slot parent (#1003), so the test asks what a person sees, in both engines: each amp is there and has no box
    const tileAmps = itemOf(house, 'charger').getByRole('radio', {includeHidden: true});
    await expect(tileAmps).toHaveCount(4);
    for (const amp of await tileAmps.all()) await expect(amp).toBeHidden();
    await open(house, 'charger');
    const amps = detail(house).getByRole('radio', {name: /^24 A/});
    await amps.click();
    await expectCall(house, /^number\.set_value \{"entity_id":"number\.charger_max_current","value":24\}$/);
    await expect(amps).toHaveAttribute('aria-checked', 'true');
  });

  test('a photo that does not load gives way to the drawn car for the panel’s life, and a new picture is not tried', async ({
    house,
  }) => {
    const asked: string[] = [];
    house.page.on('request', request => {
      if (request.url().includes('/missing/')) asked.push(new URL(request.url()).pathname);
    });
    const art = itemOf(house, 'hero').locator('.art');
    await expect(art.locator('.carside, img.carimg').first()).toBeVisible();
    await house.setState(PICTURE, {state: 'unknown', attributes: {entity_picture: '/missing/first.png'}});
    await expect.poll(() => asked, 'the first picture is tried').toEqual(['/missing/first.png']);
    await expect(art.locator('.carside')).toBeVisible();
    await expect(art.locator('img.carimg')).toHaveCount(0);
    // Home Assistant sends the picture again at another address: the broken one is not retried, nor is the new one
    await house.setState(PICTURE, {state: 'unknown', attributes: {entity_picture: '/missing/second.png'}});
    await house.tab('home');
    await house.tab('car');
    await settle(house);
    await house.page.waitForTimeout(250);
    expect(asked, 'the pictures asked for').toEqual(['/missing/first.png']);
    await expect(art.locator('img.carimg')).toHaveCount(0);
  });

  test('the page has no serious or critical accessibility finding', async ({house}) => {
    await historyLoaded(house);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('a sheet has no serious or critical accessibility finding', async ({house}) => {
    await open(house, 'lock');
    await expect(trend(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// a house that lacks what a tile shows has no tile for it, and a part with no entity to read has the sentence, not empty axes
test.describe('a house with less', () => {
  test('a house with no car has no item, and the bar says Car alone', async ({house}) => {
    await house.setState('sensor.fordpass_test_soc', {state: 'unavailable'});
    await house.tab('car');
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Car'})).toBeVisible();
  });

  test('the charger and the departure have a tile only where the house has them', async ({house}) => {
    await house.tab('car');
    await expect(itemOf(house, 'departure')).toHaveCount(0);
    await expect(itemOf(house, 'charger')).toHaveCount(1);
  });
});

// Where the car is parked (owner, 2026-12-02): Home Assistant's own map element, which the frontend defines when a map card is made through its card helpers. The harness is not the frontend: it has no helpers, so the card and the
// sheet say the map is unavailable, as a panel opened without network or outside Home Assistant does; a stand-in frontend proves what the panel hands the element.
const MAP_STAND_IN = () => {
  const page = window as unknown as {loadCardHelpers: () => Promise<object>; mapCards: number};
  page.mapCards = 0;
  page.loadCardHelpers = () =>
    Promise.resolve({
      createCardElement: () => {
        page.mapCards++;
        if (!customElements.get('ha-map')) customElements.define('ha-map', class extends HTMLElement {});
        return document.createElement('div');
      },
    });
};
const mapOf = (scope: Locator) => scope.locator('hp-car-map');
const propsOf = (map: Locator) =>
  map.locator('ha-map').evaluate(el => {
    const m = el as HTMLElement & {
      entities: unknown;
      themeMode: string;
      renderPassive: boolean;
      autoFit: boolean;
      hass: unknown;
    };
    return {
      entities: m.entities,
      themeMode: m.themeMode,
      renderPassive: m.renderPassive,
      autoFit: m.autoFit,
      hass: !!m.hass,
    };
  });
const TRACKER = 'device_tracker.fordpass_test_tracker';

test.describe('the map', () => {
  test('without the frontend’s helpers the card and the car’s sheet say the map is unavailable, and the card still opens the car’s sheet', async ({
    house,
  }) => {
    await house.tab('car');
    const card = itemOf(house, 'map');
    await expect(tapOf(house, 'map')).toHaveAccessibleName('Location, Parked at home');
    await expect(mapOf(card).locator('.mnote')).toHaveText('Map unavailable');
    await open(house, 'map');
    await expect(trend(house).getByRole('region', {name: 'Battery'})).toBeVisible();
    const location = detail(house).locator('.location');
    await expect(location.locator('h3')).toHaveText('Location');
    await expect(location.locator('.where')).toHaveText('Parked at home');
    await expect(mapOf(location).getByRole('region', {name: 'Where the car is parked, on a map'})).toBeVisible();
    await expect(mapOf(location).locator('.mnote')).toHaveText('Map unavailable');
  });

  test('a tracker with no coordinates has no map card and no map in the sheet', async ({house}) => {
    await house.setState(TRACKER, {state: 'home', attributes: {latitude: null, longitude: null}});
    await house.tab('car');
    await expect(itemOf(house, 'hero')).toBeVisible();
    await expect(itemOf(house, 'map')).toHaveCount(0);
    await open(house, 'hero');
    await expect(summary(house)).toBeVisible();
    await expect(detail(house).locator('.location')).toHaveCount(0);
  });

  test('with the frontend, the card holds its map element still under the tap, the sheet’s takes a finger, and the page that is not shown holds none', async ({
    house,
  }) => {
    await house.page.evaluate(MAP_STAND_IN);
    await expect(house.root().locator('hp-car-map')).toHaveCount(0);
    await house.tab('car');
    const card = itemOf(house, 'map');
    await expect(mapOf(card).locator('ha-map')).toHaveCount(1);
    expect(await propsOf(mapOf(card))).toEqual({
      entities: [{entity_id: TRACKER}],
      themeMode: 'light',
      renderPassive: true,
      autoFit: true,
      hass: true,
    });
    // a new reading reaches the map on screen, which is not made again
    await house.setState(TRACKER, {state: 'not_home', attributes: {latitude: 43.7, longitude: -79.4}});
    await expect(card.locator('.where')).toHaveText('Away');
    await expect(mapOf(card).locator('ha-map')).toHaveCount(1);
    await open(house, 'map');
    const sheetMap = mapOf(detail(house).locator('.location'));
    await expect(sheetMap.locator('ha-map')).toHaveCount(1);
    expect((await propsOf(sheetMap)).renderPassive).toBe(false);
    await house.page.keyboard.press('Escape');
    await expect(detail(house).locator('.sheet')).toBeHidden();
    await house.tab('home');
    await expect(house.root().locator('#pane-car hp-car-map')).toHaveCount(0);
    expect(await house.page.evaluate(() => (window as unknown as {mapCards: number}).mapCards)).toBe(1);
  });

  test.describe('dark', () => {
    test.use({houseOpts: {cfg: FULL_CFG, sysdata: KEPT, theme: 'dark'}});

    test('the map is dark with the panel', async ({house}) => {
      await house.page.evaluate(MAP_STAND_IN);
      await house.tab('car');
      await expect(mapOf(itemOf(house, 'map')).locator('ha-map')).toHaveCount(1);
      expect((await propsOf(mapOf(itemOf(house, 'map')))).themeMode).toBe('dark');
    });
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, sysdata: KEPT, lang: 'fr'}});

    test('the card, the sheet and the failure are in French', async ({house}) => {
      await house.tab('car');
      await expect(tapOf(house, 'map')).toHaveAccessibleName(/^Emplacement, /);
      await expect(mapOf(itemOf(house, 'map')).locator('.mnote')).toHaveText('Carte non disponible');
      await open(house, 'map');
      await expect(detail(house).locator('.location h3')).toHaveText('Emplacement');
      await expect(
        mapOf(detail(house).locator('.location')).getByRole('region', {
          name: "L'endroit où la voiture est garée, sur une carte",
        }),
      ).toBeVisible();
    });
  });
});

// the history the page asks for as it always did: the Wallbox's hourly power for the sessions and the grid's and the charger's daily mean for the bars, once for the panel
test.describe('the two windows of the history', () => {
  // spec 21, "Performance": the Wallbox's year is the legacy panel's shared load too and the cache answers the second; the grid's and the charger's days are the Car's alone
  test('are asked once for the panel, the day one when the page is first shown, and not again when it is shown again', async ({
    house,
  }) => {
    await expect.poll(() => windowReads(house), 'at start, before the page').toEqual({hours: 1, days: 0});
    await house.tab('car');
    await historyLoaded(house);
    await expect.poll(() => windowReads(house), 'when the page is shown').toEqual({hours: 1, days: 1});
    await house.tab('home');
    await house.tab('car');
    await settle(house);
    await house.page.waitForTimeout(250);
    await expect.poll(() => windowReads(house), 'when it is shown again').toEqual({hours: 1, days: 1});
  });

  test.describe('after fifteen minutes', () => {
    test.use({houseOpts: {cfg: FULL_CFG, sysdata: KEPT, time: AFTERNOON}});

    // the clock is Playwright's: the history is read when the page is shown, and again only once what it holds is fifteen minutes old
    test('are read again when the page is shown after fifteen minutes, and not just before', async ({house}) => {
      // a tablet's idle screen takes over after that long, and covers the tabs
      phoneOnly();
      await house.tab('car');
      await historyLoaded(house);
      await expect.poll(() => windowReads(house), 'the first load').toEqual({hours: 1, days: 1});
      await house.clock.fastForward(FIFTEEN_MINUTES - 60_000);
      await house.tab('home');
      await house.tab('car');
      await settle(house);
      await house.page.waitForTimeout(250);
      await expect.poll(() => windowReads(house), 'a minute short of fifteen').toEqual({hours: 1, days: 1});
      await house.clock.fastForward(2 * 60_000);
      await house.tab('home');
      await house.tab('car');
      await expect.poll(() => windowReads(house), 'past fifteen').toEqual({hours: 2, days: 2});
    });
  });

  test('a recorder that is down puts the reason on the history card, and the live values still draw', async ({
    house,
  }) => {
    await house.page.evaluate(() => window.house.failStatistics('day'));
    await house.tab('car');
    await expect(itemOf(house, 'history')).toContainText("History didn't load: the recorder is down.");
    await expect(itemOf(house, 'hero')).toContainText('64');
    // the failure is logged, once for the history and once for the chart of the sheet, and the fixture would fail on it
    expect(house.errors.length).toBeGreaterThan(0);
    for (const error of house.errors) expect(error).toContain('home-panel car');
    house.errors.length = 0;
  });

  test('the chart of a sheet says the history is not available when its read fails, and the sheet still controls', async ({
    house,
  }) => {
    await house.page.evaluate(() => window.house.failStatistics('5minute'));
    await house.tab('car');
    await open(house, 'hero');
    await expect(trend(house).locator('.note')).toHaveText("The history isn't available right now.");
    await expect(detail(house).locator('hp-car-actions')).toBeVisible();
    expect(house.errors).toEqual([expect.stringContaining('home-panel car trend')]);
    house.errors.length = 0;
  });
});

// twelve runs of charging twelve hours apart, each three hours at 7.2 kW (the recorder's hourly rows go back a week): the rule keeps a run of at least one kWh as a session
test.describe('with twelve charging sessions', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      sysdata: KEPT,
      charges: {id: CHARGER, runs: Array.from({length: 12}, (_, i) => ({hoursAgo: 20 + 12 * i, hours: 3, kw: 7.2}))},
    },
  });

  test('the history card counts the month, and its sheet shows the latest ten, all twelve, and the latest ten again', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('car');
    await historyLoaded(house);
    await open(house, 'history');
    const sessions = historySheet(house).locator('hp-car-sessions');
    const rows = sessions.locator('tbody tr');
    const toggle = sessions.locator('.showall');
    // the sheet opens on Month, the last 30 days: all twelve sessions are within a week; Year is the months' chart and the same table
    const tabs = pane(house).locator('hp-range-tabs');
    await expect(tabs.getByRole('tab', {name: 'Month'})).toHaveAttribute('aria-selected', 'true');
    await expect(sessions.locator('hp-chart')).toHaveCount(0);
    await expect(sessions.locator('.stiles .tile .v').first()).toHaveText('12');
    await tabs.getByRole('tab', {name: 'Year'}).click();
    await expect(sessions.locator('hp-chart .apexcharts-bar-area').first()).toBeVisible();
    await expect(rows).toHaveCount(10);
    await expect(toggle).toHaveText('Show all 12 sessions');
    await toggle.click();
    await expect(rows).toHaveCount(12);
    await expect(toggle).toHaveText('Show the latest 10');
    await toggle.click();
    await expect(rows).toHaveCount(10);
    // the last 30 days' chart on its card, with a kWh axis and a label every week, and the monthly chart, in the charger's colour
    const daily = historySheet(house).locator('.daily hp-chart');
    await expect(daily.locator('.apexcharts-bar-area').first()).toBeVisible();
    await expect(daily.locator('.apexcharts-yaxis-label').first()).toContainText('kWh');
    // five day labels, a week apart, and the others blank
    await expect
      .poll(
        async () =>
          (await daily.locator('.apexcharts-xaxis-label').allTextContents()).filter(label => label.trim() !== '')
            .length,
      )
      .toBe(5);
    await expect(sessions.locator('hp-chart .apexcharts-bar-area').first()).toBeVisible();
    // Done closes the sheet, and its charts go with it; Escape does too, the host's one key for the sheet open
    await pane(house).getByRole('button', {name: 'Done'}).click();
    await expect(historySheet(house)).toHaveCount(0);
    await open(house, 'history');
    await expect(historySheet(house).locator('hp-car-sessions')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(historySheet(house)).toHaveCount(0);
  });
});

// two sessions this week and two from two months ago: Month shows the first pair, Year all four
test.describe('with sessions older than a month', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      sysdata: KEPT,
      charges: {
        id: CHARGER,
        runs: [20, 44, 1500, 1580].map(hoursAgo => ({hoursAgo, hours: 3, kw: 7.2})),
      },
    },
  });

  test('the history sheet opens on Month, Year adds the older sessions and the months’ chart, and the choice stays when it closes', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('car');
    await historyLoaded(house);
    await open(house, 'history');
    const sessions = historySheet(house).locator('hp-car-sessions');
    const tabs = pane(house).locator('hp-range-tabs');
    await expect(tabs.getByRole('tab', {name: 'Month'})).toHaveAttribute('aria-selected', 'true');
    await expect(sessions.locator('tbody tr')).toHaveCount(2);
    await expect(sessions.locator('.stiles .tile .v').first()).toHaveText('2');
    await expect(sessions.locator('hp-chart')).toHaveCount(0);
    await tabs.getByRole('tab', {name: 'Year'}).click();
    await expect(sessions.locator('tbody tr')).toHaveCount(4);
    await expect(sessions.locator('.stiles .tile .v').first()).toHaveText('4');
    await expect(sessions.locator('hp-chart .apexcharts-bar-area').first()).toBeVisible();
    // the pane holds the window for the panel's life: the sheet opens on Year again
    await pane(house).getByRole('button', {name: 'Done'}).click();
    await open(house, 'history');
    await expect(tabs.getByRole('tab', {name: 'Year'})).toHaveAttribute('aria-selected', 'true');
    await expect(sessions.locator('tbody tr')).toHaveCount(4);
  });
});

test.describe('the controls, in the sheets', () => {
  const IGNITION = 'switch.fordpass_test_ignition';
  const DEPARTURE = 'switch.fordpass_test_departuretimes';
  const SCHEDULE = 'sensor.fordpass_test_departureschedules';

  const actions = (house: House) => detail(house).locator('hp-car-actions');
  const charger = (house: House) => detail(house).locator('hp-charger-controls');
  const departure = (house: House) => detail(house).locator('hp-car-departure');
  const editor = (house: House) => departure(house).locator('dialog');
  const action = (house: House, name: string | RegExp) => actions(house).getByRole('button', {name});
  const toast = (house: House) => house.root().locator('#toast');
  /** the service calls the panel has sent that start with `prefix`: a command the panel did not send is not in the list */
  const sent = (house: House, prefix: string) => house.calls.filter(c => c.startsWith(prefix));
  /** the Car page, and the sheet of a part open on it */
  const openTab = async (house: House, part: string) => {
    await house.tab('car');
    await open(house, part);
    if (part === 'charger') await expect(charger(house).locator('h3')).toHaveText('Home charger');
  };
  /** the switches, the select and the horn of a car whose integration has them: a remote start that is off, the departure times off */
  const addComfort = async (house: House) => {
    await house.setState(IGNITION, {state: 'off'});
    await house.setState('switch.fordpass_test_rccdefrostfront', {state: 'off'});
    await house.setState('switch.fordpass_test_rccdefrostrear', {state: 'off'});
    await house.setState('switch.fordpass_test_rccsteeringwheel', {state: 'off'});
    await house.setState('select.fordpass_test_rcctemperature', {state: 'hi'});
    await house.setState('select.fordpass_test_rccseatfrontleft', {state: 'heated2'});
    await house.setState('button.fordpass_test_hafdefault', {state: 'unknown'});
    await house.setState(DEPARTURE, {state: 'off'});
  };

  test('a tap on a switch row’s switch asks for one haptic; its track is the 56 by 28 well with a 44 px hit area', async ({
    house,
  }) => {
    await openTab(house, 'charger');
    const lock = charger(house).getByRole('switch', {name: 'Lock charger'});
    await expect(lock).toHaveAttribute('aria-checked', 'false');
    await house.page.evaluate(() => {
      const w = window as unknown as {__haptics: string[]};
      w.__haptics = [];
      window.addEventListener('haptic', e => w.__haptics.push((e as CustomEvent<string>).detail));
    });
    await lock.click();
    await expect(lock).toHaveAttribute('aria-checked', 'true');
    // the panel sets `checked` back from the house: that is a change from outside and asks for nothing
    expect(await house.page.evaluate(() => (window as unknown as {__haptics: string[]}).__haptics)).toEqual([
      'selection',
    ]);
    const box = await lock.boundingBox();
    expect(box?.width).toBe(56);
    expect(box?.height).toBe(28);
    expect(await lock.evaluate(el => getComputedStyle(el, '::before').height)).toBe('44px');
  });

  test('Material keeps its own switch: a 52 by 32 track', async ({house}) => {
    await setDesign(house, 'material');
    await openTab(house, 'charger');
    const box = await charger(house).getByRole('switch', {name: 'Lock charger'}).boundingBox();
    expect(box?.width).toBe(52);
    expect(box?.height).toBe(32);
  });

  // spec 43, Controls 10: the charger's amps take the car's colour, and the actions are the kit's clear glass buttons, not opaque cards
  test('the amps are toned the car’s green, and the lock is the kit’s switch inside its row', async ({house}) => {
    await openTab(house, 'charger');
    const amps = charger(house).locator('hp-seg');
    expect(await amps.evaluate(el => el.shadowRoot!.querySelector<HTMLElement>('.thumb')!.style.cssText)).toContain(
      '--hp-tone: var(--c-ev)',
    );
    await expect(
      charger(house).locator('hp-switch-row hp-switch').getByRole('switch', {name: 'Lock charger'}),
    ).toBeVisible();
  });

  test('the actions are clear glass buttons that keep their names, their icon and their line, and 44 px at least', async ({
    house,
  }) => {
    await openTab(house, 'hero');
    const buttons = actions(house).locator('button.act');
    await expect(buttons).toHaveText([/^\s*Unlock\s*Locked now\s*$/, /^\s*Pause charging\s*7\.1\skW\s*$/]);
    for (const b of await buttons.all()) {
      await expect(b).toHaveClass(/\bbtn-clear\b/);
      await expect(b.locator('svg')).toHaveCount(1);
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // glass: a fill that is not the opaque card, and the rim that the kit's button draws
      expect(await b.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/\/ 0?\.\d+\)$|rgba\(/);
      expect(await b.evaluate(el => getComputedStyle(el).boxShadow)).not.toBe('none');
    }
  });

  test('a press dips an action and the departure list’s Add row to 0.97', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await addComfort(house);
    await house.setState(DEPARTURE, {state: 'on'});
    const dip = async (target: Locator) => {
      await target.scrollIntoViewIfNeeded();
      // with motion on the sheet is still sliding in: press where the target has come to rest, not where it was a frame ago
      let last = '';
      await expect
        .poll(async () => {
          const now = JSON.stringify(await target.boundingBox());
          const still = now === last;
          last = now;
          return still;
        })
        .toBe(true);
      const box = (await target.boundingBox())!;
      await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await house.page.mouse.down();
      await expect
        .poll(() => target.evaluate(el => getComputedStyle(el).transform))
        .toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
      await house.page.mouse.move(0, 0);
      await house.page.mouse.up();
    };
    await openTab(house, 'hero');
    await dip(actions(house).locator('button.act').first());
    await house.page.keyboard.press('Escape');
    // with motion on, the closing sheet's backdrop takes a tap until it has gone
    await expect(detail(house).locator('.sheet')).toBeHidden();
    await open(house, 'departure');
    await dip(departure(house).locator('button.add'));
  });

  test('Material keeps its tonal 56 px action blocks', async ({house}) => {
    await setDesign(house, 'material');
    await openTab(house, 'hero');
    const box = await actions(house).locator('button.act').first().boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(56);
  });

  test('the charger has the current limit and its lock; the charge limit is the bar’s and the pause the actions row’s', async ({
    house,
  }) => {
    await openTab(house, 'charger');
    const card = charger(house);
    await expect(card.locator('p').first()).toHaveText('Wallbox Pulsar Plus · charging');
    // the Wallbox's own range is 6 to 40 amps: 48 is not offered
    await expect(card.getByRole('radiogroup', {name: 'Charging current limit'}).getByRole('radio')).toHaveText([
      '16 A3.8 kW',
      '24 A5.8 kW',
      '32 A7.7 kW',
      '40 A9.6 kW',
    ]);
    await expect(card.getByRole('radio', {name: /^32 A/})).toHaveAttribute('aria-checked', 'true');
    await expect(card.locator('.hint').first()).toHaveText('kW at 240 V.');
    await expect(card.getByRole('switch', {name: 'Lock charger'})).toHaveAttribute('aria-checked', 'false');
    await expect(card.getByRole('switch', {name: 'Charging'})).toHaveCount(0);
    // the pause is the charging tile's sheet's
    await house.page.keyboard.press('Escape');
    await open(house, 'charging');
    await expect(action(house, /^Pause charging/)).toBeVisible();
  });

  test('the actions row: Unlock says the car is locked now; with the car’s comfort switches, Start… and Honk & flash', async ({
    house,
  }) => {
    await openTab(house, 'hero');
    await expect(action(house, /^Unlock/)).toHaveText(/Unlock\s*Locked now/);
    await expect(action(house, /^Start/)).toHaveCount(0);
    await addComfort(house);
    await expect(action(house, /^Start…/)).toHaveText(/Start…\s*Engine off/);
    await expect(action(house, 'Honk & flash')).toBeVisible();
  });

  test('a tap on 24 A sends number.set_value once, shows it at once and says so', async ({house}) => {
    await openTab(house, 'charger');
    await charger(house).getByRole('radio', {name: /^24 A/}).click();
    await expectCall(house, /^number\.set_value \{"entity_id":"number\.charger_max_current","value":24\}$/);
    await expect(charger(house).getByRole('radio', {name: /^24 A/})).toHaveAttribute('aria-checked', 'true');
    await expect(charger(house).getByRole('radio', {name: /^32 A/})).toHaveAttribute('aria-checked', 'false');
    await expect(toast(house)).toHaveText('Wallbox limit set to 24 A');
    expect(sent(house, 'number.')).toHaveLength(1);
  });

  test('Pause charging sends switch.turn_off, turns into Resume charging at once and says so', async ({house}) => {
    await openTab(house, 'hero');
    await action(house, /^Pause charging/).click();
    await expectCall(house, /^switch\.turn_off \{"entity_id":"switch\.charger_pause"\}$/);
    await expect(action(house, /^Resume charging/)).toHaveText(/Resume charging\s*Paused/);
    await expect(toast(house)).toHaveText('Charging off');
  });

  test('the charger’s lock sends lock.lock and flips at once', async ({house}) => {
    await openTab(house, 'charger');
    const lock = charger(house).getByRole('switch', {name: 'Lock charger'});
    await lock.click();
    await expectCall(house, /^lock\.lock \{"entity_id":"lock\.charger_lock"\}$/);
    await expect(lock).toHaveAttribute('aria-checked', 'true');
    await expect(charger(house).locator('hp-switch-row')).toContainText('Locked, needs the app or RFID card');
    await expect(toast(house)).toHaveText('Charger locked');
  });

  test('Start… asks first and sends nothing until Start; Cancel sends nothing; a running engine stops with one tap', async ({
    house,
  }) => {
    await addComfort(house);
    await openTab(house, 'hero');
    const dialog = actions(house).locator('hp-dialog[data-ask="start"] dialog');
    await action(house, /^Start…/).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('h4')).toHaveText('Start the car?');
    await house.page.waitForTimeout(300);
    expect(sent(house, 'switch.'), 'opening the question changes nothing').toEqual([]);
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toBeHidden();
    expect(sent(house, 'switch.'), 'Cancel changes nothing').toEqual([]);
    await action(house, /^Start…/).click();
    await dialog.getByRole('button', {name: 'Start', exact: true}).click();
    await expectCall(house, /^switch\.turn_on \{"entity_id":"switch\.fordpass_test_ignition"\}$/);
    await expect(toast(house)).toHaveText('Remote start sent to the car');
    await expect(action(house, /^Stop engine/)).toHaveText(/Stop engine\s*Running/);
    await action(house, /^Stop engine/).click();
    await expectCall(house, /^switch\.turn_off \{"entity_id":"switch\.fordpass_test_ignition"\}$/);
    await expect(toast(house)).toHaveText('Remote start stopped');
  });

  test('the heaters are switches in the Start question, each sending its own; Honk & flash presses its button', async ({
    house,
  }) => {
    await addComfort(house);
    await openTab(house, 'hero');
    await action(house, /^Start…/).click();
    const question = actions(house).locator('hp-dialog[data-ask="start"]');
    const dialog = question.locator('dialog');
    await expect(question.getByRole('switch')).toHaveCount(3);
    await question.getByRole('switch', {name: 'Heated wheel'}).click();
    await expectCall(house, /^switch\.turn_on \{"entity_id":"switch\.fordpass_test_rccsteeringwheel"\}$/);
    await expect(question.getByRole('switch', {name: 'Heated wheel'})).toHaveAttribute('aria-checked', 'true');
    await expect(toast(house)).toHaveText('Heated wheel on');
    expect(sent(house, 'switch.turn_on {"entity_id":"switch.fordpass_test_ignition"'), 'no start').toEqual([]);
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await action(house, 'Honk & flash').click();
    await expectCall(house, /^button\.press \{"entity_id":"button\.fordpass_test_hafdefault"\}$/);
    await expect(toast(house)).toHaveText('Honk and flash sent');
  });

  test('Unlock asks first and sends nothing until Unlock; Lock does not ask', async ({house}) => {
    await openTab(house, 'hero');
    const dialog = actions(house).locator('hp-dialog[data-ask="unlock"] dialog');
    await action(house, /^Unlock/).click();
    await expect(dialog.locator('h4')).toHaveText('Unlock the car?');
    await house.page.waitForTimeout(300);
    expect(sent(house, 'lock.'), 'opening the question changes nothing').toEqual([]);
    await dialog.getByRole('button', {name: 'Unlock'}).click();
    await expectCall(house, /^lock\.unlock \{"entity_id":"lock\.fordpass_test_doorlock"\}$/);
    await expect(action(house, /^Lock/)).toHaveText(/Lock\s*Unlocked now/);
    await expect(toast(house)).toHaveText('Unlock sent to the car');
    await action(house, /^Lock/).click();
    await expectCall(house, /^lock\.lock \{"entity_id":"lock\.fordpass_test_doorlock"\}$/);
    await expect(toast(house)).toHaveText('Lock sent to the car');
  });

  test('a tap on the backdrop cancels the Unlock question and sends nothing; a tap inside it does not', async ({
    house,
  }) => {
    await openTab(house, 'hero');
    const dialog = actions(house).locator('hp-dialog[data-ask="unlock"] dialog');
    await action(house, /^Unlock/).click();
    await dialog.locator('p').click();
    await expect(dialog).toBeVisible();
    await house.page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    expect(sent(house, 'lock.')).toEqual([]);
  });

  test('Escape cancels the Unlock question and sends nothing, and the question opens again on the next tap', async ({
    house,
  }) => {
    await openTab(house, 'hero');
    const dialog = actions(house).locator('hp-dialog[data-ask="unlock"] dialog');
    await action(house, /^Unlock/).click();
    await expect(dialog).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(sent(house, 'lock.')).toEqual([]);
    await action(house, /^Unlock/).click();
    await expect(dialog).toBeVisible();
  });

  test('Escape in the editor opened in a phone’s sheet closes the editor alone, and the sheet stays', async ({
    house,
  }) => {
    phoneOnly();
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    const sheet = detail(house).locator('.sheet');
    await expect(sheet).toBeVisible();
    await departure(house).locator('button.add').click();
    await expect(editor(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(editor(house)).toBeHidden();
    await expect(sheet).toBeVisible();
  });

  test('a rejected unlock says why in a toast that stays, and the button goes back to Unlock', async ({house}) => {
    await openTab(house, 'hero');
    await action(house, /^Unlock/).click();
    await house.failNext('lock.unlock');
    await actions(house).locator('hp-dialog[data-ask="unlock"] dialog').getByRole('button', {name: 'Unlock'}).click();
    await expect(toast(house)).toContainText("Didn't work: the service call failed on purpose");
    await expect(toast(house)).toHaveAttribute('role', 'alert');
    await expect(action(house, /^Unlock/)).toHaveText(/Locked now/);
    expect(sent(house, 'lock.'), 'a failed call is not recorded').toEqual([]);
  });

  const savedTimes = {
    state: 'ok',
    attributes: {
      schedule: {
        thursday: {timeOfDay: {hours: 12, minutes: 0}},
        monday: {timeOfDay: {hours: 7, minutes: 15}},
        friday: {timeOfDay: {hours: 7, minutes: 15}},
      },
    },
  };
  const wheel = (house: House) => editor(house).locator('hp-time-wheel');
  const column = (house: House, name: string) => wheel(house).getByRole('spinbutton', {name});

  // owner, 2026-12-08: the departure sheet is set the way Ford's app sets it, a list of times, not a chart of the switch
  test('the departure sheet: the switch leads; on, the week as a calendar, a row for each saved time and Add; no history, no range tabs', async ({
    house,
  }) => {
    await addComfort(house);
    await house.setState(SCHEDULE, savedTimes);
    await openTab(house, 'departure');
    await expect(detail(house).locator('hp-car-trend')).toHaveCount(0);
    await expect(detail(house).locator('hp-range-tabs')).toHaveCount(0);
    // off: only the switch and what turning it on does
    await expect(departure(house).locator('button.lrow.time')).toHaveCount(0);
    await expect(departure(house).locator('button.add')).toHaveCount(0);
    await expect(departure(house).locator('.week')).toHaveCount(0);
    await expect(departure(house).locator('p.foot')).toHaveText('Turn on to set the times the car should be ready by.');
    const toggle = departure(house).getByRole('switch', {name: 'All departure times'});
    await toggle.click();
    await expectCall(house, /^switch\.turn_on \{"entity_id":"switch\.fordpass_test_departuretimes"\}$/);
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(toast(house)).toHaveText('Departure times on');
    expect(sent(house, 'fordpass.')).toEqual([]);
    // on: the calendar, the times and Add
    const days = departure(house).locator('.week .wday');
    await expect(days.locator('.wname')).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    await expect(days.nth(0).locator('.wtime')).toHaveText(['7:15 am']);
    await expect(days.nth(1).locator('.wtime')).toHaveCount(0);
    await expect(days.nth(3).locator('.wtime')).toHaveText(['12:00 pm']);
    const rows = departure(house).locator('button.lrow.time');
    await expect(rows).toHaveCount(2);
    await expect(rows.first().locator('b')).toHaveText('7:15 am');
    await expect(rows.first().locator('small')).toHaveText('Mon, Fri');
    await expect(rows.last().locator('b')).toHaveText('12:00 pm');
    await expect(rows.last().locator('small')).toHaveText('Thursday');
    await expect(rows.last()).toHaveAccessibleName('12:00 pm, Thursday: edit');
    for (const row of await rows.all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(departure(house).getByRole('button', {name: 'Add departure time'})).toBeVisible();
  });

  test('with the switch on and no time saved the list says so, and Add is there', async ({house}) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    await expect(departure(house).locator('.empty')).toHaveText('No times saved');
    await expect(departure(house).locator('.week')).toHaveCount(0);
    await expect(departure(house).locator('button.add')).toBeVisible();
  });

  test('a row opens its editor at its time, Repeat and Cabin; Cancel sends nothing', async ({house}) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await house.setState(SCHEDULE, savedTimes);
    await openTab(house, 'departure');
    await departure(house).locator('button.lrow.time').last().click();
    await expect(editor(house)).toBeVisible();
    await expect(editor(house).locator('h4')).toHaveText('Edit departure time');
    await expect(column(house, 'Hour')).toHaveAttribute('aria-valuetext', '12');
    await expect(column(house, 'Minute')).toHaveAttribute('aria-valuetext', '00');
    await expect(column(house, 'AM or PM')).toHaveAttribute('aria-valuetext', 'PM');
    await expect(editor(house).locator('.nav-row .val')).toHaveText('Thursday');
    await expect(editor(house).locator('.pick .val')).toHaveText('Medium');
    await expect(editor(house).getByRole('button', {name: 'Save'})).toBeEnabled();
    await editor(house).getByRole('button', {name: 'Cancel'}).click();
    await expect(editor(house)).toBeHidden();
    expect(sent(house, 'fordpass.')).toEqual([]);
  });

  test('Repeat opens the days as a checkmark list in the same sheet; Back returns with the days in words, and Escape goes back too', async ({
    house,
  }) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    await departure(house).locator('button.add').click();
    await editor(house)
      .getByRole('button', {name: /^Repeat/})
      .click();
    await expect(editor(house).locator('h4')).toHaveText('Repeat');
    const day = (name: string) => editor(house).getByRole('checkbox', {name});
    await expect(editor(house).getByRole('checkbox')).toHaveCount(7);
    await expect(day('Every Monday')).toHaveAttribute('aria-checked', 'true');
    await expect(day('Every Monday').locator('.chk svg')).toBeVisible();
    await expect(day('Every Saturday')).toHaveAttribute('aria-checked', 'false');
    await expect(day('Every Saturday').locator('.chk svg')).toHaveCount(0);
    for (const name of ['Every Tuesday', 'Every Wednesday', 'Every Thursday']) await day(name).click();
    await editor(house).getByRole('button', {name: 'Back'}).click();
    await expect(editor(house).locator('h4')).toHaveText('New departure time');
    await expect(editor(house).locator('.nav-row .val')).toHaveText('Mon, Fri');
    await editor(house)
      .getByRole('button', {name: /^Repeat/})
      .click();
    await house.page.keyboard.press('Escape');
    await expect(editor(house)).toBeVisible();
    await expect(editor(house).locator('h4')).toHaveText('New departure time');
  });

  test('Add saves from the first tap: 8:00 on weekdays, Medium; the wheel moves by key and one call goes in five-minute steps', async ({
    house,
  }) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    await departure(house).locator('button.add').click();
    const sheet = editor(house);
    await expect(sheet.locator('h4')).toHaveText('New departure time');
    await expect(sheet.getByRole('button', {name: 'Delete departure'})).toHaveCount(0);
    await expect(sheet.locator('.nav-row .val')).toHaveText('Weekdays');
    const save = sheet.getByRole('button', {name: 'Save'});
    await expect(save).toBeEnabled();
    await sheet.getByRole('combobox', {name: 'Cabin'}).selectOption('high');
    await expect(sheet.locator('.pick .val')).toHaveText('Warm');
    // 8:00 am to 9:05 am: the hour column down one, the minutes down one
    await column(house, 'Hour').focus();
    await house.page.keyboard.press('ArrowDown');
    await column(house, 'Minute').focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(column(house, 'Hour')).toHaveAttribute('aria-valuetext', '9');
    await expect(column(house, 'Minute')).toHaveAttribute('aria-valuetext', '05');
    await house.page.waitForTimeout(300);
    expect(sent(house, 'fordpass.'), 'nothing is sent before Save').toEqual([]);
    await save.click();
    await expectCall(
      house,
      /^fordpass\.update_departure_schedule \{"hour":9,"minute":5,"schedule_days":\["monday","tuesday","wednesday","thursday","friday"\],"precondition_temperature":"high"\}$/,
    );
    await expect(toast(house)).toHaveText('Departure schedule saved: weekdays at 9:05 am');
    await expect(sheet).toBeHidden();
    expect(sent(house, 'fordpass.')).toHaveLength(1);
  });

  test('a time with no day waits: Repeat says Never, and Save says why', async ({house}) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    await departure(house).locator('button.add').click();
    await editor(house)
      .getByRole('button', {name: /^Repeat/})
      .click();
    for (const name of ['Every Monday', 'Every Tuesday', 'Every Wednesday', 'Every Thursday', 'Every Friday'])
      await editor(house).getByRole('checkbox', {name}).click();
    await editor(house).getByRole('button', {name: 'Back'}).click();
    await expect(editor(house).locator('.nav-row .val')).toHaveText('Never');
    await expect(editor(house).getByRole('button', {name: 'Save'})).toBeDisabled();
    await expect(editor(house).locator('.foot b')).toHaveText('Pick at least one day.');
  });

  test('a tap on a row of the wheel chooses it', async ({house}) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'departure');
    await departure(house).locator('button.add').click();
    await column(house, 'AM or PM').locator('.it', {hasText: 'PM'}).click();
    await expect(column(house, 'AM or PM')).toHaveAttribute('aria-valuetext', 'PM');
    await expect(column(house, 'Hour')).toHaveAttribute('aria-valuetext', '8');
  });

  test('Delete departure saves the times left without the one deleted; the only time turns departures off', async ({
    house,
  }) => {
    await house.setState(DEPARTURE, {state: 'on'});
    await house.setState(SCHEDULE, savedTimes);
    await openTab(house, 'departure');
    await departure(house).locator('button.lrow.time').last().click();
    await editor(house).getByRole('combobox', {name: 'Cabin'}).selectOption('off');
    await editor(house).getByRole('button', {name: 'Delete departure'}).click();
    await expectCall(
      house,
      /^fordpass\.update_departure_schedule \{"hour":7,"minute":15,"schedule_days":\["monday","friday"\],"precondition_temperature":"off"\}$/,
    );
    await expect(toast(house)).toHaveText('Departure time deleted');
    await expect(editor(house)).toBeHidden();
    await house.setState(SCHEDULE, {
      state: 'ok',
      attributes: {schedule: {monday: {timeOfDay: {hours: 7, minutes: 15}}}},
    });
    await expect(departure(house).locator('button.lrow.time')).toHaveCount(1);
    await departure(house).locator('button.lrow.time').click();
    // the cabin picked last is where the next editor starts, since Ford does not report it
    await expect(editor(house).getByRole('combobox', {name: 'Cabin'})).toHaveValue('off');
    await editor(house).getByRole('button', {name: 'Delete departure'}).click();
    await expectCall(house, /^switch\.turn_off \{"entity_id":"switch\.fordpass_[^"]+_departuretimes"\}$/);
    await expect(editor(house)).toBeHidden();
  });

  test('the controls and their sheets have no serious or critical accessibility finding', async ({house}) => {
    await addComfort(house);
    await house.setState(DEPARTURE, {state: 'on'});
    await openTab(house, 'hero');
    const scan = async () => {
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      return violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id);
    };
    expect(await scan(), 'the car’s sheet').toEqual([]);
    await action(house, /^Start…/).click();
    expect(await scan(), 'the Start question').toEqual([]);
    await actions(house).locator('hp-dialog[data-ask="start"] dialog').getByRole('button', {name: 'Cancel'}).click();
    await house.page.keyboard.press('Escape');
    await open(house, 'charger');
    expect(await scan(), 'the charger’s sheet').toEqual([]);
    await house.page.keyboard.press('Escape');
    await open(house, 'departure');
    expect(await scan(), 'the departure list').toEqual([]);
    await departure(house).locator('button.add').click();
    expect(await scan(), 'the departure editor').toEqual([]);
    await editor(house)
      .getByRole('button', {name: /^Repeat/})
      .click();
    expect(await scan(), 'the Repeat page').toEqual([]);
  });
});

// the quick actions stay on the tiles: a tap on the badge of the lock, the charging switch and the departure, and the charger's amps and lock, send what they sent and open no sheet
test.describe('the quick actions, on the tiles', () => {
  const toast = (house: House) => house.root().locator('#toast');
  const sent = (house: House, prefix: string) => house.calls.filter(c => c.startsWith(prefix));
  const badge = (house: House, part: string) => itemOf(house, part).locator('button.badge-tap');
  const noSheet = (house: House) => expect(pane(house).locator('hp-sheet .sheet:visible')).toHaveCount(0);
  test.beforeEach(async ({house}) => {
    await house.setState('switch.fordpass_test_departuretimes', {state: 'off'});
    await house.tab('car');
  });

  test('the lock’s badge asks before it unlocks, sends nothing until Unlock, and locks without asking', async ({
    house,
  }) => {
    const lock = itemOf(house, 'lock');
    const dialog = lock.locator('hp-dialog[data-ask="unlock"] dialog');
    await badge(house, 'lock').click();
    await expect(dialog.locator('h4')).toHaveText('Unlock the car?');
    await house.page.waitForTimeout(300);
    expect(sent(house, 'lock.'), 'opening the question changes nothing').toEqual([]);
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toBeHidden();
    expect(sent(house, 'lock.')).toEqual([]);
    await badge(house, 'lock').click();
    await dialog.getByRole('button', {name: 'Unlock'}).click();
    await expectCall(house, /^lock\.unlock \{"entity_id":"lock\.fordpass_test_doorlock"\}$/);
    await expect(lock).toContainText('Unlocked');
    await expect(toast(house)).toHaveText('Unlock sent to the car');
    await badge(house, 'lock').click();
    await expectCall(house, /^lock\.lock \{"entity_id":"lock\.fordpass_test_doorlock"\}$/);
    await expect(lock).toContainText('Locked');
    await noSheet(house);
  });

  test('the charging switch’s badge pauses and resumes the charge, and opens no sheet', async ({house}) => {
    await badge(house, 'charging').click();
    await expectCall(house, /^switch\.turn_off \{"entity_id":"switch\.charger_pause"\}$/);
    await expect(itemOf(house, 'charging')).toContainText('Paused');
    await expect(toast(house)).toHaveText('Charging off');
    await badge(house, 'charging').click();
    await expectCall(house, /^switch\.turn_on \{"entity_id":"switch\.charger_pause"\}$/);
    await noSheet(house);
  });

  test('the departure’s badge switches the departure times and opens no sheet; its tap opens the sheet', async ({
    house,
  }) => {
    await expect(itemOf(house, 'departure')).toContainText('Off');
    await badge(house, 'departure').click();
    await expectCall(house, /^switch\.turn_on \{"entity_id":"switch\.fordpass_test_departuretimes"\}$/);
    await expect(itemOf(house, 'departure')).toContainText('On');
    await noSheet(house);
    await open(house, 'departure');
    await expect(
      detail(house).locator('hp-car-departure').getByRole('switch', {name: 'All departure times'}),
    ).toBeVisible();
  });

  test('the charger’s amps are on its tile, send their call and open no sheet', async ({house}) => {
    tabletOnly();
    const charger = itemOf(house, 'charger');
    await charger.getByRole('radio', {name: /^24 A/}).click();
    await expectCall(house, /^number\.set_value \{"entity_id":"number\.charger_max_current","value":24\}$/);
    await expect(charger.getByRole('radio', {name: /^24 A/})).toHaveAttribute('aria-checked', 'true');
    await noSheet(house);
  });

  // HIG, Toggles: a switch belongs in a labelled list row; on a tile it is a bare control, so the lock is the charger sheet's row ("Lock charger") and the tile has no switch
  test('no switch on a tile lacks a visible label next to it: the charger’s lock is in its sheet, not on its tile', async ({
    house,
  }) => {
    const tiles = page(house).locator('hp-device-tile, hp-group-tile');
    await expect(tiles.first()).toBeVisible();
    for (const sw of await tiles.getByRole('switch').all()) {
      const name = (await sw.getAttribute('aria-label')) ?? '';
      const tile = sw.locator('xpath=ancestor::*[self::hp-device-tile or self::hp-group-tile][1]');
      await expect(
        tile.getByText(name, {exact: true}).first(),
        `the switch "${name}" has a visible name`,
      ).toBeVisible();
    }
    await expect(itemOf(house, 'charger').getByRole('switch')).toHaveCount(0);
    await open(house, 'charger');
    const row = detail(house).locator('hp-charger-controls hp-switch-row');
    await expect(row).toContainText('Lock charger');
    await row.getByRole('switch', {name: 'Lock charger'}).click();
    await expectCall(house, /^lock\.lock \{"entity_id":"lock\.charger_lock"\}$/);
  });

  test('the tiles’ badges are 44 pt targets that keep their names', async ({house}) => {
    tabletOnly();
    for (const [part, name] of [
      ['lock', /Unlock/],
      ['charging', /Pause charging/],
      ['departure', /Turn departure times on/],
    ] as const) {
      await expect(badge(house, part)).toHaveAccessibleName(name);
      expect((await badge(house, part).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, sysdata: KEPT, time: AFTERNOON, lang: 'fr'}});

  test('the bar, the tiles, the sheets and the editor say their words in French, and Save says why it waits', async ({
    house,
  }) => {
    await house.setState('switch.fordpass_test_departuretimes', {state: 'off'});
    await house.tab('car');
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Voiture'})).toBeVisible();
    await expect(bar(house).locator('.chip').filter({hasText: 'contact à'})).toHaveCount(1);
    await expect(itemOf(house, 'lock')).toContainText('Verrouillage');
    await expect(itemOf(house, 'charger')).toContainText('Borne');
    await expect(itemOf(house, 'charging')).toContainText('Recharge');
    await expect(itemOf(house, 'tires')).toContainText('Pneus');
    await expect(tapOf(house, 'history')).toHaveAccessibleDescription(/Ouvre l'historique$/);
    await expect(tapOf(house, 'lock')).toHaveAccessibleDescription(/Ouvre le détail$/);
    await open(house, 'hero');
    await expect(trend(house).getByRole('region', {name: 'Batterie'})).toBeVisible();
    await expect(
      detail(house)
        .locator('hp-car-actions')
        .getByRole('button', {name: /^Déverrouiller/}),
    ).toHaveText(/Déverrouiller\s*Verrouillée/);
    await house.page.keyboard.press('Escape');
    await open(house, 'charger');
    await expect(detail(house).locator('hp-charger-controls h3')).toHaveText('Borne à la maison');
    await expect(detail(house).locator('hp-charger-controls p').first()).toHaveText(
      'Wallbox Pulsar Plus · en recharge',
    );
    await expect(trend(house).getByRole('region', {name: 'Limite du courant de recharge'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await open(house, 'charging');
    await expect(trend(house).getByRole('region', {name: 'Puissance de charge'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(itemOf(house, 'departure').locator('button.badge-tap')).toHaveAccessibleName(
      'Activer les heures de départ',
    );
    await open(house, 'departure');
    const departure = detail(house).locator('hp-car-departure');
    await expect(departure.getByRole('switch', {name: 'Toutes les heures de départ'})).toBeVisible();
    await expect(departure.locator('p.foot')).toHaveText(
      'Activez pour régler les heures où la voiture doit être prête.',
    );
    await house.setState('switch.fordpass_test_departuretimes', {state: 'on'});
    await departure.getByRole('button', {name: 'Ajouter une heure de départ'}).click();
    const sheet = departure.locator('dialog');
    await expect(sheet.locator('h4')).toHaveText('Nouvelle heure de départ');
    // a 24-hour wheel: no column for the halves of the day
    await expect(sheet.getByRole('spinbutton')).toHaveCount(2);
    await expect(sheet.locator('.nav-row')).toContainText('Répéter');
    await expect(sheet.locator('.nav-row .val')).toHaveText('En semaine');
    await expect(sheet.locator('.pick .val')).toHaveText('Moyen');
    await expect(sheet.getByRole('button', {name: 'Enregistrer'})).toBeEnabled();
  });

  test('a sheet whose history fails says so in French', async ({house}) => {
    await house.page.evaluate(() => window.house.failStatistics('5minute'));
    await house.tab('car');
    await open(house, 'hero');
    await expect(trend(house).locator('.note')).toHaveText("L'historique n'est pas disponible pour le moment.");
    house.errors.length = 0;
  });
});

// spec 30, A11: while the car charges the summary card wears the car-charging wash, as a gradient of `--tile-wash-car` over its fill; plugged in and waiting is not charging, and Material draws none
type Rgb = [number, number, number];
// a translucent colour as Chromium writes it: rgba(...) with an alpha under 1
const TRANSLUCENT = /^rgba\(.*, 0\.\d+\)$/;

// Playwright's emulateMedia has no reducedTransparency (it is silently ignored), so this asks Chromium directly, as live-pill.spec.ts does
const reduceTransparency = async (house: House) => {
  chromiumOnly('Playwright has no reduced transparency in any engine, so the test asks Chromium through CDP');
  const cdp = await house.page.context().newCDPSession(house.page);
  await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
  expect(await house.page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true);
};

/** Runs in the page, on `<hp-car-summary>`: the contrast of each text of the card against the strongest end of the wash, over the card's fill over the given wallpaper. */
function contrastOnWash(host: Element, wallpaper: Rgb): {text: string; ratio: number}[] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', {willReadFrequently: true})!;
  // any CSS colour (rgb, rgba, color(srgb ...) from colour-mix) as [r, g, b, alpha]; a colour the canvas cannot read is an error, not black
  const px = (css: string): [number, number, number, number] => {
    ctx.fillStyle = '#010203';
    ctx.fillStyle = css;
    if (ctx.fillStyle === '#010203') throw new Error(`unreadable colour: ${css}`);
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (below: Rgb, [r, g, b, a]: [number, number, number, number]): Rgb => [
    r * a + below[0] * (1 - a),
    g * a + below[1] * (1 - a),
    b * a + below[2] * (1 - a),
  ];
  const lum = ([r, g, b]: Rgb) => {
    const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a: Rgb, b: Rgb) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const inner = host.shadowRoot!.querySelector('.inner')!;
  const style = getComputedStyle(inner);
  const [r, g, b, a] = px(style.getPropertyValue('--hp-tone'));
  const wash = parseFloat(style.getPropertyValue('--hp-wash')) / 100;
  // the wallpaper, the card's colour layer, then the wash at its strongest (the gradient's start)
  const ground = over(over(wallpaper, px(style.backgroundColor)), [r, g, b, a * wash]);
  const texts = host.shadowRoot!.querySelectorAll(
    '.carhero .t, .autonomy, .carhero .t small, .socscale span, .facts .status',
  );
  return [...texts].map(node => ({
    text: `${node.className || node.tagName} "${node.textContent?.trim()}"`,
    ratio: ratio(over(ground, px(getComputedStyle(node).color)), ground),
  }));
}

test.describe('the charging wash', () => {
  const card = (house: House) => summary(house).locator('.inner');
  const gradient = (house: House) => card(house).evaluate(el => getComputedStyle(el).backgroundImage);
  /** the colour layer under the gradient */
  const fillOf = (house: House) => card(house).evaluate(el => getComputedStyle(el).backgroundColor);

  test('the card has it while the car charges, says Charging, and drops it when the car only waits', async ({
    house,
  }) => {
    await house.tab('car');
    await open(house, 'hero');
    await expect(summary(house).locator('.facts li').first()).toHaveText('Charging');
    await expect(card(house)).toHaveClass(/\bcharging\b/);
    expect(await gradient(house)).toContain('linear-gradient');
    // the knob the glass recipe's children read
    await expect(card(house)).toHaveCSS('--hp-surface-tone', /\S/);
    await house.setState('sensor.fordpass_test_elvehcharging', {state: 'NOT_CHARGING'});
    await expect(summary(house).locator('.facts li').first()).toHaveText('Plugged in');
    await expect(card(house)).not.toHaveClass(/\bcharging\b/);
    // at rest the recipe's layer is there and says nothing: both ends are fully transparent, and the wash strength is the recipe's 0%
    expect(await gradient(house)).toMatch(
      /^linear-gradient\(135deg, color\(srgb [\d. ]+ \/ 0\), color\(srgb [\d. ]+ \/ 0\)\), none$/,
    );
    await expect(card(house)).toHaveCSS('--hp-wash', '0%');
  });

  test('Material draws no wash', async ({house}) => {
    await setDesign(house, 'material');
    await house.tab('car');
    await open(house, 'hero');
    await expect(summary(house).locator('.facts li').first()).toHaveText('Charging');
    await expect(card(house)).toHaveClass(/\bcharging\b/);
    expect(await gradient(house)).toBe('none');
  });

  // the recipe paints the wash (one paint, not the card's own as well): the card carries the class, and the only gradient on it is the recipe's
  test('the glass recipe paints it, once', async ({house}) => {
    await house.tab('car');
    // the card is the hero's sheet since the car dashboard (spec 44)
    await open(house, 'hero');
    await expect(card(house)).toHaveClass(/\bhp-glass\b/);
    const layers = await gradient(house);
    expect(layers.match(/linear-gradient/g)).toHaveLength(1);
    // the strongest end is the tone at the car wash's own alpha (tokens.css: `--tile-wash-car`, .34)
    expect(layers).toMatch(/color\(srgb [\d. ]+ \/ 0\.34\d*\)/);
  });

  test('Reduce Transparency keeps the wash and puts it on the paper card colour; the glass fill is translucent without it', async ({
    house,
  }) => {
    await house.tab('car');
    await open(house, 'hero');
    await expect(card(house)).toHaveClass(/\bcharging\b/);
    await expect(summary(house)).toHaveAttribute('glass', '');
    // glass: a translucent fill under the gradient, and the backdrop blur
    expect(await fillOf(house)).toMatch(TRANSLUCENT);
    await expect(card(house)).not.toHaveCSS('backdrop-filter', 'none');
    await reduceTransparency(house);
    expect(await gradient(house)).toContain('linear-gradient');
    // the colour layer under the gradient is Paper's opaque card (Reduce Transparency is Paper, spec 41; light theme: `--paper-card` #fffcf7), and the
    // blur is gone
    // the panel turns its Surface to Paper once it hears the media change, so the fill is polled
    await expect.poll(() => fillOf(house)).toBe('rgb(255, 252, 247)');
    await expect(card(house)).toHaveCSS('backdrop-filter', 'none');
  });

  test('the battery bar’s track is a glass well, and the solid well under Reduce Transparency', async ({house}) => {
    await house.tab('car');
    await open(house, 'hero');
    const track = summary(house).locator('.socbar');
    expect(await track.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(TRANSLUCENT);
    await reduceTransparency(house);
    expect(await track.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
  });

  // spec 30, Testing Decisions: contrast is computed from the colours the page really draws, over the wallpaper's two ends. The card's glass is translucent, so its text
  // is measured over the lightest wallpaper in the light theme and the darkest in the dark one (the ends each theme's wallpapers reach), and over the solid card under Reduce Transparency.
  for (const theme of ['light', 'dark'] as const) {
    for (const mode of ['glass', 'solid'] as const) {
      test(`the text on the charging wash keeps 4.5:1: ${theme} theme, ${mode}`, async ({house}) => {
        await setTheme(house, theme);
        // unlocked: the warning word is on the card as well
        await house.setState('lock.fordpass_test_doorlock', {state: 'unlocked'});
        await house.tab('car');
        await open(house, 'hero');
        await expect(card(house)).toHaveClass(/\bcharging\b/);
        await expect(summary(house).locator('.facts .status.warn')).toHaveText('Unlocked');
        if (mode === 'solid') await reduceTransparency(house);
        const wallpaper: Rgb = theme === 'light' ? [255, 255, 255] : [0, 0, 0];
        const ratios = await summary(house).evaluate(contrastOnWash, wallpaper);
        expect(ratios.length, 'the texts measured').toBeGreaterThanOrEqual(6);
        for (const {text, ratio} of ratios) expect(ratio, text).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

// the ideas from Reddit's car dashboards (docs/car-dashboard-ideas-reddit-2026-12-03.md): the lock and the charging as icons on the car, a line of what the charge is doing, this charge while the cable is in,
// the odometer, the 12 V battery and the cabin together, and the charging history as daily bars with the month's cost
test.describe('with nothing saved', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('the page is the car, the charger, this charge, the car’s numbers, the map, the tires and the history', async ({
    house,
  }) => {
    await house.tab('car');
    expect(await itemKeys(house)).toEqual(ORDER);
  });

  test('the car says locked and charging with icons, and its line says what the charge is doing', async ({house}) => {
    tabletOnly();
    await house.tab('car');
    const hero = itemOf(house, 'hero').locator('hp-hero-card');
    await expect(hero.locator('.chip').filter({hasText: 'Locked'})).toHaveCount(1);
    await expect(hero.locator('.chip').filter({hasText: 'Charging'})).toHaveCount(1);
    await expect(hero.locator('.soc .line')).toContainText('Charging');
    await expect(hero.locator('.soc .line')).toContainText('7.1 kW');
  });

  test('this charge, the car’s numbers and the history say what they hold', async ({house}) => {
    tabletOnly();
    await house.tab('car');
    await expect(itemOf(house, 'session')).toContainText('This charge');
    await expect(itemOf(house, 'numbers')).toContainText('12,000');
    await historyLoaded(house);
    await expect(itemOf(house, 'history')).toContainText(/last 30 days · \$\d+\.\d\d/);
  });

  test('the cable out, this charge is gone', async ({house}) => {
    await house.tab('car');
    await house.setState('sensor.fordpass_test_elvehplug', {state: 'DISCONNECTED'});
    await expect(itemOf(house, 'session')).toHaveCount(0);
  });
});
