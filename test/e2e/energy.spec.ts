// The Energy dashboard (spec 44, Dashboards 6; spec 19 for the history): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid of `<hp-energy-item>`s: the "Right now" hero, Hilo's tile, today's chart card, the card that
// draws where the power goes and a figure tile for each load. A tap on a tile or a card opens its sheet, which `<hp-energy-pane>` draws: the history (`<hp-energy-detail>` with `<hp-power-flow>` and `<hp-sankey>`, the range tabs in the sheet's
// header), the water heater's card (`<hp-water-card>`), Hilo's (`<hp-hilo-card>`) and a load's own history (`<hp-energy-load>`). The test house has a 3.24 kW meter, a water heater at 50 degrees idle, a charger at 7.1 kW and four
// thermostats (two heating, 2.4 kW); it has no Hilo until a test adds its rate sensor.
import AxeBuilder from '@axe-core/playwright';
import {setTextSize} from './settings-controls';
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

// before noon: the test house's recorder writes each daily row from the instant it is asked, so a clock before noon puts the last row on today (a Sankey of today needs one)
const MORNING = '2026-11-07T08:00:00-05:00';

test.use({houseOpts: {cfg: FULL_CFG}});

// the page: the bar over the grid of items; the sheets are `<hp-energy-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-energy hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-energy hp-energy-pane');
const GRID = '#hdash-energy';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > hp-energy-item`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`hp-energy-item[data-key="${key}"]`);
const tileOf = (house: House, id: string) => itemOf(house, `energy:load:${id}`).locator('hp-device-tile');
const sheet = (house: House) => pane(house).locator('hp-sheet[open]');
const detail = (house: House) => pane(house).locator('hp-energy-detail');
const flow = (house: House) => detail(house).locator('hp-power-flow');
const water = (house: House) => house.root().locator('hp-water-card');
const hilo = (house: House) => house.root().locator('hp-hilo-card');
const loadSheet = (house: House) => pane(house).locator('hp-energy-load');
const rangeTab = (house: House, name: string) =>
  sheet(house).locator('hp-range-tabs').getByRole('tab', {name, exact: true});
const chip = (house: House, name: string) => itemOf(house, 'energy:today').getByRole('button', {name, exact: true});
const STATISTICS = 'recorder/statistics_during_period';
const GRID_POWER = 'sensor.house_power';
const METER = 'sensor.hilo_energy_total';
const HILO_RATE = 'sensor.hilo_gateway_hilo_rate_current';

const ORDER = [
  'energy:now',
  'energy:rings',
  'energy:today',
  'energy:flow',
  'energy:load:wh',
  'energy:load:ev',
  'energy:load:heat',
  'energy:load:rest',
  'energy:alwayson',
];

// the Today tile of the energy rings (spec 38), its rings and the sheet it opens
const ringsTile = (house: House) => itemOf(house, 'energy:rings');
const ringsSheet = (house: House) => pane(house).locator('hp-sheet[data-key="rings"]');
const sheetRings = (house: House) => ringsSheet(house).locator('hp-energy-rings');
const RINGS_NAME = /^Today, Room heating \d+%, Water heating \d+%, EV charging \d+%$/;
const RING_ROWS = [
  /^\s*Room heating · \d+(\.\d)? kWh\s*\d+% of a typical day \(\d+\.\d kWh\)\s*$/,
  /^\s*Water heating · \d+(\.\d)? kWh\s*\d+% of a typical day \(\d+\.\d kWh\)\s*$/,
  /^\s*EV charging · \d+(\.\d)? kWh\s*\d+% of a typical charging day \(\d+\.\d kWh\)\s*$/,
];

// the tap on each kind of item: the thing that opens its sheet
const HERO = 'hp-hero-card button.tap';
const CARD = 'hp-chart-card button.tap';
const TILE = 'hp-device-tile button.tap';

/** How big the chart's axis texts are drawn, in pixels: they are HTML over the svg, so they share one size whatever the card's width. */
const axisPixels = (house: House) =>
  water(house)
    .locator('.whbox .axis')
    .first()
    .evaluate(text => parseFloat(getComputedStyle(text).fontSize));

// Energy is under More on a phone
const openTab = async (house: House) => {
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="energy"] button').click();
  await expect(house.root().locator('#pane-energy')).toBeVisible();
};
const open = async (house: House) => {
  if (test.info().project.name.startsWith('phone')) await openTab(house);
  else await house.tab('energy');
};

// the statistics requests of the history's power windows: the grid with the loads for a week by the hour and for a year by the day, and the
// water heater for a day by five minutes (every one names the water heater's power; the legacy panel's own reads, the Car card's daily
// bars among them, do not)
const WATER_POWER = 'sensor.water_heater_power';
const powerReads = async (house: House) =>
  (await house.asked(STATISTICS)).filter(m => (m.statistic_ids as string[]).includes(WATER_POWER)).length;

// the one window only Energy reads, the year of daily power, which the page's chart card asks when it first connects
const yearReads = async (house: House) =>
  (await house.asked(STATISTICS)).filter(m => m.period === 'day' && (m.statistic_ids as string[]).includes(WATER_POWER))
    .length;

// the energy windows as a whole: the power windows and the meter's 33 days (the meter's today, by the hour, is not counted)
const energyReads = async (house: House) =>
  (await powerReads(house)) +
  (await house.asked(STATISTICS)).filter(m => m.period === 'day' && (m.statistic_ids as string[]).join() === METER)
    .length;

// the energy reads once they stopped coming: the same count twice, 300 ms apart (the meter's second read, when there is one, lands late)
const settledEnergyReads = async (house: House) => {
  let last = -1;
  for (;;) {
    const now = await energyReads(house);
    if (now === last) return now;
    last = now;
    await house.page.waitForTimeout(300);
  }
};

// a house with Hilo: its current-rate sensor is in the states, at the low tier
const addHilo = async (house: House) => {
  await house.setState('sensor.hilo_gateway_hilo_rate_low', {state: '0.0732'});
  await house.setState(HILO_RATE, {state: '0.0732'});
};

const serious = async (house: House) =>
  (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => v.id);

test.describe('the page, on both shapes', () => {
  test.beforeEach(async ({house}) => {
    await open(house);
  });

  test('the bar, with its chips, and the items in the default order; the old pane’s parts are gone', async ({
    house,
  }) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Energy'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['3.2 kW']);
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER);
    // the header, the range tabs, the inline detail, the two cards and the phone's tiles are the sheets' now
    await expect(pane(house).locator('hp-pane-header, hp-stat-tile, hp-energy-detail, hp-water-card')).toHaveCount(0);
    await expect(house.root().locator('#pane-energy > hp-range-tabs')).toHaveCount(0);
    await expect(sheet(house)).toHaveCount(0);
  });

  test('the tiles say what the tab said: the home’s power, each load’s power and what it is doing', async ({house}) => {
    await expect(itemOf(house, 'energy:now').locator(HERO)).toHaveAccessibleName(
      'Right now, 3.2 kW, Home power, Grid 3.2 kW, Heating 2.4 kW',
    );
    const kind = (id: string) => tileOf(house, id).locator('.kind');
    const state = (id: string) => tileOf(house, id).locator('.state');
    await expect(tileOf(house, 'wh').locator('.name')).toHaveText('Water heater');
    await expect(kind('wh')).toHaveText('50.0° · Idle');
    await expect(state('wh')).toHaveText('0 W');
    await expect(tileOf(house, 'ev').locator('.name')).toHaveText('EV charging');
    await expect(kind('ev')).toHaveText('Charging');
    await expect(state('ev')).toHaveText('7.1 kW');
    await expect(tileOf(house, 'heat').locator('.name')).toHaveText('Room heating');
    await expect(kind('heat')).toHaveText('2 of 4 rooms on');
    await expect(state('heat')).toHaveText('2.4 kW');
    await expect(tileOf(house, 'rest').locator('.name')).toHaveText('Rest of home');
    // a load that draws power is lit, one at rest is not
    await expect(tileOf(house, 'ev')).toHaveAttribute('active', '');
    await expect(tileOf(house, 'wh')).not.toHaveAttribute('active', '');
    await expect(itemOf(house, 'energy:today').locator(CARD)).toHaveAccessibleName(
      /^Energy used, .+ kWh, since midnight/,
    );
    await expect(itemOf(house, 'energy:flow').locator('button.tap')).toHaveAccessibleName(
      /^Where the power goes, Grid supplies 3\.2\skW to the home/,
    );
  });

  // every tile and card opens a sheet that leads with history where it has one: the first block is a chart
  test('a tap on each kind of item opens its sheet, and the history sheets open on a chart', async ({house}) => {
    const historyFirst = async (key: string, tap: string, heading: string) => {
      await itemOf(house, key).locator(tap).click();
      await expect(sheet(house)).toBeVisible();
      await expect(sheet(house).locator('h2')).toHaveText(heading);
      const first = sheet(house).locator('.inner').first();
      await expect(first.locator('hp-chart .apexcharts-canvas')).toBeVisible();
      await sheet(house).locator('.close').click();
      await expect(sheet(house)).toHaveCount(0);
    };
    await historyFirst('energy:now', HERO, 'Home energy');
    await historyFirst('energy:today', CARD, 'Home energy');
    await historyFirst('energy:flow', 'button.tap', 'Home energy');
    await historyFirst('energy:load:ev', TILE, 'EV charging');
    await historyFirst('energy:load:heat', TILE, 'Room heating');
    await historyFirst('energy:load:rest', TILE, 'Rest of home');
    // the water heater's card leads with its last 24 hours, then the tank and its state
    await tileOf(house, 'wh').locator('button.tap').click();
    await expect(sheet(house).locator('h2')).toHaveText('Water heater');
    const chart = water(house).locator('svg.whchart');
    await expect(chart).toBeVisible();
    const hero = water(house).locator('.hero');
    expect((await chart.boundingBox())!.y, 'the chart is above the tank’s figure').toBeLessThan(
      (await hero.boundingBox())!.y,
    );
    await expect(hero.locator('.v')).toHaveText('50.0°');
    await expect(hero.locator('.status')).toHaveText('Idle · 0 W');
    await sheet(house).locator('.close').click();
    await expect(water(house)).toHaveCount(0);
  });

  test('the water heater’s sheet has the card’s figures, and its chart’s axis is 11 px', async ({house}) => {
    await tileOf(house, 'wh').locator('button.tap').click();
    await expect(sheet(house).locator('h2')).toHaveText('Water heater');
    await expect(water(house).locator('.hero .v')).toHaveText('50.0°');
    await expect(water(house).locator('.hero .status')).toHaveText('Idle · 0 W');
    await expect(water(house).locator('.whleg span')).toHaveText(['Water temperature', 'Heating power']);
    await expect(water(house).locator('.whline')).toContainText('Last 24 hours:');
    expect(await axisPixels(house), 'the chart axis is 11 px').toBe(11);
    await sheet(house).locator('.close').click();
    await expect(water(house)).toHaveCount(0); // a closed sheet holds no card
  });

  test('a house with Hilo has its tile, which opens the rate and the tier with three tiles', async ({house}) => {
    await expect(itemOf(house, 'energy:grid')).toHaveCount(0);
    await addHilo(house);
    expect(await itemKeys(house)).toEqual(['energy:now', 'energy:grid', ...ORDER.slice(1)]);
    const grid = itemOf(house, 'energy:grid').locator('hp-device-tile');
    await expect(grid.locator('.name')).toHaveText('Grid');
    await expect(grid.locator('.state')).toHaveText('7.32¢/kWh');
    await expect(grid.locator('.kind')).toHaveText('Low tier · Challenge status unknown');
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['3.2 kW', '7.32 ¢/kWh · low rate']);
    await grid.locator('button.tap').click();
    await expect(sheet(house).locator('h2')).toHaveText('Hilo');
    await expect(hilo(house).locator('.hero .v')).toHaveText('7.32¢/kWh');
    await expect(hilo(house).locator('.hero .status')).toHaveText('Low tier');
    await expect(hilo(house).locator('.tile .k')).toHaveText(['Medium', 'Reward', 'Rewards']);
    await house.page.keyboard.press('Escape');
    await expect(hilo(house)).toHaveCount(0);
  });

  test('the chart card’s chips are the page’s range, and the sheet’s tabs follow them and choose it too', async ({
    house,
  }) => {
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .ch-rng')).toHaveText([
      'Day',
      'Today',
      'Week',
      'Month',
    ]);
    await expect(chip(house, 'Today')).toHaveAttribute('aria-pressed', 'true');
    await expect(itemOf(house, 'energy:today').locator(CARD)).toHaveAccessibleName(/since midnight/);
    // the bars' colours are named under them, the kit's legend as the sheet's chart has it; the curve of the other ranges has none
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .legend span')).toHaveText([
      'Room heating',
      'Water heating',
      'EV charging',
      'Rest of home',
    ]);
    await chip(house, 'Week').click();
    await expect(chip(house, 'Week')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(house, 'Today')).toHaveAttribute('aria-pressed', 'false');
    await expect(itemOf(house, 'energy:today').locator(CARD)).toHaveAccessibleName(/last 7 days/);
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .legend')).toHaveCount(0);
    // a chip is no tap on the card: no sheet is open
    await expect(sheet(house)).toHaveCount(0);
    await itemOf(house, 'energy:today').locator(CARD).click();
    await expect(rangeTab(house, 'Week')).toHaveAttribute('aria-selected', 'true');
    await expect(detail(house).locator('.inner h3').first()).toHaveText('Last 7 days, hour by hour');
    await rangeTab(house, 'Month').click();
    await expect(chip(house, 'Month')).toHaveAttribute('aria-pressed', 'true');
    // Year is the sheet's alone: no chip is chosen then
    await rangeTab(house, 'Year').click();
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .ch-rng[aria-pressed="true"]')).toHaveCount(0);
  });

  test('a tap on Now with the page on Now opens the history on a chart, and the tabs are still the five', async ({
    house,
  }) => {
    await chip(house, 'Day').click();
    await itemOf(house, 'energy:now').locator(HERO).click();
    await expect(rangeTab(house, 'Today')).toHaveAttribute('aria-selected', 'true');
    await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).getByRole('tab')).toHaveText(['Day', 'Today', 'Week', 'Month', 'Year']);
  });

  test('a load’s sheet has its own range tabs, the sum of the range and the one use’s chart', async ({house}) => {
    await tileOf(house, 'ev').locator('button.tap').click();
    await expect(sheet(house).getByRole('tab')).toHaveText(['Today', 'Week', 'Month', 'Year']);
    await expect(sheet(house).locator('[slot="sub"]').first()).toHaveText('Drawing 7.1 kW now');
    await expect(loadSheet(house).locator('.inner h3')).toHaveText('Today, hour by hour');
    await expect(loadSheet(house).locator('.inner p').first()).toContainText(/^[\d.]+ kWh since midnight$/);
    await rangeTab(house, 'Week').click();
    await expect(loadSheet(house).locator('.inner h3')).toHaveText('Last 7 days, hour by hour');
    await expect(loadSheet(house).locator('.inner p').first()).toContainText(/ kWh last 7 days$/);
    await expect(loadSheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    // the page's range is the same choice
    await sheet(house).locator('.close').click();
    await expect(chip(house, 'Week')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the flow card draws the live flow: the one SVG is bound and not rebuilt while its numbers change', async ({
    house,
  }) => {
    const live = itemOf(house, 'energy:flow').locator('hp-power-flow');
    const svg = live.locator('svg');
    await expect(svg).toBeVisible();
    await expect(live.locator('text.big').nth(1)).toHaveText('3.2kW');
    await expect(live.locator('text.st', {hasText: /^kW · Home$/})).toHaveText('kW · Home');
    await live.evaluate(host => {
      (window as unknown as {flowSvg: Element | null}).flowSvg = host.shadowRoot!.querySelector('svg');
    });
    const gridWidth = () => svg.locator('line').first().getAttribute('stroke-width');
    const before = await gridWidth();
    await house.setState(GRID_POWER, {state: '4100'});
    await expect(live.locator('text.big').nth(1)).toHaveText('4.1kW');
    await house.setState(GRID_POWER, {state: '4900'});
    await expect(live.locator('text.big').nth(1)).toHaveText('4.9kW');
    expect(await gridWidth(), 'the line grows with the power').not.toBe(before);
    expect(
      await live.evaluate(
        host => host.shadowRoot!.querySelector('svg') === (window as unknown as {flowSvg: Element}).flowSvg,
      ),
      'the same svg node',
    ).toBe(true);
    // and the hero and the bar say it too
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['4.9 kW']);
  });

  test('a light change gives zero mutations in the page, its items and the flow', async ({house}) => {
    await expect(itemOf(house, 'energy:flow').locator('hp-power-flow svg')).toBeVisible();
    await house.mutations.reset();
    await house.setState('light.living_room_1', {attributes: {brightness: 100}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(
      await house.mutations.count('hp-energy-pane, hp-energy-item, hp-power-flow, hp-header-bar'),
      'mutations',
    ).toBe(0);
  });

  test('has no serious or critical accessibility finding: the page, and each kind of sheet', async ({house}) => {
    await expect(itemOf(house, 'energy:flow').locator('hp-power-flow svg')).toBeVisible();
    expect(await serious(house)).toEqual([]);
    await tileOf(house, 'wh').locator('button.tap').click();
    await expect(water(house).locator('.hero .v')).toBeVisible();
    expect(await serious(house), 'the water heater’s sheet').toEqual([]);
    await sheet(house).locator('.close').click();
    await tileOf(house, 'ev').locator('button.tap').click();
    await expect(loadSheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect(await serious(house), 'a load’s sheet').toEqual([]);
  });

  // the history is the page's `EnergyHistory`: the windows the legacy panel shares are in the cache from the start, and the year of
  // daily power, which only Energy reads, is asked when the page first connects
  test('the history fills from the shared windows, and the year of days is asked once when the tab opens', async ({
    house,
  }) => {
    await expect.poll(() => yearReads(house), 'opening Energy').toBe(1);
    await chip(house, 'Week').click();
    await itemOf(house, 'energy:now').locator(HERO).click();
    await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect(await yearReads(house), 'the sheet asks nothing more').toBe(1);
  });
});

// The Today tile (spec 38, ADR 0063): the test house's smooth daily curves give each of its three uses a typical day, so every ring has a goal and a percentage.
test.describe('the energy rings, on both shapes', () => {
  test.beforeEach(async ({house}) => {
    await open(house);
    await expect(ringsTile(house).locator('hp-energy-rings li')).toHaveCount(3);
  });

  test('the Today tile is one button named with the three percentages, the rings outermost first in the rows’ order', async ({
    house,
  }) => {
    const tap = ringsTile(house).locator('button.tap');
    await expect(tap).toHaveAccessibleName(RINGS_NAME);
    expect((await tap.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const rings = ringsTile(house).locator('hp-energy-rings');
    await expect(rings.locator('svg.art')).toHaveAttribute('aria-hidden', 'true');
    await expect(rings.locator('g.ring')).toHaveCount(3);
    expect(await rings.locator('g.ring').evaluateAll(gs => gs.map(g => g.getAttribute('data-key')))).toEqual([
      'heat',
      'wh',
      'ev',
    ]);
    expect(await rings.locator('li').evaluateAll(lis => lis.map(li => li.getAttribute('data-key')))).toEqual([
      'heat',
      'wh',
      'ev',
    ]);
    // the radii shrink from the outside in
    const radii = await rings.locator('circle.track').evaluateAll(cs => cs.map(c => Number(c.getAttribute('r'))));
    expect(radii).toEqual([...radii].sort((a, b) => b - a));
    // only the loads' colours: the first lap of heating is heating's token
    const colours = await rings.evaluate(host => {
      const lap = host.shadowRoot!.querySelector('g[data-key="heat"] circle.lap.first');
      const probe = document.createElement('i');
      probe.style.color = 'var(--c-heat)';
      host.shadowRoot!.append(probe);
      const token = getComputedStyle(probe).color;
      probe.remove();
      return {lap: lap ? getComputedStyle(lap).stroke : null, token};
    });
    expect(colours.lap).toBe(colours.token);
  });

  test('a tap opens the rings’ sheet with the three rows; Close closes it and the focus returns to the tile', async ({
    house,
  }) => {
    const tap = ringsTile(house).locator('button.tap');
    await tap.click();
    await expect(ringsSheet(house).locator('h2')).toHaveText('Today');
    await expect(sheetRings(house).locator('li')).toHaveText(RING_ROWS);
    await expect(sheetRings(house).getByRole('list')).toBeVisible();
    await expect(sheetRings(house).locator('svg.art')).toHaveAttribute('aria-hidden', 'true');
    // the rows add no tab stop
    await expect(sheetRings(house).locator('[tabindex], button, a')).toHaveCount(0);
    expect(await serious(house), 'the rings’ sheet').toEqual([]);
    await ringsSheet(house).locator('.close').click();
    await expect(sheetRings(house)).toHaveCount(0);
    await expect(tap).toBeFocused();
  });

  test('the tile’s one SVG is bound and not rebuilt, and a light change gives zero mutations in the rings', async ({
    house,
  }) => {
    const rings = ringsTile(house).locator('hp-energy-rings');
    await rings.evaluate(host => {
      (window as unknown as {ringsSvg: Element | null}).ringsSvg = host.shadowRoot!.querySelector('svg');
    });
    await house.setState(GRID_POWER, {state: '4100'});
    await house.setState(GRID_POWER, {state: '4900'});
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['4.9 kW']);
    expect(
      await rings.evaluate(
        host => host.shadowRoot!.querySelector('svg') === (window as unknown as {ringsSvg: Element}).ringsSvg,
      ),
      'the same svg node',
    ).toBe(true);
    await house.mutations.reset();
    await house.setState('light.living_room_1', {attributes: {brightness: 100}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-energy-rings'), 'mutations').toBe(0);
  });

  test('under Larger text the sheet’s rows wrap and are never cut', async ({house}) => {
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    await ringsTile(house).locator('button.tap').click();
    await expect(sheetRings(house).locator('li')).toHaveCount(3);
    for (const row of await sheetRings(house).locator('li').all()) {
      const fits = await row.evaluate(e => e.scrollWidth <= e.clientWidth + 1);
      expect(fits, await row.innerText()).toBe(true);
    }
  });
});

test.describe('on a phone', () => {
  test.beforeEach(() => phoneOnly());

  test('Home’s Water heater tile opens the same sheet over Home, and the tab stays Home', async ({house}) => {
    await house.tab('home');
    await house.root().locator('#hhome [data-opens="energy.water"]').click();
    await expect(pane(house).locator('hp-sheet[open] h2')).toHaveText('Water heater');
    await expect(water(house).locator('.hero .v')).toHaveText('50.0°');
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(water(house)).toHaveCount(0);
  });

  test('the history reads once for the panel: the year of days is asked when the tab first opens, and not at start', async ({
    house,
  }) => {
    await expect.poll(() => powerReads(house)).toBe(2);
    const atStart = await energyReads(house);
    expect(await yearReads(house), 'at start').toBe(0);
    await openTab(house);
    await expect.poll(() => yearReads(house), 'opening Energy').toBe(1);
    expect(await energyReads(house), 'opening Energy').toBe(atStart + 1);
  });

  test('the bar’s chips wrap under the name, and the grid is two columns with the cards full width', async ({
    house,
  }) => {
    await openTab(house);
    const grid = (await house.root().locator(GRID).boundingBox())!;
    const hero = (await itemOf(house, 'energy:now').boundingBox())!;
    const first = (await tileOf(house, 'wh').boundingBox())!;
    const second = (await tileOf(house, 'ev').boundingBox())!;
    expect(hero.width, 'the hero is the full width').toBeGreaterThan(grid.width - 2);
    expect(second.y, 'two tiles side by side').toBeCloseTo(first.y, 0);
    expect(first.width, 'a tile is half').toBeLessThan(grid.width / 2);
  });

  test('the Today tile is the full width with its three short rows, and its sheet closes on Escape back to it', async ({
    house,
  }) => {
    await openTab(house);
    const grid = (await house.root().locator(GRID).boundingBox())!;
    const tile = (await ringsTile(house).boundingBox())!;
    expect(tile.width, 'the tile is the full width').toBeGreaterThan(grid.width - 2);
    await expect(ringsTile(house).locator('hp-energy-rings li .fig')).toHaveText([/^\d+%$/, /^\d+%$/, /^\d+%$/]);
    await expect(ringsTile(house).locator('hp-energy-rings .rows')).toBeVisible();
    const tap = ringsTile(house).locator('button.tap');
    await tap.click();
    await expect(sheetRings(house).locator('li')).toHaveText(RING_ROWS);
    await house.page.keyboard.press('Escape');
    await expect(sheetRings(house)).toHaveCount(0);
    await expect(tap).toBeFocused();
  });
});

test.describe('on a tablet', () => {
  test.beforeEach(() => tabletOnly());

  // The history is one load for the panel (ADR 0028). The legacy panel asks the shared windows at start (its header, the stack and the Home
  // tiles read them), and Energy asks the year of daily power when its page first connects, not at start. Each window is read once for the
  // panel, the meter's 33 days included, however often the tab is opened within the fifteen minutes.
  test('opening the tab asks the year of days once, the shared windows no more, and opening it again nothing', async ({
    house,
  }) => {
    await expect.poll(() => powerReads(house)).toBe(2);
    await expect.poll(() => energyReads(house), 'the shared windows at start').toBeGreaterThanOrEqual(3);
    const atStart = await settledEnergyReads(house);
    // the hourly week and the water heater's day (the two power reads) and the meter's 33 days, once or twice: when the panel's first
    // load runs under the config it has before the house's own arrives, the shell empties the cache with the new one and the meter is
    // read again. It must: the first load's replies are the old generation's and reject as StaleReply. Whether that first load starts
    // before the house's config arrives is the page's timing (#276 moved the idle clock out of the guest's first draw and made it rarer).
    expect([3, 4], 'the shared windows at start').toContain(atStart);
    expect(await yearReads(house), 'at start').toBe(0);
    await house.tab('energy');
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .plot')).toBeVisible();
    await expect.poll(() => yearReads(house), 'opening Energy').toBe(1);
    expect(await energyReads(house), 'opening Energy').toBe(atStart + 1);
    await house.tab('home');
    await house.tab('energy');
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .plot')).toBeVisible();
    expect(await energyReads(house), 'opening Energy again').toBe(atStart + 1);
  });

  test('the chart axis’s texts stay 11 px as the sheet gets wider, in the secondary colour, and follow Larger text', async ({
    house,
  }) => {
    await house.tab('energy');
    await tileOf(house, 'wh').locator('button.tap').click();
    await expect(water(house).locator('.whbox .axis').first()).toBeVisible();
    // the secondary text colour as this card resolves it: a probe painted in it
    const secondary = await water(house).evaluate(card => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--fg2)';
      card.shadowRoot!.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    for (const width of [800, 1024, 1366]) {
      await house.page.setViewportSize({width, height: 900});
      await expect(water(house).locator('.whbox .axis').first()).toBeVisible();
      const cardWidth = (await water(house).locator('svg.whchart').boundingBox())!.width;
      expect(await axisPixels(house), `at a ${Math.round(cardWidth)} px chart`).toBe(11);
    }
    const colour = await water(house)
      .locator('.whbox .axis')
      .first()
      .evaluate(text => getComputedStyle(text).color);
    expect(colour, 'the secondary text colour').toBe(secondary);
    await house
      .root()
      .locator('#app')
      .evaluate(app => app.style.setProperty('--tx', '1.3'));
    expect(await axisPixels(house), 'at Larger text').toBeCloseTo(14.3, 1);
  });

  test('the history is a sheet over the page, not a column in it: the page keeps the tiles', async ({house}) => {
    await house.tab('energy');
    await expect(detail(house)).toHaveCount(0);
    await itemOf(house, 'energy:now').locator(HERO).click();
    await expect(detail(house).getByRole('region', {name: 'Home energy'})).toHaveCount(0);
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(house.root().locator('#pane-energy')).toBeVisible();
    await sheet(house).getByRole('button', {name: 'Close'}).click();
    await expect(detail(house)).toHaveCount(0);
  });
});

// The detail (#240): the test house's recorder answers with made-up smooth curves relative to its clock, so a frozen clock gives the same
// figures at every run. It is the sheet of the hero now, with the range tabs in the sheet's header.
test.describe('the history sheet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: MORNING, frozen: true}});

  const charts = (house: House) => detail(house).locator('.inner > hp-chart .apexcharts-canvas');
  const mainTitle = (house: House) => detail(house).locator('.inner h3').first();

  // the page opens on Today, whose bars and donut the history has
  const openDetail = async (house: House) => {
    await open(house);
    await itemOf(house, 'energy:now').locator(HERO).click();
    await expect(sheet(house)).toBeVisible();
    await expect(charts(house)).toHaveCount(1); // the main chart; the donut is in its own card
    await expect(detail(house).locator('.donutchart .apexcharts-canvas')).toBeVisible();
  };

  // the statistics the panel asked for so far, as the harness saw them
  const asked = async (house: House) => (await house.asked(STATISTICS)).length;

  test('Week, Month and Year redraw the main chart from the loaded slices, and ask the recorder for nothing more', async ({
    house,
  }) => {
    await openDetail(house);
    await expect(mainTitle(house)).toHaveText('Today, hour by hour');
    const before = await asked(house);
    const reads = (await house.reads()).length;
    await rangeTab(house, 'Week').click();
    await expect(mainTitle(house)).toHaveText('Last 7 days, hour by hour');
    await expect(rangeTab(house, 'Week')).toHaveAttribute('aria-selected', 'true');
    await expect(detail(house).locator('.apexcharts-xaxis-label').first()).toBeVisible();
    await rangeTab(house, 'Month').click();
    await expect(mainTitle(house)).toHaveText('Last 30 days, day by day');
    await expect(
      detail(house)
        .locator('.apexcharts-xaxis-label', {hasText: /(Oct|Nov) \d+/})
        .first(),
    ).toBeVisible();
    await rangeTab(house, 'Year').click();
    await expect(mainTitle(house)).toHaveText('Month by month');
    await expect(detail(house).locator('.apexcharts-yaxis-label', {hasText: 'MWh'}).first()).toBeVisible();
    await rangeTab(house, 'Today').click();
    await expect(mainTitle(house)).toHaveText('Today, hour by hour');
    expect(await asked(house), 'statistics requests after four taps').toBe(before);
    expect((await house.reads()).length, 'reads after four taps').toBe(reads);
  });

  test('the page’s one range drives the Sankey: Now shows the live flow, the other ranges the ribbons of their days, and none asks the recorder for anything', async ({
    house,
  }) => {
    await open(house);
    await itemOf(house, 'energy:now').locator(HERO).click();
    await rangeTab(house, 'Day').click();
    await expect(detail(house).locator('.sankeyblock hp-power-flow svg')).toBeVisible();
    const before = await asked(house);
    const note = detail(house).locator('.sankeyblock p');
    // no control of its own: the sheet's only tabs are the header's five
    await expect(sheet(house).getByRole('tab')).toHaveCount(5);
    await expect(detail(house).getByRole('tab')).toHaveCount(0);
    await expect(rangeTab(house, 'Day')).toHaveAttribute('aria-selected', 'true');
    await expect(detail(house).locator('hp-sankey')).toHaveCount(0);
    await expect(note).toHaveText("Live power: the Hilo meter on the left, each device's own sensor on the right.");
    await rangeTab(house, 'Month').click();
    await expect(detail(house).locator('hp-power-flow')).toHaveCount(0);
    const ribbons = detail(house).locator('hp-sankey svg path');
    await expect(ribbons.first()).toBeVisible();
    expect(await ribbons.count(), 'a ribbon for each use and each room').toBeGreaterThan(4);
    await expect(note).toHaveText(/^Last 30 days, [\d,\u202f\u00a0 ]+ kWh in all\.$/);
    await expect(detail(house).locator('hp-sankey text', {hasText: /^Grid$/})).toBeVisible();
    await rangeTab(house, 'Week').click();
    await expect(note).toHaveText(/^Last 7 days, [\d,\u202f\u00a0 ]+ kWh in all\.$/);
    await rangeTab(house, 'Year').click();
    await expect(note).toHaveText(/^Last 365 days, [\d,\u202f\u00a0 ]+ kWh in all\.$/);
    await rangeTab(house, 'Today').click();
    await expect(note).toHaveText(/^Energy since midnight, [\d.]+ kWh so far\.$/);
    await expect(detail(house).locator('hp-sankey svg path').first()).toBeVisible();
    await rangeTab(house, 'Day').click();
    await expect(detail(house).locator('hp-sankey')).toHaveCount(0);
    await expect(detail(house).locator('.sankeyblock hp-power-flow svg')).toBeVisible();
    expect(await asked(house), 'statistics requests after six taps').toBe(before);
  });

  test('the donut’s table reads as literals', async ({house}) => {
    await openDetail(house);
    const rows = detail(house).locator('.donut tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.locator('td:first-child')).toHaveText([
      'Room heating',
      'Water heating',
      'EV charging',
      'Rest of home',
    ]);
    // Today draws today's hours, so the donut is today's (eight hours into the day)
    await expect(detail(house).locator('.donut').locator('xpath=..').locator('p').first()).toHaveText(
      /^Today so far\. Rest of home/,
    );
    await expect(rows.locator('td.r:nth-child(2)')).toHaveText(['70.7 kWh', '17.7 kWh', '17.7 kWh', '0.0 kWh']);
    await expect(rows.locator('td.r:nth-child(3)')).toHaveText(['67%', '17%', '17%', '0%']);
    // the test house's devices (106 kWh of hours) outrun its meter (which reads 0.0 today): the live flow and the uses each say so once
    await expect(detail(house).locator('.histnote')).toHaveText('Devices report more than the meter today.');
    await rangeTab(house, 'Day').click();
    await expect(flow(house).locator('svg text', {hasText: 'Devices report more'})).toHaveCount(1);
    await expect(flow(house).locator('svg text', {hasText: 'than the meter'})).toHaveCount(1);
    await expect(flow(house).locator('svg')).not.toContainText('Rest of home');
    await rangeTab(house, 'Today').click();
    // the Month tab is the 30 days the donut always drew
    await rangeTab(house, 'Month').click();
    await expect(detail(house).locator('.donut').locator('xpath=..').locator('p')).toHaveText(
      /^Last 30 days\. Rest of home/,
    );
    await expect(rows.locator('td.r:nth-child(2)')).toHaveText([
      '4,400.1 kWh',
      '1,100.0 kWh',
      '1,100.0 kWh',
      '0.0 kWh',
    ]);
    await expect(rows.locator('td.r:nth-child(3)')).toHaveText(['67%', '17%', '17%', '0%']);
  });

  // <hp-chart>'s `shape` and its width-gated first draw (ADR 0029): the element is proven by the harness (ADR 0005)
  test('a change of shape draws a new chart instance, and a change of options of the same shape updates the one it has', async ({
    house,
  }) => {
    await openDetail(house);
    const mainChart = detail(house).locator('.inner > hp-chart');
    // tag the instance the element holds (`chart`, private): the same object after an update, another after a new draw
    await mainChart.evaluate(el => {
      const chart = el as unknown as {chart: object; options: object; probe: object};
      chart.probe = chart.chart;
      chart.options = {...chart.options}; // new options, same shape
    });
    await house.page.waitForTimeout(300);
    expect(
      await mainChart.evaluate(
        el => (el as unknown as {chart: object; probe: object}).chart === (el as unknown as {probe: object}).probe,
      ),
      'same shape',
    ).toBe(true);
    await rangeTab(house, 'Week').click(); // the same kind of axis: the instance stays
    await expect(mainTitle(house)).toHaveText('Last 7 days, hour by hour');
    await house.page.waitForTimeout(300);
    expect(
      await mainChart.evaluate(
        el => (el as unknown as {chart: object; probe: object}).chart === (el as unknown as {probe: object}).probe,
      ),
      'same shape, another range',
    ).toBe(true);
    await rangeTab(house, 'Month').click(); // categories: a new instance
    await expect(mainTitle(house)).toHaveText('Last 30 days, day by day');
    await expect
      .poll(
        () =>
          mainChart.evaluate(
            el => (el as unknown as {chart: object; probe: object}).chart !== (el as unknown as {probe: object}).probe,
          ),
        'another shape',
      )
      .toBe(true);
  });

  test('a chart in a hidden place is drawn once the place has a width, and writes no error while it waits', async ({
    house,
  }) => {
    await openDetail(house);
    // a chart of the detail's own kind, put in a hidden box of the detail's root (the context still reaches it), then shown
    await detail(house).evaluate(el => {
      const chart = el.shadowRoot!.querySelector('.donutchart hp-chart') as HTMLElement & {options: object};
      const box = document.createElement('div');
      box.id = 'probe';
      box.hidden = true;
      const probe = Object.assign(document.createElement('hp-chart'), {options: chart.options, height: 190});
      box.append(probe);
      el.shadowRoot!.append(box);
    });
    const probe = detail(house).locator('#probe hp-chart');
    await house.page.waitForTimeout(500);
    await expect(probe.locator('.apexcharts-canvas')).toHaveCount(0);
    await detail(house).evaluate(el => ((el.shadowRoot!.querySelector('#probe') as HTMLElement).hidden = false));
    await expect(probe.locator('.apexcharts-canvas')).toBeVisible();
  });

  test('the sheet has no serious or critical accessibility finding, charts drawn', async ({house}) => {
    await openDetail(house);
    expect(await serious(house)).toEqual([]);
  });
});

test.describe('the history sheet on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test.beforeEach(() => phoneOnly());

  test('Home’s Energy tile opens the history in a sheet over Home, with the range tabs in its header', async ({
    house,
  }) => {
    await house.tab('home');
    await house.root().locator('#hhome [data-opens="energy.detail"]').click();
    const over = pane(house).locator('hp-sheet:has(hp-energy-detail)');
    await expect(over).toHaveAttribute('open', '');
    // the page opens on Today, whose first block is a chart
    await expect(rangeTab(house, 'Today')).toHaveAttribute('aria-selected', 'true');
    await expect(detail(house).locator('.inner > hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(over.locator(':scope > [slot="sub"]')).toContainText('Grid supplying 3.2 kW');
    await rangeTab(house, 'Day').click();
    await expect(detail(house).locator('hp-power-flow svg')).toBeVisible();
    await rangeTab(house, 'Month').click();
    await expect(detail(house).locator('.inner h3').first()).toHaveText('Last 30 days, day by day');
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await over.getByRole('button', {name: 'Close'}).click();
    await expect(detail(house)).toHaveCount(0);
  });
});

// Now and Today are not the same page (#421): Now is the live flow alone, and the hours' bars, which Today draws, start on the clock hour and are
// labelled in round hours, never tilted, at a clock that is twenty minutes past one (the recorder's rows start on the hour, as Home Assistant's do).
test.describe('Now and Today, and the hours’ axis', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T20:20:00-05:00', frozen: true}});

  test('Now draws the live flow and no chart; Today draws the hours, whose labels are round hours and horizontal', async ({
    house,
  }) => {
    await open(house);
    await itemOf(house, 'energy:now').locator(HERO).click();
    await rangeTab(house, 'Day').click();
    await expect(rangeTab(house, 'Day')).toHaveAttribute('aria-selected', 'true');
    await expect(flow(house).locator('svg')).toBeVisible();
    await expect(detail(house).locator('hp-chart, .donut')).toHaveCount(0);
    await expect(detail(house).locator('.inner h3')).toHaveText(['Where the power goes']);

    await rangeTab(house, 'Today').click();
    await expect(detail(house).locator('.inner > hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(detail(house).locator('hp-power-flow')).toHaveCount(0);
    const labels = detail(house).locator('.mainblock .apexcharts-xaxis-label tspan');
    await expect(labels.first()).toBeVisible();
    const texts = (await labels.allTextContents()).filter(text => text !== '');
    expect(texts.length, 'a few labels').toBeGreaterThan(2);
    for (const text of texts) expect(text, 'a round hour').toMatch(/^(12|[1-9]|1[01]) (am|pm)$/);
    // a tilted label is one that did not fit: none is rotated
    const tilted = detail(house).locator('.mainblock .apexcharts-xaxis-label[transform*="rotate"]');
    await expect(tilted).toHaveCount(0);
  });
});

// The bare house has no meter and no recorded history: the page has no item (a house without the subject's devices draws no empty one), and the history's sheet, which Home's Energy tile opens on
// a phone, says each chart card's one sentence once, with no axes, donut or tiles of 0 kWh (#385).
test.describe('the bare house, with no history yet', () => {
  test.use({houseOpts: {house: 'bare'}});

  const NO_HISTORY = 'No history yet. It fills in as Home Assistant records the next hour.';

  test('the page is the bar and no item, on every shape', async ({house}) => {
    await open(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Energy'})).toBeVisible();
    await expect(bar(house).locator('.chiprow .chip')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual([]);
  });

  test('the main chart and the donut are each a title and the one sentence, on every range', async ({house}) => {
    phoneOnly();
    await house.tab('home');
    await house.root().locator('#hhome [data-opens="energy.detail"]').click();
    await expect(sheet(house)).toBeVisible();
    const cards = detail(house).locator('.inner');
    // Now is the live flow alone, which has no reading from the grid, so the Sankey says that and the history's cards are not there
    await rangeTab(house, 'Day').click();
    await expect(cards.locator('h3')).toHaveText(['Where the power goes']);
    await expect(detail(house).locator('.sankey p.loading')).toHaveText('No reading');
    await expect(cards.locator('p.loading', {hasText: NO_HISTORY})).toHaveCount(0);
    // the four others say the one sentence
    const TITLES = {
      Today: 'Today, hour by hour',
      Week: 'Last 7 days, hour by hour',
      Month: 'Last 30 days, day by day',
      Year: 'Month by month',
    } as const;
    for (const range of ['Today', 'Week', 'Month', 'Year'] as const) {
      await rangeTab(house, range).click();
      await expect(cards.locator('p.loading', {hasText: NO_HISTORY})).toHaveCount(3);
      await expect(cards.locator('h3')).toHaveText([TITLES[range], 'Where the power goes', 'Where it went']);
    }
    // nothing of what an empty chart drew: no chart (axes), no donut's table, no tile, no legend
    await expect(detail(house).locator('hp-chart')).toHaveCount(0);
    await expect(detail(house).locator('.donut, .tile, .legend')).toHaveCount(0);
  });
});

// The Hilo card of a house whose rate sensor reads nothing says "No reading" in the line's style, with no unit, where the rate and the tiles would be a dash and a unit (#418).
test.describe('the Hilo card with no reading', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('the tile and the card’s rate and three tiles say "No reading", and the rate comes back with a reading', async ({
    house,
  }) => {
    await house.setState(HILO_RATE, {state: 'unavailable'});
    await open(house);
    // a house with Hilo and nothing else has the Grid tile alone
    expect(await itemKeys(house)).toEqual(['energy:grid']);
    const grid = itemOf(house, 'energy:grid').locator('hp-device-tile');
    await expect(grid.locator('.state')).toHaveText('No reading');
    await grid.locator('button.tap').click();
    await expect(hilo(house).locator('.hero .na')).toHaveText('No reading');
    await expect(hilo(house).locator('.hero .v')).toHaveCount(0);
    await expect(hilo(house).locator('.tile .na')).toHaveText(['No reading', 'No reading', 'No reading']);
    await addHilo(house);
    await expect(hilo(house).locator('.hero .v')).toHaveText('7.32¢/kWh');
    await expect(hilo(house).locator('.hero .na')).toHaveCount(0);
  });
});

// A tile of Home whose sensor reads nothing says "No reading" in the line's style, never a dash as its big figure (#385).
test.describe('Home’s tiles with no reading', () => {
  test.use({houseOpts: {house: 'bare', cfg: {entities: {grid_power: 'sensor.house_power'}}}});

  test('the Energy tile says "No reading" in its line style, and the big figure comes back with a reading', async ({
    house,
  }) => {
    await house.tab('home');
    const energy = house.root().locator('#hhome hp-glance-tile[data-key="energy"] hp-device-tile');
    await expect(energy.locator('.line')).toHaveText(/^No reading/);
    await expect(energy.locator('.state .now')).toHaveText('');
    await house.setState('sensor.house_power', {state: '850', attributes: {unit_of_measurement: 'W'}});
    await expect(energy.locator('.state .now')).not.toHaveText('');
  });
});

// A meter that reads nothing is still the house's meter: the page keeps its hero, its chart, its flow and the rest of the home, which say "No reading" in the line's style, never a dash as the big figure.
test.describe('a meter that reads nothing', () => {
  test.use({houseOpts: {house: 'bare', cfg: {entities: {grid_power: 'sensor.house_power'}}}});

  test('the hero says "No reading", the bar has no power chip, and a reading brings the figure back', async ({
    house,
  }) => {
    await house.setState('sensor.house_power', {state: 'unavailable'});
    await open(house);
    expect(await itemKeys(house)).toEqual([
      'energy:now',
      'energy:today',
      'energy:flow',
      'energy:load:rest',
      'energy:alwayson',
    ]);
    await expect(bar(house).locator('.chiprow .chip')).toHaveCount(0);
    await expect(itemOf(house, 'energy:now').locator(HERO)).toHaveAccessibleName(/^Right now, No reading/);
    await expect(tileOf(house, 'rest').locator('.state')).toHaveText('No reading');
    await house.setState('sensor.house_power', {state: '850', attributes: {unit_of_measurement: 'W'}});
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['850 W']);
    await expect(itemOf(house, 'energy:now').locator(HERO)).toHaveAccessibleName(/^Right now, 850 W/);
    await expect(tileOf(house, 'rest').locator('.state')).toHaveText('850 W');
  });
});

// The water heater's tile says "No reading" in the line's style when its sensor reads nothing, never a dash as the big figure (#396).
test.describe('the water heater’s tile with no reading', () => {
  test.use({houseOpts: {house: 'bare', cfg: {entities: {water_heater_temperature: 'sensor.tank_temperature'}}}});

  test('says "No reading" in its figure, and the tank comes back with a reading', async ({house}) => {
    await house.setState('sensor.tank_temperature', {state: 'unavailable'});
    await open(house);
    const tile = tileOf(house, 'wh');
    await expect(tile.locator('.state')).toHaveText('No reading');
    await expect(tile.locator('.kind')).toHaveText('Idle');
    await house.setState('sensor.tank_temperature', {state: '48.5', attributes: {unit_of_measurement: '°C'}});
    await expect(tile.locator('.kind')).toHaveText('48.5° · Idle');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

  test('the bar, the chart card’s chips and the tiles read in French', async ({house}) => {
    await open(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Énergie'})).toBeVisible();
    await expect(bar(house).locator('.chiprow .chip')).toHaveText(['3,2 kW']);
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .ch-rng')).toHaveText([
      'Jour',
      "Aujourd'hui",
      'Semaine',
      'Mois',
    ]);
    await expect(itemOf(house, 'energy:today').locator(CARD)).toHaveAccessibleName(
      /^Énergie utilisée, .+ kWh, depuis minuit/,
    );
    await expect(itemOf(house, 'energy:now').locator(HERO)).toHaveAccessibleName(
      'En ce moment, 3,2 kW, Puissance de la maison, Réseau 3,2 kW, Chauffage 2,4 kW',
    );
    await expect(tileOf(house, 'wh').locator('.name')).toHaveText('Chauffe-eau');
    await expect(tileOf(house, 'wh').locator('.kind')).toHaveText('50,0° · Au repos');
    await expect(tileOf(house, 'heat').locator('.kind')).toHaveText('2 sur 4 pièces en marche');
  });

  test('the Today tile and the rings’ rows read in French, with the comma decimal', async ({house}) => {
    await open(house);
    const tap = ringsTile(house).locator('button.tap');
    await expect(tap).toHaveAccessibleName(
      /^Aujourd’hui, Chauffage des pièces \d+\s%, Chauffe-eau \d+\s%, Recharge VÉ \d+\s%$/,
    );
    await tap.click();
    await expect(ringsSheet(house).locator('h2')).toHaveText('Aujourd’hui');
    await expect(sheetRings(house).locator('li')).toHaveText([
      /^\s*Chauffage des pièces · \d+(,\d)? kWh\s*\d+\u202f% d’une journée type \(\d+,\d kWh\)\s*$/,
      /^\s*Chauffe-eau · \d+(,\d)? kWh\s*\d+\u202f% d’une journée type \(\d+,\d kWh\)\s*$/,
      /^\s*Recharge VÉ · \d+(,\d)? kWh\s*\d+\u202f% d’une journée de recharge type \(\d+,\d kWh\)\s*$/,
    ]);
  });

  // French says Jour and Aujourd'hui, short enough that the five fit a phone's width: none is hidden past the pill's edge
  test('the five range tabs of the sheet are French and all fit on the screen, and the last one can be chosen', async ({
    house,
  }) => {
    await open(house);
    await itemOf(house, 'energy:now').locator(HERO).click();
    const tabs = sheet(house).locator('hp-range-tabs');
    await expect(tabs.getByRole('tab')).toHaveText(['Jour', "Aujourd'hui", 'Semaine', 'Mois', 'Année']);
    const pill = (await tabs.getByRole('tablist').boundingBox())!;
    const last = (await tabs.getByRole('tab', {name: 'Année'}).boundingBox())!;
    expect(last.x + last.width, 'the last tab ends inside the pill').toBeLessThanOrEqual(pill.x + pill.width + 0.5);
    expect(pill.x + pill.width, 'the pill ends inside the screen').toBeLessThanOrEqual(
      house.page.viewportSize()!.width,
    );
    await tabs.getByRole('tab', {name: 'Année'}).click();
    await expect(tabs.getByRole('tab', {name: 'Année'})).toHaveAttribute('aria-selected', 'true');
    await expect(detail(house).locator('.inner h3').first()).toHaveText('Mois par mois');
  });
});

// Material keeps the look it had: the same tiles and cards, drawn as tonal containers
test.describe('under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

  test('the page draws and a tap opens the history sheet', async ({house}) => {
    await open(house);
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Energy'})).toBeVisible();
    await itemOf(house, 'energy:today').locator(CARD).click();
    await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect(await serious(house)).toEqual([]);
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `energy`
test.describe('arranging the page', () => {
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const saved = (house: House) =>
    (
      saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
    ).layouts.energy[test.info().project.name.startsWith('phone') ? 'phone' : 'tablet'].items.map(i => i.key);

  test('an admin moves the hero a place later, and the layout is saved under energy', async ({house}) => {
    await open(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    // the item's menu, in the overlay of controls over the grid (a drag would need the tiles in view, which a phone's first screen does not have)
    const box = house.root().locator('hp-item-controls .box[data-key="energy:now"]');
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => saves(house).length).toBeGreaterThan(0);
    expect(saves(house)[0].key).toBe('home_panel');
    expect(saved(house)).toEqual(['energy:rings', 'energy:now', ...ORDER.slice(2)]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await itemKeys(house)).toEqual(saved(house));
  });
});

// today's hours as stacked bars by load, a load's kWh or cost today under its figure, and Always on (docs/energy-display-ideas-reddit-2026-12-02.md, "Decided")
test.describe("today's bars and costs", () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('Today draws 24 columns in the loads’ colours over five hour words, and another range the curve', async ({
    house,
  }) => {
    await open(house);
    const card = itemOf(house, 'energy:today').locator('hp-chart-card');
    await expect(card.locator('.col')).toHaveCount(24);
    await expect(card.locator('.col:not(.empty)').first()).toBeVisible();
    await expect(card.locator('.axis span')).toHaveText(['12 am', '6 am', '12 pm', '6 pm', '12 am']);
    // the house has no tariff: no block line, no cost, each load's kWh alone
    await expect(card.locator('.meter')).toHaveCount(0);
    await expect(tileOf(house, 'heat').locator('.line')).toHaveText(/^[\d.]+ kWh today$/);
    await expect(itemOf(house, 'energy:alwayson').locator('hp-device-tile .name')).toHaveText('Always on');
    await card.locator('.ch-rng', {hasText: 'Week'}).click();
    await expect(card.locator('.col')).toHaveCount(0);
  });

  test.describe('with a two-block tariff', () => {
    test.use({
      houseOpts: {
        cfg: {...FULL_CFG, review: {tariff: {price: 0.1057, first_kwh_per_day: 40, first_price: 0.0691}}},
        time: AFTERNOON,
        frozen: true,
      },
    });

    test('the card says the day’s cost and the block’s line, and each load its cost', async ({house}) => {
      await open(house);
      const card = itemOf(house, 'energy:today').locator('hp-chart-card');
      await expect(card.locator('.meter-words')).toHaveText(/(of 40 kWh at the lower price today|used up at)/);
      await expect(card.locator('.meter-words .aside')).toHaveText(/¢\/kWh (now|until midnight)$/);
      await expect(card.locator('button.tap')).toHaveAccessibleName(/since midnight · \$[\d.]+/);
      await expect(tileOf(house, 'ev').locator('.line')).toHaveText(/^\$[\d.]+ today · [\d.]+ kWh$/);
      expect(await serious(house)).toEqual([]);
    });
  });
});

// Spec 37's anomaly notes: a line on a load's tile and at the top of its sheet when yesterday stood out from the load's own thirty days. The test house's smooth curves
// produce none; the harness bends one day of a sensor's daily statistics (`bend`) to make one.
const NOTE = '.tnote';
const WATER_MORE = /^Used \d+(\.\d)? kWh more than usual yesterday\.$/;

test.describe('anomaly notes, on both shapes', () => {
  // before noon, so the recorder's last daily row is today's and the one before it yesterday's (see MORNING)
  test.use({houseOpts: {cfg: FULL_CFG, time: MORNING, bend: {id: WATER_POWER, daysAgo: 1, factor: 4}}});

  test.beforeEach(async ({house}) => {
    await open(house);
  });

  test('the water heater’s tile says it used more than usual yesterday, and so does its sheet; nothing is a live region or a tab stop', async ({
    house,
  }) => {
    await expect(tileOf(house, 'wh').locator(NOTE)).toHaveText(WATER_MORE);
    await expect(tileOf(house, 'wh').locator('button.tap')).toHaveAttribute(
      'aria-label',
      /Used \d+(\.\d)? kWh more than usual yesterday\.$/,
    );
    await expect(tileOf(house, 'ev').locator(NOTE)).toHaveCount(0);
    await tileOf(house, 'wh').locator('button.tap').click();
    const note = water(house).locator('hp-note.wnote');
    await expect(note).toHaveText(WATER_MORE);
    await expect(note.locator('[aria-live], [tabindex], button')).toHaveCount(0);
    await expect(note.locator('.mark')).toHaveCount(1);
    expect(await serious(house)).toEqual([]);
  });
});

// the four rooms' power sensors of the test house, every one bent yesterday: the room heating at four times its usual day
const ROOM_POWERS = ['living_room', 'office', 'bedroom', 'garage'].map(room => `sensor.${room}_power`);
const HEATING_MORE = /^Heating used \d+(\.\d)? kWh more than usual yesterday, for a day this cold\.$/;
const OUTDOOR = 'sensor.springfield_temperature';
// the reads of the outdoor temperature's daily means, the weather heating is judged against
const outdoorReads = async (house: House) =>
  (await house.asked(STATISTICS)).filter(m => m.period === 'day' && (m.statistic_ids as string[]).includes(OUTDOOR))
    .length;

test.describe('the heating’s anomaly note, on both shapes', () => {
  test.use({
    houseOpts: {cfg: FULL_CFG, time: MORNING, bend: ROOM_POWERS.map(id => ({id, daysAgo: 1, factor: 4}))},
  });

  test.beforeEach(async ({house}) => {
    await open(house);
  });

  test('the room heating’s tile and sheet say it, and the history sheet opens with it; the outdoor temperature was read once', async ({
    house,
  }) => {
    await expect(tileOf(house, 'heat').locator(NOTE)).toHaveText(HEATING_MORE);
    await expect(tileOf(house, 'wh').locator(NOTE)).toHaveCount(0);
    expect(await outdoorReads(house)).toBe(1);
    await tileOf(house, 'heat').locator('button.tap').click();
    await expect(loadSheet(house).locator('hp-note.lnote')).toHaveText(HEATING_MORE);
    expect(await serious(house)).toEqual([]);
    await sheet(house).locator('.close').click();
    await expect(sheet(house)).toHaveCount(0);
    await itemOf(house, 'energy:now').locator(HERO).click();
    await expect(detail(house).locator('hp-note.dnote')).toHaveText([HEATING_MORE]);
  });
});

test.describe('anomaly notes turned off', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, anomaly_notes: false},
      time: MORNING,
      bend: [{id: WATER_POWER, daysAgo: 1, factor: 4}, ...ROOM_POWERS.map(id => ({id, daysAgo: 1, factor: 4}))],
    },
  });

  test('`anomaly_notes: false`: no line on a tile or in a sheet, and the outdoor temperature is not read', async ({
    house,
  }) => {
    await open(house);
    await expect(tileOf(house, 'wh').locator('.state')).toBeVisible();
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .plot')).toBeVisible();
    await expect(page(house).locator(`hp-device-tile ${NOTE}`)).toHaveCount(0);
    expect(await outdoorReads(house)).toBe(0);
    await tileOf(house, 'heat').locator('button.tap').click();
    await expect(loadSheet(house).locator('.inner h3')).toBeVisible();
    await expect(loadSheet(house).locator('hp-note')).toHaveCount(0);
  });
});

test.describe('anomaly notes on a usual day', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('the test house’s curves give no note, on the tiles or in the water heater’s sheet', async ({house}) => {
    await open(house);
    await expect(tileOf(house, 'wh').locator('.state')).toBeVisible();
    await expect(itemOf(house, 'energy:today').locator('hp-chart-card .plot')).toBeVisible();
    await expect(page(house).locator(`hp-device-tile ${NOTE}`)).toHaveCount(0);
    await tileOf(house, 'wh').locator('button.tap').click();
    await expect(water(house).locator('.whline')).toBeVisible();
    await expect(water(house).locator('hp-note')).toHaveCount(0);
  });
});

// The rings' states (spec 38, Rings 5): today's heating bent past its typical day, the recorder empty, a house with no charger and one with none of the three, and Reduce Motion.
const ROOM_POWERS_TODAY = ['living_room', 'office', 'bedroom', 'garage'].map(room => ({
  id: `sensor.${room}_power`,
  daysAgo: 0,
  factor: 4,
}));
const lapsOf = (house: House, key: string, lap: 'first' | 'second') =>
  ringsTile(house).locator(`hp-energy-rings g[data-key="${key}"] circle.lap.${lap}`);

test.describe('the energy rings past a typical day, on both shapes', () => {
  // before noon, so the recorder's last daily row is today's (see MORNING)
  test.use({houseOpts: {cfg: FULL_CFG, time: MORNING, bend: ROOM_POWERS_TODAY}});

  test('the heating ring laps itself and its row says the real percentage; the others draw one lap', async ({
    house,
  }) => {
    await open(house);
    await expect(lapsOf(house, 'heat', 'second')).toHaveCount(1);
    await expect(lapsOf(house, 'wh', 'second')).toHaveCount(0);
    await expect(lapsOf(house, 'ev', 'second')).toHaveCount(0);
    await expect(lapsOf(house, 'wh', 'first')).toHaveCount(1);
    const name = await ringsTile(house).locator('button.tap').getAttribute('aria-label');
    const heating = Number(/Room heating (\d+)%/.exec(name ?? '')?.[1]);
    expect(heating, name ?? '').toBeGreaterThan(100);
    await ringsTile(house).locator('button.tap').click();
    await expect(sheetRings(house).locator('li').first()).toHaveText(new RegExp(`${heating}% of a typical day`));
    // the second lap reads apart from the first: the use's colour mixed toward the lap ink
    const strokes = await sheetRings(house).evaluate(host =>
      ['first', 'second'].map(
        lap => getComputedStyle(host.shadowRoot!.querySelector(`g[data-key="heat"] circle.lap.${lap}`)!).stroke,
      ),
    );
    expect(strokes[1]).not.toBe(strokes[0]);
  });

  test('under Reduce Motion the laps do not sweep', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    await open(house);
    await expect(lapsOf(house, 'heat', 'second')).toHaveCount(1);
    const durations = await ringsTile(house)
      .locator('hp-energy-rings circle.lap')
      .evaluateAll(laps => laps.map(lap => getComputedStyle(lap).transitionDuration));
    expect(new Set(durations)).toEqual(new Set(['0s']));
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    expect(
      await lapsOf(house, 'heat', 'first').evaluate(lap => getComputedStyle(lap).transitionDuration),
      'the sweep otherwise',
    ).toBe('0.6s');
  });
});

test.describe('the energy rings with the recorder empty, on both shapes', () => {
  test('three tracks, no lap, and the rows say when a typical day is known', async ({house}) => {
    await house.page.evaluate(() => window.house.emptyStatistics(true));
    await open(house);
    await expect(ringsTile(house).locator('hp-energy-rings circle.track')).toHaveCount(3);
    await expect(ringsTile(house).locator('hp-energy-rings li')).toHaveCount(3);
    await expect(ringsTile(house).locator('hp-energy-rings circle.lap')).toHaveCount(0);
    await expect(ringsTile(house).locator('button.tap')).toHaveAccessibleName(
      'Today, Room heating 0 kWh, Water heating 0 kWh, EV charging 0 kWh',
    );
    await ringsTile(house).locator('button.tap').click();
    await expect(sheetRings(house).locator('li .line')).toHaveText([
      'typical day known after 7 days',
      'typical day known after 7 days',
      'typical charging day known after 3 charges',
    ]);
    await expect(sheetRings(house).locator('li .kwh')).toHaveText(['0 kWh', '0 kWh', '0 kWh']);
  });
});

test.describe('a house with no charger, on both shapes', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, ev_charger_power: null}}}});

  test('two rings and two rows', async ({house}) => {
    await open(house);
    await expect(ringsTile(house).locator('hp-energy-rings li')).toHaveCount(2);
    await expect(ringsTile(house).locator('hp-energy-rings circle.track')).toHaveCount(2);
    await expect(ringsTile(house).locator('button.tap')).toHaveAccessibleName(
      /^Today, Room heating \d+%, Water heating \d+%$/,
    );
  });
});

test.describe('a house with none of the three, on both shapes', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, ev_charger_power: null, water_heater_power: null}, rooms: []},
    },
  });

  test('no Today tile and no rings', async ({house}) => {
    await open(house);
    await expect(itemOf(house, 'energy:now')).toBeVisible();
    expect(await itemKeys(house)).not.toContain('energy:rings');
    await expect(house.root().locator('hp-energy-rings')).toHaveCount(0);
  });
});
