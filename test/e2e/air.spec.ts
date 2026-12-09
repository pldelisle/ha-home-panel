// The Air dashboard (spec 44, Dashboards 9; spec 18 for what it shows): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid of `<hp-air-item>`s: the purifier's room card with its mode and fan, the
// outside air's card and the station's pollen; the purifier's readings are not on the page but in its card's sheet (#1103). A tap on a tile or a card opens its sheet, which `<hp-air-pane>` draws: the room's (its seven readings as tiles, the
// chart of the one chosen, then the purifier's controls), a reading's history (from the library's reading tile or the detail),
// the outside air's (the two outdoor charts, then the station's words and the pollen), and the detail of every room that Home's tile opens. The test house has one purifier in the office (Automagic at 40 %, PM2.5 moderate, Mila's index 68)
// and the outdoor station (US AQI 42, AQHI 2, pollen reported).
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, tabletOnly, type House} from './fixtures';
import {FULL_CFG, KEEP_ENGLISH_NAMES} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});

// the page: the bar over the grid of items; the sheets are `<hp-air-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-air hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-air hp-air-pane');
const GRID = '#hdash-air';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > hp-air-item`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`hp-air-item[data-key="${key}"]`);
const FAN = 'fan.office_purifier';
const ROOM = `air:room:${FAN}`;
const metric = (name: string) => `air:metric:${FAN}:${name}`;
// the sheets and what is in them
const detailSheet = (house: House) => pane(house).locator(':scope > hp-sheet');
const history = (house: House) => pane(house).locator('hp-air-history');
const outside = (house: House) => pane(house).locator('hp-air-outside');
const room = (house: House) => detailSheet(house).locator('hp-air-room');
const controlsOf = (house: House) => history(house).locator('hp-air-controls');
// the room card's own controls, in its tile
const tileControls = (house: House) => itemOf(house, ROOM).locator('hp-air-controls');
const tileHost = (house: House, key: string) => itemOf(house, key).locator('hp-device-tile');
const tap = (house: House, key: string) => tileHost(house, key).locator('button.tap');
const card = (house: House) => itemOf(house, 'air:outside').locator('hp-chart-card');
const STATISTICS = 'recorder/statistics_during_period';
const calls = (house: House, prefix: string) => house.calls.filter(c => c.startsWith(prefix));
const PRESET = /^fan\.set_preset_mode \{"entity_id":"fan\.office_purifier","preset_mode":"Manual"\}$/;

// the statistics requests that name a sensor: a tile's history (the room's reading, and the station's PM2.5 for that one) and the outdoor chart's (the index)
const asked = async (house: House, sensor: string) =>
  (await house.asked(STATISTICS)).filter(m => (m.statistic_ids as string[]).includes(sensor));
const periods = async (house: House, sensor: string) => (await asked(house, sensor)).map(m => m.period);

// Air is under More on a phone
const openTab = async (house: House) => {
  if (test.info().project.name.startsWith('phone')) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="air"] button').click();
    await expect(house.root().locator('#pane-air')).toBeVisible();
  } else await house.tab('air');
};

const ORDER = [ROOM, 'air:outside', 'air:pollen:trees', 'air:pollen:grass', 'air:pollen:weeds', 'air:pollen:mold'];
// the room's sheet: its readings, each a toggle that charts it
const readingsOf = (house: House) => history(house).locator('.aqt');
const reading = (house: House, label: string) =>
  readingsOf(house).locator('button.tile', {has: house.page.locator('.k', {hasText: new RegExp(`^${label}$`)})});

// what each kind of tile or card opens, and the first thing its sheet shows: a chart
const SHEETS = [
  {key: ROOM, sheet: history, heading: 'Office', first: 'PM2.5, last 24 hours', tap: 'button.tap'},
  {key: 'air:outside', sheet: outside, heading: 'Outside', first: 'Outdoor air, last 24 hours', tap: 'button.tap'},
  {key: 'air:pollen:trees', sheet: outside, heading: 'Outside', first: 'Outdoor air, last 24 hours', tap: 'button.tap'},
] as const;

const closeSheet = async (house: House, sheet: ReturnType<typeof history>) => {
  await sheet.locator('hp-sheet .close').click();
  await expect(sheet).toHaveCount(0);
};

test.describe('the page, on a tablet', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.tab('air');
  });

  test('the bar, with its chips, and the items in the default order; no range, no list and no inline detail', async ({
    house,
  }) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Air'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house)).toContainText('1 purifier · Moderate · Office: PM2.5 20');
    await expect(bar(house).locator('.chip').filter({hasText: 'Moderate'})).toHaveText('Moderate');
    await expect(bar(house).locator('.chip').filter({hasText: 'Outside'})).toHaveText('Outside good');
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(pane(house).locator('hp-air-detail')).toHaveCount(0);
    await expect(pane(house).locator('hp-sheet')).toHaveCount(0);
  });

  test('the tiles say what the card and the detail said: the room’s level and reason, the station and the pollen; the readings are the room sheet’s', async ({
    house,
  }) => {
    const head = tileHost(house, ROOM);
    await expect(head.locator('.name')).toHaveText('Office');
    await expect(head.locator('.kind')).toHaveText('PM2.5 moderate · 21.4°');
    await expect(head.locator('.state')).toHaveText('Moderate');
    await expect(head).toHaveAttribute('tone', 'warn');
    await expect(head).toHaveAttribute('active', '');
    await expect(tap(house, ROOM)).toHaveAccessibleName('Office, Moderate');
    await expect(page(house).locator(`hp-air-item[data-key^="air:metric:"]`)).toHaveCount(0);
    await expect(card(house).locator('button.tap')).toHaveAccessibleName(
      /^Outside, 42 AQI, Good · AQHI 2 · PM2\.5 9\.0 µg\/m³ · station 6 km away/,
    );
    const pollen = (kind: string) => tileHost(house, `air:pollen:${kind}`);
    await expect(pollen('trees').locator('button.tap')).toHaveAccessibleName('Trees pollen, Low');
    await expect(pollen('grass').locator('button.tap')).toHaveAccessibleName('Grass pollen, None');
    await expect(pollen('weeds').locator('.name')).toHaveText('Weeds pollen');
    await expect(pollen('mold').locator('.state')).toHaveText('None');
  });

  test('the room card has the Automagic or Manual choice on the tile, and what Automagic is doing is the sheet’s', async ({
    house,
  }) => {
    await expect(tileControls(house).getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
    await expect(tileControls(house).getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'false');
    await expect(tileControls(house).locator('hp-stepper')).toHaveCount(0);
    await expect(tileControls(house).locator('.hint')).toBeHidden();
  });

  test('a tap on Manual sends fan.set_preset_mode and shows the stepper at once, at the fan’s speed; a tap on the tile’s choice opens no sheet', async ({
    house,
  }) => {
    await tileControls(house).getByRole('radio', {name: 'Manual'}).click();
    await expectCall(house, PRESET);
    await expect(tileControls(house).getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    await expect(tileControls(house).locator('hp-stepper .sv b')).toHaveText('40%');
    await expect(history(house)).toHaveCount(0);
  });

  // the radio group's keys (<hp-seg>, #247): one tab stop on the chosen option, and an arrow moves the choice and the focus together
  test('the arrow keys move the mode group: Right chooses Manual and sends the call, Left goes back, and only the chosen option is a tab stop', async ({
    house,
  }) => {
    const automagic = tileControls(house).getByRole('radio', {name: 'Automagic'});
    const manual = tileControls(house).getByRole('radio', {name: 'Manual'});
    await expect(automagic).toHaveAttribute('tabindex', '0');
    await expect(manual).toHaveAttribute('tabindex', '-1');
    await automagic.focus();
    await house.page.keyboard.press('ArrowRight');
    await expectCall(house, PRESET);
    await expect(manual).toHaveAttribute('aria-checked', 'true');
    await expect(manual).toBeFocused();
    await house.page.keyboard.press('ArrowLeft');
    await expect(automagic).toHaveAttribute('aria-checked', 'true');
    await expect(automagic).toBeFocused();
    await expect.poll(() => calls(house, 'fan.set_preset_mode').length, 'one call for each key').toBe(2);
  });

  test('three quick taps on + show each speed at once and send one fan.set_percentage, at the last speed', async ({
    house,
  }) => {
    await tileControls(house).getByRole('radio', {name: 'Manual'}).click();
    const up = tileControls(house).getByRole('button', {name: 'Faster'});
    for (let i = 0; i < 3; i++) await up.click();
    await expect(tileControls(house).locator('hp-stepper .sv b')).toHaveText('70%');
    await expectCall(house, /^fan\.set_percentage \{"entity_id":"fan\.office_purifier","percentage":70\}$/);
    expect(calls(house, 'fan.set_percentage'), 'one call for the burst').toHaveLength(1);
  });

  // the controls cancel their waiting send in disconnectedCallback and release the speed they held: a fresh tap starts a fresh wait
  test('a speed tap whose tile leaves the document within the wait sends nothing, even when the panel comes back', async ({
    house,
  }) => {
    await tileControls(house).getByRole('radio', {name: 'Manual'}).click();
    await tileControls(house).getByRole('button', {name: 'Faster'}).click();
    await house.page.evaluate(() => {
      const p = (window as unknown as {panel: HTMLElement}).panel;
      const next = p.nextSibling;
      p.remove();
      document.body.insertBefore(p, next);
    });
    await house.page.waitForTimeout(900);
    expect(calls(house, 'fan.set_percentage')).toEqual([]);
  });

  test('the stepper stops at ten and at a hundred: − is disabled at 10 and + at 100', async ({house}) => {
    const down = tileControls(house).getByRole('button', {name: 'Slower'});
    const up = tileControls(house).getByRole('button', {name: 'Faster'});
    await house.setState(FAN, {attributes: {preset_mode: 'Manual', percentage: 10}});
    await expect(tileControls(house).locator('hp-stepper .sv b')).toHaveText('10%');
    await expect(down).toBeDisabled();
    await expect(up).toBeEnabled();
    await house.setState(FAN, {attributes: {preset_mode: 'Manual', percentage: 100}});
    await expect(tileControls(house).locator('hp-stepper .sv b')).toHaveText('100%');
    await expect(up).toBeDisabled();
    await expect(down).toBeEnabled();
  });

  test('a purifier that is off the air says so on its card, and has no control', async ({house}) => {
    await house.setState(FAN, {state: 'unavailable'});
    await expect(tileControls(house).locator('[role="radio"]')).toHaveCount(0);
    await expect(tileControls(house).locator('p.muted')).toHaveText(
      "The purifier is offline, so it can't be adjusted right now.",
    );
  });

  // every tile and card opens a sheet that leads with a chart: a reading's is the history, the room's the history of its worst reading, the outside air's the two outdoor charts
  test('a tap on each kind of item opens its sheet, and every sheet opens on a chart', async ({house}) => {
    for (const {key, sheet, heading, first} of SHEETS) {
      await itemOf(house, key).locator('button.tap').click();
      await expect(sheet(house).locator('hp-sheet')).toHaveAttribute('open', '');
      await expect(sheet(house).locator('hp-sheet h2')).toHaveText(heading);
      const block = sheet(house).locator('.inner').first();
      await expect(block.locator('h3').first()).toHaveText(first);
      await expect(block.locator('hp-chart .apexcharts-canvas').first()).toBeVisible();
      await closeSheet(house, sheet(house));
    }
  });

  test('the room card’s sheet leads with the chart of its worst reading, then the controls, and sets the purifier from there', async ({
    house,
  }) => {
    await tap(house, ROOM).click();
    const sheet = history(house);
    await expect(sheet.locator('hp-sheet > [slot="sub"]')).toHaveText('PM2.5 moderate · 21.4°');
    // the room's seven readings come first, the one charted pressed
    await expect(readingsOf(house).locator('.tile .k')).toHaveText([
      'PM2.5',
      'CO₂',
      'VOC',
      'CO',
      'PM1',
      'PM10',
      'Humidity',
    ]);
    await expect(readingsOf(house).locator('.tile .v')).toHaveText([
      '20µg/m³',
      '640ppm',
      /µg\/m³$/,
      '1.0ppm',
      '6µg/m³',
      '24µg/m³',
      '38%',
    ]);
    await expect(reading(house, 'PM2.5')).toHaveAttribute('aria-pressed', 'true');
    await expect(reading(house, 'CO₂')).toHaveAttribute('aria-pressed', 'false');
    await expect(sheet.locator('hp-range-tabs [role="tab"]')).toHaveText(['Day', 'Week', 'Month']);
    await expect(sheet.locator('.legend')).toHaveText('OfficeOutside');
    await expect(sheet.locator('hp-chart .apexcharts-canvas')).toBeVisible();
    // the controls are under the chart, with what Automagic is doing
    const [chart, controls] = await Promise.all([
      sheet.locator('hp-chart').boundingBox(),
      controlsOf(house).boundingBox(),
    ]);
    expect(controls!.y, 'the controls are below the chart').toBeGreaterThan(chart!.y + chart!.height);
    await expect(controlsOf(house).locator('.hint')).toContainText('now 40%');
    await controlsOf(house).getByRole('radio', {name: 'Manual'}).click();
    await expectCall(house, PRESET);
    await expect(controlsOf(house).locator('hp-stepper .sv b')).toHaveText('40%');
    // the tile behind shows the same, from the same held value
    await expect(tileControls(house).getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
  });

  test('a reading of the room’s sheet charts that reading in place, with its own range tabs, and the controls stay', async ({
    house,
  }) => {
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await reading(house, 'CO₂').click();
    await expect(reading(house, 'CO₂')).toHaveAttribute('aria-pressed', 'true');
    await expect(reading(house, 'PM2.5')).toHaveAttribute('aria-pressed', 'false');
    await expect(history(house).locator('hp-sheet h2')).toHaveText('Office');
    await expect(history(house).locator('.inner h3').first()).toHaveText('CO₂, last 24 hours');
    await expect(history(house).locator('.inner p').first()).toHaveText('Good is up to 800 ppm, moderate up to 1,200.');
    await expect(controlsOf(house)).toHaveCount(1);
    await expect.poll(async () => (await asked(house, 'sensor.office_purifier_co2')).length).toBe(1);
    await history(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Week'}).click();
    await expect(history(house).locator('.inner h3').first()).toHaveText('CO₂, last 7 days');
    await expect.poll(() => periods(house, 'sensor.office_purifier_co2')).toEqual(['5minute', 'hour']);
    // PM10 has no band Mila rates, and says so
    await reading(house, 'PM10').click();
    await expect(history(house).locator('.inner p').first()).toHaveText('Mila rates no band for this reading.');
    await house.page.keyboard.press('Escape');
    await expect(history(house)).toHaveCount(0);
  });

  test('the PM2.5 history has the outdoor station’s dashed line beside the room’s', async ({house}) => {
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(history(house).locator('.legend')).toHaveText('OfficeOutside');
    await expect(history(house).locator('.inner p').first()).toContainText('The dashed line is the outdoor station.');
  });

  test('the outside sheet has the two outdoor charts first, then the station and its pollen; Week asks the recorder again and the day is the cache', async ({
    house,
  }) => {
    await card(house).locator('button.tap').click();
    const sheet = outside(house);
    await expect(sheet.locator('hp-sheet > [slot="sub"]')).toHaveText('Good');
    await expect(sheet.locator('hp-range-tabs [role="tab"]')).toHaveText(['Day', 'Week', 'Month']);
    await expect(sheet.locator('hp-air-outdoor hp-chart')).toHaveCount(2);
    await expect(sheet.locator('hp-air-outdoor h4')).toHaveText(['AQI (Mila station)', 'AQHI (Environment Canada)']);
    await expect(sheet.locator('hp-air-outdoor section p')).toHaveText([
      'US AQI from the station: good up to 50, moderate up to 100.',
      'The AQHI from Environment Canada, on its 1 to 10 scale.',
    ]);
    await expect(sheet.locator('hp-air-outdoor hp-chart .apexcharts-canvas').first()).toBeVisible();
    // the station's words and the pollen come after the charts
    const station = sheet.locator('hp-air-station');
    await expect(station.locator('h3')).toHaveText('Outside');
    await expect(station.locator('.aqsum')).toContainText('AQI 42 · AQHI 2 · PM2.5 9.0 µg/m³ · station 6 km away');
    await expect(station.locator('.pollen .k')).toHaveText([
      'Trees pollen',
      'Grass pollen',
      'Weeds pollen',
      'Mold pollen',
    ]);
    const [charts, words] = await Promise.all([sheet.locator('hp-air-outdoor').boundingBox(), station.boundingBox()]);
    expect(words!.y, 'the station is below the charts').toBeGreaterThan(charts!.y + charts!.height);
    // the card's curve and the sheet's chart are one read of the day
    expect(await periods(house, 'sensor.outdoor_aqi'), 'the card and the sheet ask once').toEqual(['5minute']);
    await sheet.locator('hp-range-tabs [role="tab"]', {hasText: 'Week'}).click();
    await expect(sheet.locator('hp-air-outdoor').getByRole('heading', {name: 'AQI (Mila station)'})).toBeVisible();
    await expect(sheet.locator('hp-range-tabs [aria-selected="true"]')).toHaveText('Week');
    await expect.poll(() => periods(house, 'sensor.outdoor_aqi')).toEqual(['5minute', 'hour']);
    await expect(sheet.locator('h3').first()).toHaveText('Outdoor air, last 7 days');
    await sheet.locator('hp-range-tabs [role="tab"]', {hasText: 'Day'}).click();
    await expect(sheet.locator('h3').first()).toHaveText('Outdoor air, last 24 hours');
    expect(await periods(house, 'sensor.outdoor_aqi'), 'the day again is the cache').toEqual(['5minute', 'hour']);
    // the panel's one library draws the charts
    expect(house.chunksWith('ApexCharts'), 'the chart library').toHaveLength(1);
  });

  test('the outside card’s curve is asked for once the page shows, and a reading’s history only when the room is opened', async ({
    house,
  }) => {
    await expect(card(house).locator('.plot svg')).toBeVisible();
    expect(await periods(house, 'sensor.outdoor_aqi')).toEqual(['5minute']);
    expect(await asked(house, 'sensor.office_purifier_pm2_5'), 'no card tapped').toHaveLength(0);
    // another page and back is the cache and the ten minutes the card keeps
    await house.tab('home');
    await house.tab('air');
    await expect(card(house).locator('.plot svg')).toBeVisible();
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await periods(house, 'sensor.outdoor_aqi'), 'shown again').toEqual(['5minute']);
  });

  test('Home’s Air tile still shows the Air tab on a tablet, as it did', async ({house}) => {
    await house.tab('home');
    await house.root().locator('hp-glance-tile[data-key="air"] hp-device-tile').click();
    await expect(house.root().locator('#pane-air')).toBeVisible();
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Air'})).toBeVisible();
  });

  test('a thermostat change gives zero mutations in the pane and its items', async ({house}) => {
    await expect(card(house).locator('.plot svg')).toBeVisible();
    await house.mutations.reset();
    await house.setState('climate.living_room', {attributes: {temperature: 23}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-air-pane, hp-air-item, hp-air-controls'), 'mutations').toBe(0);
  });

  test('a reading follows the entity: the room sheet’s tile says the new figure, and the room’s level changes with it', async ({
    house,
  }) => {
    await house.setState('sensor.office_purifier_co2', {state: '1300'});
    await expect(tileHost(house, ROOM).locator('.kind')).toContainText('CO₂ poor');
    await tap(house, ROOM).click();
    await expect(reading(house, 'CO₂').locator('.v')).toHaveText('1,300ppm');
    await expect(reading(house, 'CO₂')).toHaveClass(/\bhi\b/);
  });

  // The bar, the tiles and the cards; the room card's wash is a gradient over a photograph-less glass, which axe cannot read, so only what it can read is asked.
  test('has no serious or critical accessibility finding: the bar, the tiles and the cards, and each sheet', async ({
    house,
  }) => {
    await expect(card(house).locator('.plot svg')).toBeVisible();
    const found = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => v.id);
    expect(await found(), 'the page').toEqual([]);
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect(await found(), 'the room’s sheet').toEqual([]);
    await house.page.keyboard.press('Escape');
    await card(house).locator('button.tap').click();
    await expect(outside(house).locator('hp-chart .apexcharts-canvas').first()).toBeVisible();
    expect(await found(), 'the outside sheet').toEqual([]);
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `air`
test.describe('arranging the page', () => {
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const saved = (house: House) =>
    (
      saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
    ).layouts.air[test.info().project.name.startsWith('phone') ? 'phone' : 'tablet'].items.map(i => i.key);

  test('an admin moves the room’s card a place later, and the layout is saved under air', async ({house}) => {
    await openTab(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    // the item's menu, in the overlay of controls over the grid (a drag would need the tiles in view, which a phone's first screen does not have)
    const box = house.root().locator(`hp-item-controls .box[data-key="${ROOM}"]`);
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => saves(house).length).toBeGreaterThan(0);
    expect(saves(house)[0].key).toBe('home_panel');
    expect(saved(house)).toEqual([ORDER[1], ROOM, ...ORDER.slice(2)]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await itemKeys(house)).toEqual(saved(house));
  });

  test('the library offers the room’s readings under Sensors, with the room named, and Add puts one at the end', async ({
    house,
  }) => {
    await openTab(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    // a reading is not on the page by default, and the library still offers it
    await expect(itemOf(house, metric('voc'))).toHaveCount(0);
    await house.root().getByRole('button', {name: 'Add'}).click();
    const library = house.root().locator('hp-library-sheet');
    await library.getByRole('button', {name: /^Sensors/}).click(); // the long group is folded until it is opened
    await expect(library.locator(`button.arow[data-key="${metric('voc')}"] .at span`)).toHaveText('Office');
    await library.locator(`button.arow[data-key="${metric('voc')}"]`).click();
    await expect(itemOf(house, metric('voc'))).toHaveCount(1);
    expect((await itemKeys(house)).at(-1)).toBe(metric('voc'));
  });
});

test.describe('on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await openTab(house);
  });

  test('the bar with its chips under the name, and the items in the default order', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Air'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').filter({hasText: 'Moderate'})).toHaveText('Moderate');
    await expect(bar(house).locator('.chip').filter({hasText: 'Outside'})).toHaveText('Outside good');
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(pane(house).locator('hp-sheet')).toHaveCount(0);
    // the room's card and the outside card are the full width, the pollen two across
    const left = (key: string) => itemOf(house, key).evaluate(el => Math.round(el.getBoundingClientRect().left));
    const width = (key: string) => itemOf(house, key).evaluate(el => Math.round(el.getBoundingClientRect().width));
    expect(await width(ROOM)).toBe(await width('air:outside'));
    expect(await width('air:pollen:trees')).toBeLessThan((await width(ROOM)) / 2 + 1);
    expect(await left('air:pollen:grass')).toBeGreaterThan(await left('air:pollen:trees'));
  });

  test('the room card keeps its mode and its fan on the tile, and sends the commands', async ({house}) => {
    await tileControls(house).getByRole('radio', {name: 'Manual'}).click();
    await expectCall(house, PRESET);
    for (let i = 0; i < 3; i++) await tileControls(house).getByRole('button', {name: 'Faster'}).click();
    await expect(tileControls(house).locator('hp-stepper .sv b')).toHaveText('70%');
    await expectCall(house, /^fan\.set_percentage \{"entity_id":"fan\.office_purifier","percentage":70\}$/);
    expect(calls(house, 'fan.set_percentage'), 'one call for the burst').toHaveLength(1);
  });

  test('a tap on each kind of item opens its sheet, and every sheet opens on a chart', async ({house}) => {
    for (const {key, sheet, heading, first} of SHEETS) {
      await itemOf(house, key).locator('button.tap').click();
      await expect(sheet(house).locator('hp-sheet')).toHaveAttribute('open', '');
      await expect(sheet(house).locator('hp-sheet h2')).toHaveText(heading);
      const block = sheet(house).locator('.inner').first();
      await expect(block.locator('h3').first()).toHaveText(first);
      await expect(block.locator('hp-chart .apexcharts-canvas').first()).toBeVisible();
      await closeSheet(house, sheet(house));
    }
  });

  test('a reading in the room’s sheet is in the profile’s language: 1.0 and 1,0', async ({house}) => {
    await tap(house, ROOM).click();
    await expect(reading(house, 'CO').locator('.v')).toHaveText('1.0ppm');
    await house.setLanguage('fr');
    await expect(reading(house, 'CO').locator('.v')).toHaveText('1,0ppm');
  });

  test('the history of a reading asks for the room’s sensor only when its tile is tapped, and Escape closes the sheet over the page', async ({
    house,
  }) => {
    expect(await asked(house, 'sensor.office_purifier_co2'), 'before the tap').toHaveLength(0);
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-sheet')).toHaveAttribute('open', '');
    expect(await asked(house, 'sensor.office_purifier_co2'), 'the room, before the tile').toHaveLength(0);
    await reading(house, 'CO₂').click();
    await expect.poll(async () => (await asked(house, 'sensor.office_purifier_co2')).length).toBe(1);
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(history(house)).toHaveCount(0);
    await expect(house.root().locator('#pane-air')).toBeVisible();
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await expect(card(house).locator('.plot svg')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('Home’s Air tile still opens the detail as a sheet over Home', async ({house}) => {
    await house.tab('home');
    await house.root().locator('[data-opens="air.detail"]').first().click();
    await expect(detailSheet(house)).toHaveAttribute('open', '');
    await expect(detailSheet(house).locator('h2')).toHaveText('Air quality');
    await expect(room(house).locator('h3').first()).toHaveText('Office');
    await expect(detailSheet(house).locator('hp-range-tabs [role="tab"]')).toHaveText(['Day', 'Week', 'Month']);
    await expect(room(house).locator('.tile .k')).toHaveText(['PM2.5', 'CO₂', 'VOC', 'CO', 'PM1', 'PM10', 'Humidity']);
    await expect(room(house).getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
    await expect(detailSheet(house).locator('hp-air-station .aqsum')).toContainText('AQI 42');
    await expect(detailSheet(house).locator('hp-air-outdoor hp-chart .apexcharts-canvas').first()).toBeVisible();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    // a tile of the detail opens that reading's history over the detail's sheet
    await room(house).getByRole('button', {name: 'CO₂ 640ppm'}).click();
    await expect(history(house).locator('hp-sheet h2')).toHaveText('CO₂');
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await house.page.keyboard.press('Escape');
    await expect(detailSheet(house)).toHaveCount(0);
  });
});

test.describe('in the bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('the bar says there are no purifiers and the page has no item to draw', async ({house}) => {
    await openTab(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Air'})).toBeVisible();
    await expect(bar(house)).toContainText('No purifiers found');
    await expect(bar(house).locator('.chip')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual([]);
    await expect(pane(house).locator('hp-sheet')).toHaveCount(0);
  });
});

test.describe('in French, on a tablet', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr'}});
  test.beforeEach(() => tabletOnly());

  // starts in French; the switch on the page is the next test's
  test('the bar, the tiles and the controls are the profile’s: 1,0 where the detail used to be English', async ({
    house,
  }) => {
    await house.tab('air');
    await expect(bar(house).locator('.chip').filter({hasText: 'Moyen'})).toHaveText('Moyen');
    await expect(bar(house).locator('.chip').filter({hasText: 'Dehors'})).toHaveText('Dehors : bon');
    await expect(tileControls(house).getByRole('radio', {name: 'Manuel'})).toHaveAttribute('aria-checked', 'false');
    await expect(tileHost(house, 'air:pollen:trees').locator('.name')).toHaveText('Pollen des arbres');
    await tap(house, ROOM).click();
    await expect(reading(house, 'CO').locator('.v')).toHaveText('1,0ppm');
    await expect(reading(house, 'Humidité').locator('.v')).toHaveText('38%');
  });
});

// the outside sheet's two charts, the second of them with two axes, are drawn again for the new language with no error (#325; the fixture
// fails on any), and so is the page under them
test.describe('the language switched on the page, on a tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});
  test.beforeEach(() => tabletOnly());

  test('the outside sheet’s charts are drawn again in French, and in English again, with no chart error', async ({
    house,
  }) => {
    await house.tab('air');
    await itemOf(house, 'air:outside').locator('button.tap').click();
    const charts = outside(house).locator('hp-chart .apexcharts-canvas');
    await expect(charts).toHaveCount(2);
    await house.setLanguage('fr');
    await expect(outside(house).locator('hp-sheet h2')).toHaveText('Extérieur');
    await expect(charts).toHaveCount(2);
    await house.setLanguage('en');
    await expect(outside(house).locator('hp-sheet h2')).toHaveText('Outside');
    await expect(charts).toHaveCount(2);
    await house.page.waitForTimeout(400);
  });
});

// Material keeps its own surfaces: the same bar, the same items and the same sheets, with tonal containers instead of glass
test.describe('under Material, on a tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});
  test.beforeEach(() => tabletOnly());

  test('draws the bar and the items in the default order, and the room card’s sheet opens on its chart', async ({
    house,
  }) => {
    await house.tab('air');
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Air'})).toBeVisible();
    await expect(tileControls(house).getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(controlsOf(house).getByRole('radio', {name: 'Automagic'})).toBeVisible();
  });
});

// a purifier's card as the small square tile (#1107): the room and its level, no controls on the tile; a tap still opens its sheet, which has them
test.describe('a purifier at the small size', () => {
  const items = [
    {key: ROOM, size: 's'},
    {key: 'air:outside', size: 'w'},
  ];
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      sysdata: {home_panel: {layouts: {air: {phone: {items, hidden: []}, tablet: {items, hidden: []}}}}},
    },
  });

  test('the tile is the room and its level, with no controls, and its sheet has them', async ({house}) => {
    await openTab(house);
    await expect(itemOf(house, ROOM)).toHaveAttribute('data-size', 's');
    await expect(tileHost(house, ROOM).locator('.name')).toHaveText('Office');
    await expect(tileHost(house, ROOM).locator('.state')).toHaveText('Moderate');
    await expect(tileControls(house)).toHaveCount(0);
    await tap(house, ROOM).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(controlsOf(house).getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
  });
});
