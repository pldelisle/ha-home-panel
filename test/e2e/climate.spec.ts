// The Climate dashboard (spec 44, Dashboards 4; spec 20 for the detail): a bar (`<hp-header-bar>`, the page's one h1) with its chips and the range, then the page grid of `<hp-climate-item>`s: the whole house, a thermostat tile for
// each room, the heat pump, the card that sets every room, four figures and the history. A tap on a tile or a card opens its sheet, which `<hp-climate-pane>` draws: a room's or the heat pump's detail (the gauge or the dial, the
// controls, the chart) and the history (the chart first, then the heatmap). The test house has four thermostats (Bedroom 20.8 and Living room 20.0 heating, Garage 21.2 and Office 20.4 idle, all at 21 degrees) and no heat pump, which
// the later tests add.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, slowerInWebKit, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {callData, callsMessage} from './lights';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG}});

// a tile's tap is its whole face; the thermostat's stepper and its humidity line sit across the middle (spec 48), so a click goes to the corner, which is the tap and nothing else
const CORNER = {position: {x: 16, y: 16}};

// the page: the bar over the grid of items; the sheets are `<hp-climate-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-climate hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-climate hp-climate-pane');
const GRID = '#hdash-climate';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > hp-climate-item`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`hp-climate-item[data-key="${key}"]`);
// the key of an item for the id the old tests used: a room's key, `hp` for the heat pump (`hp:<entity>` for each one after the first) and `house` for the whole house
const keyOf = (id: string) => (id === 'house' || /^hp(:|$)/.test(id) ? `climate:${id}` : `thermostat:${id}`);
const detail = (house: House) => pane(house).locator('hp-climate-detail');
const sheet = (house: House) => pane(house).locator('hp-sheet');
// the controls are the detail's own element; the charts are `<hp-chart>`s, the detail's under its tiles and the history's in its first block
const controls = (house: House) => detail(house).locator('hp-climate-controls');
// every `climate.set_temperature` the panel has sent so far, as the data it carried
const setpoints = (house: House) =>
  house.calls.filter(c => c.startsWith('climate.set_temperature ')).map(c => callData(c));
// exactly one setpoint call, counted after the debounce (1,100 ms) has had time to send a second one: the first to arrive is no proof of the only one
const expectOneSetpoint = async (house: House, what: string) => {
  await house.page.waitForTimeout(1300);
  await expect.poll(() => setpoints(house).length, {message: callsMessage(house, what)}).toBe(1);
};
const charts = (house: House) => detail(house).locator('hp-chart .apexcharts-canvas');
// the history sheet's blocks: the chart's, then the heatmap's
const heatmap = (house: House) => pane(house).locator('.inner:has(hp-heat-legend)');
const barTab = (house: House, name: string) => bar(house).locator('hp-range-tabs [role="tab"]', {hasText: name});
// a device tile (`<hp-device-tile>`) is a size container; the button inside it, over all of it, is what a person taps
const tileHost = (house: House, id: string) => itemOf(house, keyOf(id)).locator('hp-device-tile');
const tile = (house: House, id: string) =>
  id === 'house'
    ? itemOf(house, keyOf(id)).locator('hp-chart-card button.tap')
    : tileHost(house, id).locator('button.tap');
// the thing that opens a room's, the heat pump's or the house's sheet
const item = tile;
const tileFigures = (house: House) => detail(house).locator('.tile .v');
// The bar's layout (docs/design.md "Dashboards", the slim bar): its height, the middle line of each part, whether the chips' row scrolls, and how tall a range tab is as a target:
// the tallest run of points over the tab, from 6 px above its drawn box to 6 px below, that land on the tab (its target reaches into the pill's padding).
const barLayout = (house: House) =>
  bar(house).evaluate(host => {
    const mid = (el: Element | null | undefined) => {
      const r = el!.getBoundingClientRect();
      return Math.round(r.top + r.height / 2);
    };
    const root = host.shadowRoot!;
    const tabs = host.querySelector('hp-range-tabs')!;
    const tab = tabs.shadowRoot!.querySelector('.tab')!;
    const t = tab.getBoundingClientRect();
    let target = 0;
    for (let y = Math.floor(t.top) - 6; y <= t.bottom + 6; y++) {
      const hit = tabs.shadowRoot!.elementFromPoint(t.left + t.width / 2, y);
      if (hit === tab) target++;
    }
    const box = root.querySelector('.chipbox')!;
    return {
      height: Math.round(host.getBoundingClientRect().height),
      // the name block: the sub-line (the Comfort headline) sits under the h1, so the h1 alone is above the row's middle
      name: mid(root.querySelector('.who')),
      chips: [...root.querySelectorAll('.chip')].map(mid),
      pill: mid(host.querySelector('hp-live-pill')!.shadowRoot!.querySelector('button')),
      range: mid(tab),
      gear: mid(host.querySelector('#gear')),
      scrolls: box.scrollWidth > box.clientWidth,
      tabTarget: target,
      tabDrawn: Math.round(t.height),
    };
  });

const ORDER = [
  'climate:house',
  'thermostat:bedroom',
  'thermostat:garage',
  'thermostat:living_room',
  'thermostat:office',
  'climate:all',
  'climate:figure:warmest',
  'climate:figure:coolest',
  'climate:figure:heating',
  'climate:figure:span',
  'climate:history',
];

test.describe('the page, on a tablet', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.tab('climate');
  });

  test('the bar, with its chips and the range, and the items in the default order', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Climate'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').filter({hasText: 'inside'})).toHaveText('20.6° inside');
    await expect(bar(house).locator('.chip').filter({hasText: 'outside'})).toHaveText('4.2° outside');
    await expect(bar(house).locator('.chip').filter({hasText: 'heating'})).toHaveText('2 heating');
    await expect(bar(house).locator('hp-range-tabs [role="tab"]')).toHaveText(['Day', 'Week', 'Month', 'Year']);
    await expect(bar(house).locator('hp-range-tabs [aria-selected="true"]')).toHaveText('Day');
    expect(await itemKeys(house)).toEqual(ORDER);
    // the list of rooms and the column of the detail are gone
    await expect(pane(house).locator('hp-climate-list')).toHaveCount(0);
    await expect(detail(house)).toHaveCount(0);
  });

  test('the bar is one slim row: the name, every chip, the live pill, the range and Settings on one line, 64 px high at most, and a range tab is a 44 px target', async ({
    house,
  }) => {
    const l = await barLayout(house);
    expect(l.height).toBeLessThanOrEqual(64);
    for (const y of [...l.chips, l.pill, l.range, l.gear]) expect(Math.abs(y - l.name)).toBeLessThanOrEqual(2);
    expect(l.chips).toHaveLength(3);
    // at a tablet's width everything fits: nothing is cut
    expect(l.scrolls).toBe(false);
    expect(l.tabDrawn).toBeLessThan(44);
    expect(l.tabTarget).toBeGreaterThanOrEqual(44);
    // a row that fits takes no focus of its own
    await expect(bar(house).locator('.chipbox')).not.toHaveAttribute('tabindex', /./);
  });

  test('the bar’s sub-line names the room that needs a look, or says the house is comfortable', async ({house}) => {
    const sub = bar(house).locator('.sub');
    await expect(sub).toHaveText('The house is comfortable.');
    await house.setState('climate.bedroom', {attributes: {current_humidity: 64}});
    await expect(sub).toHaveText('Bedroom is humid, 64%');
    await house.setState('climate.bedroom', {attributes: {current_humidity: 47}});
    await expect(sub).toHaveText('The house is comfortable.');
  });

  test('the rooms’ tiles carry the marks, and the office its humidity', async ({house}) => {
    const marks = (room: string) => tileHost(house, room).locator('.tmark');
    await expect(marks('garage')).toHaveText(['Warmest']);
    await expect(marks('living_room')).toHaveText(['Coolest']);
    await expect(marks('bedroom')).toHaveText(['Most humid']);
    await expect(marks('office')).toHaveText(['Driest']);
    await expect(tileHost(house, 'office').locator('.line')).toHaveText('38%');
    await expect(tile(house, 'office')).toHaveAccessibleName(/Driest/);
    // a battery that is low is a mark in the warning ink, and the house's own tile has none
    await house.setState('climate.office', {attributes: {battery_level: 15}});
    const battery = marks('office').filter({hasText: 'Battery 15%'});
    await expect(battery).toHaveCount(1);
    // the battery's mark is in the warning ink and the Driest one is not
    const ink = (locator: ReturnType<typeof marks>) => locator.evaluate(el => getComputedStyle(el).color);
    const dry = await ink(marks('office').filter({hasText: 'Driest'}));
    expect(await ink(battery)).not.toBe(dry);
    expect(await ink(battery)).toBe('rgb(178, 124, 67)');
    await expect(itemOf(house, 'climate:house').locator('.tmark')).toHaveCount(0);
  });

  test('a room view’s thermostat tile has no marks', async ({house}) => {
    await openRoom(house, 'living_room');
    const living = house.root().locator('#pane-room #hroom > [data-key="thermostat:living_room"]');
    await expect(living.locator('hp-device-tile')).toBeVisible();
    await expect(living.locator('.tmark')).toHaveCount(0);
  });

  test('the tiles say what the list said: a room’s setpoint, its reading and its power, and the house’s figures', async ({
    house,
  }) => {
    await expect(tile(house, 'house')).toHaveAccessibleName(/^Whole house, 20\.6/);
    await expect(tile(house, 'bedroom')).toHaveAccessibleName(
      'Bedroom, 20.8°, setpoint 21°, Heating · 1.2 kW, Most humid, 47%',
    );
    await expect(tileHost(house, 'bedroom').locator('.kind')).toHaveText('Heating · 1.2 kW');
    await expect(tileHost(house, 'office').locator('.kind')).toHaveText('Holding 21°');
    await expect(tile(house, 'garage')).toHaveAccessibleName(/^Garage, 2\d\.\d°, setpoint 21°, /);
    const figure = (id: string) => itemOf(house, `climate:figure:${id}`).locator('hp-device-tile');
    await expect(figure('warmest').locator('button.tap')).toHaveAccessibleName('Warmest, 21.2°');
    await expect(figure('warmest').locator('.kind')).toHaveText('Garage');
    await expect(figure('coolest').locator('button.tap')).toHaveAccessibleName('Coolest, 20.0°');
    await expect(figure('coolest').locator('.kind')).toHaveText('Living room');
    await expect(figure('heating').locator('button.tap')).toHaveAccessibleName('Heating now, 2.4 kW');
    await expect(figure('span').locator('button.tap')).toHaveAccessibleName(/^Heating, 24 h, \d+ kWh$/);
    await expect(itemOf(house, 'climate:history').locator('hp-chart-card button.tap')).toHaveAccessibleName(
      /^History, last 24 hours/,
    );
  });

  // every tile and card opens a sheet that leads with history where it has one: the history's first block is its chart, a room's detail holds its chart beside the controls
  test('a tap on each kind of item opens its sheet, and the history sheets open on a chart', async ({house}) => {
    // eight sheets opened and closed, each action waiting for the page to hold still: in WebKit on the runner a click takes one to two seconds, measured, the page being drawn in software (about 35 s in all, 5 in Chromium)
    slowerInWebKit(3, 'eight sheets, a click of one to two seconds each');
    const historyFirst = async (key: string, title: string | RegExp, selector: string) => {
      await page(house).locator(`hp-climate-item[data-key="${key}"] ${selector}`).click();
      await expect(sheet(house)).toHaveAttribute('open', '');
      await expect(sheet(house).locator('h3').first()).toHaveText(title);
      const first = sheet(house).locator('.inner').first();
      await expect(first.locator('hp-chart .apexcharts-canvas')).toBeVisible();
      await sheet(house).locator('.close').click();
      await expect(sheet(house)).toHaveCount(0);
    };
    await historyFirst('climate:house', 'House average', 'hp-chart-card button.tap');
    await historyFirst('climate:figure:warmest', 'Garage', 'button.tap');
    await historyFirst('climate:figure:coolest', 'Living room', 'button.tap');
    await historyFirst('climate:figure:heating', 'House average', 'button.tap');
    await historyFirst('climate:figure:span', 'House average', 'button.tap');
    await historyFirst('climate:history', 'House average', 'hp-chart-card button.tap');
    await historyFirst('climate:all', 'House average', 'button.all-head');
    // a room's tile opens its detail: the chart with the gauge and the controls
    await tile(house, 'bedroom').click(CORNER);
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(detail(house).locator('h3')).toHaveText('Bedroom');
    await expect(charts(house)).toBeVisible();
    await sheet(house).locator('.close').click();
    await expect(sheet(house)).toHaveCount(0);
  });

  test('the history sheet has the chart, then every room’s heatmap and, for the house, the controls that set every room', async ({
    house,
  }) => {
    await tile(house, 'house').click(CORNER);
    await expect(sheet(house).locator('.legend')).toContainText('House average');
    await expect(sheet(house).locator('.legend')).toContainText('Outside');
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toHaveCount(2);
    await expect(heatmap(house).locator('h3')).toHaveText('Every room, hour by hour');
    await expect(heatmap(house).locator('hp-heat-legend .hticks i')).toHaveText(['17°', '19°', '21°', '23°', '25°']);
    await expect(sheet(house).locator('hp-climate-controls')).toBeVisible();
  });

  // under Liquid Glass a room's detail is the full-screen sheet with the dial (Controls 14); Material's keeps the gauge and the stepper (below)
  test('a room’s detail holds the dial, its quick buttons and chart, and the heatmap is the history’s', async ({
    house,
  }) => {
    await item(house, 'office').click(CORNER);
    await expect(sheet(house)).toHaveAttribute('full-screen', '');
    await expect(detail(house).locator('h3')).toHaveText('Office');
    await expect(detail(house).locator('hp-dial [role="slider"]')).toHaveAttribute('aria-valuenow', '21');
    await expect(detail(house).locator('hp-gauge')).toHaveCount(0);
    await expect(controls(house).locator('hp-stepper')).toHaveCount(0);
    await expect(controls(house).locator('.quick button')).toHaveCount(5);
    await expect(detail(house).locator('.legend')).toContainText('Office');
    await expect(charts(house)).toHaveCount(1);
    await expect(pane(house).locator('hp-heat-legend')).toHaveCount(0);
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

    test('a room’s detail holds its controls and chart, with the gauge', async ({house}) => {
      await item(house, 'office').click(CORNER);
      await expect(sheet(house)).not.toHaveAttribute('full-screen', '');
      await expect(detail(house).locator('h3')).toHaveText('Office');
      await expect(controls(house).locator('hp-stepper')).toBeVisible();
      await expect(controls(house).locator('.quick button')).toHaveCount(5);
      await expect(charts(house)).toHaveCount(1);
      await expect(detail(house).locator('hp-gauge [role="img"]')).toHaveAccessibleName(
        'Temperature 20.4 degrees, setpoint 21 degrees on a 14 to 30 degree scale',
      );
      await expect(detail(house).locator('.big .status')).toHaveText('Holding 21°');
    });
  });

  test('the house’s Warmest and Coolest figures lead to that room’s history', async ({house}) => {
    await itemOf(house, 'climate:figure:coolest').locator('button.tap').click();
    await expect(sheet(house).locator('h3').first()).toHaveText('Living room');
    await expect(sheet(house).locator('.legend')).toContainText('Living room');
  });

  test('the bar’s range redraws the hero, the figures and the history sheet for a week', async ({house}) => {
    await barTab(house, 'Week').click();
    await expect(bar(house).locator('hp-range-tabs [aria-selected="true"]')).toHaveText('Week');
    await expect(itemOf(house, 'climate:history').locator('hp-chart-card button.tap')).toHaveAccessibleName(
      /^History, last 7 days/,
    );
    await expect(itemOf(house, 'climate:figure:span').locator('button.tap')).toHaveAccessibleName(/^Heating, 7 days, /);
    await tile(house, 'house').click(CORNER);
    await expect(sheet(house).locator('.legend')).toContainText('last 7 days');
    await expect(heatmap(house).locator('h3')).toHaveText('Every room, every 6 hours');
    // the sheet's own tabs choose the page's range, as the bar's do
    await sheet(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Month'}).click();
    await expect(bar(house).locator('hp-range-tabs [aria-selected="true"]')).toHaveText('Month');
  });

  test('the history’s figures fill the tiles once it loads: the house’s heating, and a room’s range', async ({
    house,
  }) => {
    await expect(itemOf(house, 'climate:figure:span').locator('.state')).toHaveText(/^\d+ kWh$/);
    await item(house, 'bedroom').click(CORNER);
    await expect(tileFigures(house).first()).toHaveText(/^\d+\.\d–\d+\.\d°$/);
    await expect(tileFigures(house).last()).toHaveText(/^\d+\.\dkWh$/);
  });

  test('a setpoint change redraws the room’s tile and the open detail, and gives zero mutations in the security pane', async ({
    house,
  }) => {
    await item(house, 'bedroom').click(CORNER);
    await expect(detail(house).locator('h3')).toHaveText('Bedroom');
    await house.mutations.reset();
    await house.setState('climate.bedroom', {attributes: {temperature: 23, current_temperature: 22.5}});
    await expect(detail(house).locator('.big .status')).toHaveText('Heating to 23°');
    await expect(tileHost(house, 'bedroom').locator('.state')).toHaveText('22.5°');
    await expect(tile(house, 'bedroom')).toHaveAccessibleName(/^Bedroom, 22\.5°, setpoint 23°, /);
    await expect(tileHost(house, 'bedroom').locator('.kind')).toHaveText('Heating · 1.2 kW');
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-security-pane'), 'mutations').toBe(0);
  });

  test('has no serious or critical accessibility finding: the bar, the tiles and the cards', async ({house}) => {
    await expect(itemOf(house, 'climate:history').locator('hp-chart-card')).toBeVisible();
    await expect(controls(house)).toHaveCount(0);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `climate`
test.describe('arranging the page', () => {
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const saved = (house: House) =>
    (
      saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
    ).layouts.climate[test.info().project.name.startsWith('phone') ? 'phone' : 'tablet'].items.map(i => i.key);

  test('an admin moves the house a place later, and the layout is saved under climate', async ({house}) => {
    await house.tab('climate');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    // the item's menu, in the overlay of controls over the grid (a drag would need the tiles in view, which a phone's first screen does not have)
    const box = house.root().locator('hp-item-controls .box[data-key="climate:house"]');
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => saves(house).length).toBeGreaterThan(0);
    expect(saves(house)[0].key).toBe('home_panel');
    expect(saved(house)).toEqual([
      'thermostat:bedroom',
      'climate:house',
      'thermostat:garage',
      'thermostat:living_room',
      'thermostat:office',
      'climate:all',
      'climate:figure:warmest',
      'climate:figure:coolest',
      'climate:figure:heating',
      'climate:figure:span',
      'climate:history',
    ]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await itemKeys(house)).toEqual(saved(house));
  });
});

test.describe('on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.tab('climate');
  });

  test('the bar and the items, in the default order, with the range under the name', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Climate'})).toBeVisible();
    await expect(bar(house).locator('.chip').filter({hasText: 'inside'})).toHaveText('20.6° inside');
    await expect(bar(house).locator('hp-range-tabs [role="tab"]')).toHaveText(['Day', 'Week', 'Month', 'Year']);
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(page(house).locator('hp-device-tile .name')).toContainText([
      'Bedroom',
      'Garage',
      'Living room',
      'Office',
    ]);
    // the tile shows the room first: its large figure is the reading, its small line the status and the power; the setpoint is in the stepper and the tile's name
    await expect(tileHost(house, 'bedroom').locator('.state')).toHaveText('20.8°');
    // a heating room is lit in the heating tone; one that only holds its setpoint is at rest, and says so in words
    await expect(tileHost(house, 'bedroom')).toHaveAttribute('tone', 'heat');
    await expect(tileHost(house, 'bedroom')).toHaveAttribute('active', '');
    await expect(tileHost(house, 'bedroom').locator('.kind')).toHaveText('Heating · 1.2 kW');
    await expect(tileHost(house, 'office')).not.toHaveAttribute('active', '');
    await expect(tileHost(house, 'office')).toHaveAttribute('washed', '');
    await expect(tileHost(house, 'office').locator('.kind')).toHaveText('Holding 21°');
    await expect(tile(house, 'bedroom')).toHaveAccessibleName(
      'Bedroom, 20.8°, setpoint 21°, Heating · 1.2 kW, Most humid, 47%',
    );
    await expect(sheet(house)).toHaveCount(0);
  });

  test('the bar is two rows: the name with the menu and Settings, then the chips, which scroll, beside the range', async ({
    house,
  }) => {
    const l = await barLayout(house);
    expect(l.height).toBeLessThanOrEqual(120);
    expect(Math.abs(l.gear - l.name)).toBeLessThanOrEqual(2);
    expect(Math.abs(l.chips[0] - l.range)).toBeLessThanOrEqual(2);
    expect(l.range).toBeGreaterThan(l.name + 30);
    // the chips never wrap: the row scrolls sideways, and the first chip is in view
    expect(new Set(l.chips).size).toBe(1);
    expect(l.scrolls).toBe(true);
    await expect(bar(house).locator('.chip').first()).toBeInViewport();
    expect(l.tabTarget).toBeGreaterThanOrEqual(44);
  });

  test('the chips’ row that scrolls is a tab stop, and the arrow keys scroll it back to the first chip', async ({
    house,
  }) => {
    const box = bar(house).locator('.chipbox');
    await expect(box).toHaveAttribute('tabindex', '0');
    // the live pill after the figures takes focus and scrolls them out of view
    await bar(house).locator('hp-live-pill').locator('button').focus();
    await expect.poll(() => box.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await box.focus();
    for (let i = 0; i < 20; i++) await house.page.keyboard.press('ArrowLeft');
    await expect.poll(() => box.evaluate(el => el.scrollLeft)).toBe(0);
  });

  test('a tap on each kind of item opens its sheet, and the history sheets open on a chart', async ({house}) => {
    for (const [key, title] of [
      ['climate:house', 'House average'],
      ['climate:figure:warmest', 'Garage'],
      ['climate:figure:span', 'House average'],
      ['climate:history', 'House average'],
    ] as const) {
      await itemOf(house, key).locator('button.tap').click();
      await expect(sheet(house)).toHaveAttribute('open', '');
      await expect(sheet(house).locator('h3').first()).toHaveText(title);
      await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
      await sheet(house).locator('.close').click();
      await expect(sheet(house)).toHaveCount(0);
    }
  });

  test('a tile opens the sheet on its room, with the dial, and Close closes it', async ({house}) => {
    await tile(house, 'bedroom').click(CORNER);
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(sheet(house).locator('hp-pane-header h2, [slot="title"]').first()).toBeVisible();
    await expect(detail(house).locator('h3')).toHaveText('Bedroom');
    // a slider: focusable, named for what it sets, with its ends, its value and the words that say it
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await expect(dial).toHaveAccessibleName('Setpoint');
    await expect(dial).toHaveAttribute('tabindex', '0');
    await expect(dial).toHaveAttribute('aria-valuemin', '5');
    await expect(dial).toHaveAttribute('aria-valuemax', '30');
    await expect(dial).toHaveAttribute('aria-valuenow', '21');
    await expect(dial).toHaveAttribute('aria-valuetext', '21 degrees');
    await expect(detail(house).locator('hp-dial [role="img"]')).toHaveCount(0);
    await expect(detail(house).locator('hp-dial .dialc b')).toHaveText('21.0°');
    await expect(detail(house).locator('hp-dial .dialc small')).toHaveText('Now 20.8° · Outside 4.2°');
    await sheet(house).locator('.close').click();
    await expect(sheet(house)).toHaveCount(0);
    await expect(detail(house)).toHaveCount(0);
  });

  // the dial sets a room's setpoint on the phone, so the Setpoint stepper is not drawn there: the quick buttons and the dial are the room's controls
  test('the sheet has the quick buttons and no Setpoint stepper: the dial is the setpoint', async ({house}) => {
    await tile(house, 'bedroom').click(CORNER);
    await expect(controls(house).locator('.quick button')).toHaveText(['Off', '19°', '20°', '21°', '22°']);
    await expect(controls(house).locator('hp-stepper')).toHaveCount(0);
  });

  test('ArrowUp on the dial raises the setpoint by half a degree, at once, and one call follows once the keys stop', async ({
    house,
  }) => {
    await tile(house, 'bedroom').click(CORNER);
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '21.5');
    await expect(detail(house).locator('hp-dial .dialc b')).toHaveText('21.5°');
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '22');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    await expectOneSetpoint(house, 'two keys in a burst are one call');
    await expect(dial, 'the focus stays on the dial').toBeFocused();
  });

  test('Home and End take the dial to the ends of its scale', async ({house}) => {
    await tile(house, 'bedroom').click(CORNER);
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await dial.focus();
    await house.page.keyboard.press('End');
    await expect(dial).toHaveAttribute('aria-valuenow', '30');
    await house.page.keyboard.press('Home');
    await expect(dial).toHaveAttribute('aria-valuenow', '5');
    await expect(dial).toHaveAttribute('aria-valuetext', 'Off');
    await expect(detail(house).locator('hp-dial .dialc b')).toHaveText('Off');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":5\}$/);
    await expectOneSetpoint(house, 'the two keys are one call, at the last value');
    // up from off is 15, as the stepper's
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '15');
  });

  // the finger's value is held in the overlay, so a thermostat reporting meanwhile does not move the knob under it
  test('dragging the dial shows the value under the finger at once, holds it against a state change, and sends one call after the finger rests', async ({
    house,
  }) => {
    await tile(house, 'bedroom').click(CORNER);
    const dial = detail(house).locator('hp-dial [role="slider"]');
    const box = (await detail(house).locator('hp-dial svg').boundingBox())!;
    // the pointer at a setpoint of the 5 to 30 scale: 270 degrees round from 135, at some way out from the centre
    const at = (value: number) => {
      const angle = ((135 + ((value - 5) / 25) * 270) * Math.PI) / 180;
      return {
        x: box.x + box.width / 2 + Math.cos(angle) * box.width * 0.38,
        y: box.y + box.height / 2 + Math.sin(angle) * box.width * 0.38,
      };
    };
    await house.page.mouse.move(at(21).x, at(21).y);
    await house.page.mouse.down();
    for (const value of [22, 23, 24, 25]) await house.page.mouse.move(at(value).x, at(value).y, {steps: 3});
    await expect(detail(house).locator('hp-dial .dialc b')).toHaveText('25.0°');
    await house.setState('climate.bedroom', {attributes: {temperature: 18}});
    await expect(detail(house).locator('.big .status'), 'the thermostat reported another setpoint').toHaveText(
      'Heating to 18°',
    );
    await expect(dial, 'the held value wins under the finger').toHaveAttribute('aria-valuenow', '25');
    await expect(detail(house).locator('hp-dial .dialc b')).toHaveText('25.0°');
    await house.page.mouse.up();
    expect(
      setpoints(house),
      callsMessage(house, 'nothing is sent while the finger is down or has only just lifted'),
    ).toEqual([]);
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":25\}$/);
    await expectOneSetpoint(house, 'a drag is one call');
  });

  // a dial taken out of the page and put back, with the finger down, is not still being dragged: a move reaching it says nothing
  test('a dial put back after a drag was under way is not dragged by the next move', async ({house}) => {
    await tile(house, 'bedroom').click(CORNER);
    const box = (await detail(house).locator('hp-dial svg').boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.1);
    await house.page.mouse.down();
    const inputs = await detail(house)
      .locator('hp-dial')
      .evaluate(
        (dial, at) => {
          let count = 0;
          dial.addEventListener('dial-input', () => count++);
          const {parentNode: parent, nextSibling: next} = dial;
          dial.remove();
          parent!.insertBefore(dial, next);
          dial
            .shadowRoot!.querySelector('.dial')!
            .dispatchEvent(new PointerEvent('pointermove', {bubbles: true, clientX: at.x, clientY: at.y}));
          return count;
        },
        {x: box.x + box.width * 0.2, y: box.y + box.height * 0.8},
      );
    await house.page.mouse.up();
    expect(inputs, 'no drag survives the dial leaving the page').toBe(0);
  });

  // the house's detail is Home's Climate tile's: the dial is an image with the average
  const openHouse = async (house: House) => {
    await house.tab('home');
    await house.root().locator('#hhome [data-opens="climate.detail"]').click();
    await expect(sheet(house)).toHaveAttribute('open', '');
  };

  test('the house’s tile opens a dial that is an image, with the average and no knob', async ({house}) => {
    await openHouse(house);
    const dial = detail(house).locator('hp-dial [role="img"]');
    await expect(dial).toHaveAccessibleName('Temperature');
    await expect(dial.locator('.dknob')).toHaveCount(0);
    await expect(dial.locator('.dialc b')).toHaveText('20.6°');
  });

  test('the house’s Coolest tile, in the sheet, shows that room', async ({house}) => {
    await openHouse(house);
    await detail(house)
      .getByRole('button', {name: /^Coolest.*20\.0.*Living room/})
      .click();
    await expect(detail(house).locator('h3')).toHaveText('Living room');
  });

  test('the sheet holds the controls and chart, for the room, and its range tabs', async ({house}) => {
    await tile(house, 'office').click(CORNER);
    await expect(controls(house).locator('.quick button')).toHaveCount(5);
    await expect(charts(house)).toBeVisible();
    // the heatmap is the tablet's: the sheet holds the room's chart alone
    await expect(charts(house)).toHaveCount(1);
    await expect(pane(house).locator('.cblocks')).toHaveCount(0);
    await expect(pane(house).locator('hp-heat-legend')).toHaveCount(0);
    await sheet(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Week'}).click();
    await expect(detail(house).locator('.legend')).toContainText('last 7 days');
  });

  test('a thermostat change updates the room’s tile and gives zero mutations in the security pane', async ({house}) => {
    await house.mutations.reset();
    await house.setState('climate.bedroom', {attributes: {current_temperature: 22.5}});
    await expect(tileHost(house, 'bedroom').locator('.kind')).toHaveText('Heating · 1.2 kW');
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-security-pane'), 'mutations').toBe(0);
  });

  // the state is plain text with a dot since #393, so no rule of the audit is left out
  test('the sheet has no serious or critical accessibility finding', async ({house}) => {
    await tile(house, 'bedroom').click(CORNER);
    await expect(charts(house)).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    const found = violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .flatMap(v => v.nodes.map(() => v.id));
    expect(found).toEqual([]);
  });

  test('Home’s Climate tile opens the sheet on the house, whichever room the tab last showed', async ({house}) => {
    await tile(house, 'office').click(CORNER);
    await sheet(house).locator('.close').click();
    await house.tab('home');
    await house.root().locator('#hhome [data-opens="climate.detail"]').click();
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(detail(house).locator('h3')).toHaveText('Whole house');
  });
});

test.describe('with a heat pump, on a tablet', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}},
      time: AFTERNOON,
      frozen: true,
    },
  });

  test('the page ends its tiles with it, and its detail has its own head, tiles and note', async ({house}) => {
    tabletOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {hvac_action: 'heating', current_temperature: 19.5, temperature: 22, min_temp: 16, max_temp: 30},
    });
    await house.tab('climate');
    expect(await itemKeys(house)).toEqual([
      'climate:house',
      'thermostat:bedroom',
      'thermostat:garage',
      'thermostat:living_room',
      'thermostat:office',
      'climate:hp',
      'climate:all',
      'climate:figure:warmest',
      'climate:figure:coolest',
      'climate:figure:heating',
      'climate:figure:span',
      'climate:history',
    ]);
    await expect(tile(house, 'hp')).toHaveAccessibleName(/^Heat pump, 19\.5°, setpoint 22°, /);
    await expect(tileHost(house, 'hp').locator('.kind')).not.toContainText('now');
    await item(house, 'hp').click(CORNER);
    await expect(detail(house).locator('h3')).toHaveText('Heat pump');
    await expect(detail(house).locator('.big .status')).toHaveText('Heating to 22°');
    await expect(detail(house).locator('.tile .k')).toHaveText(['Range, 24 h', 'Last update']);
    await expect(detail(house).locator('.note')).toContainText('Readings come from the unit itself.');
    await expect(controls(house).locator('hp-seg [role="radio"][aria-checked="true"]')).toHaveText('Heat');
    await expect(detail(house).locator('.legend')).toContainText('Heat pump');
  });

  // the test house keeps the unit's state history from five days ago (test/houses/read.mjs), as a recorder that keeps about ten days would
  test('its note says where the line starts when its history begins after the range does, and only for such a range', async ({
    house,
  }) => {
    tabletOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {current_temperature: 19.5, temperature: 22},
    });
    await house.tab('climate');
    await item(house, 'hp').click(CORNER);
    // a day starts after the unit's first reading: the line covers the range, and its figure reads off it
    await expect(detail(house).locator('.tile .v').first()).toHaveText(/^19\.0–20\.5°$/);
    await expect(detail(house).locator('.note')).not.toContainText('Home Assistant keeps');
    await sheet(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Month'}).click();
    await expect(detail(house).locator('.note')).toContainText(
      'Home Assistant keeps about 10 days of detailed history, so the heat pump line starts Nov 2.',
    );
  });

  // spec 20, "Performance": a range already loaded within ten minutes redraws from memory
  test('a week sends one statistics request and one history request, and a second week within ten minutes sends none', async ({
    house,
  }) => {
    tabletOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {current_temperature: 19.5, temperature: 22},
    });
    await house.tab('climate');
    const climate = async (kind: 'recorder/statistics_during_period' | 'history/history_during_period') =>
      (await house.reads()).filter(
        read =>
          read.startsWith(`${kind} `) &&
          read.includes(kind.startsWith('h') ? 'climate.heat_pump' : 'sensor.bedroom_target_temperature'),
      );
    const tab = (name: string) => barTab(house, name);
    const history = itemOf(house, 'climate:history').locator('hp-chart-card button.tap');
    await expect(history).toHaveAccessibleName(/^History, last 24 hours, /);
    expect(await climate('recorder/statistics_during_period'), 'the day, asked once').toHaveLength(1);
    expect(await climate('history/history_during_period')).toHaveLength(1);
    await tab('Week').click();
    await expect(history).toHaveAccessibleName(/^History, last 7 days, /);
    await expect
      .poll(async () => (await climate('recorder/statistics_during_period')).length, 'the week, asked once')
      .toBe(2);
    expect(await climate('history/history_during_period')).toHaveLength(2);
    await tab('Day').click();
    await expect(history).toHaveAccessibleName(/^History, last 24 hours, /);
    await tab('Week').click();
    await expect(history).toHaveAccessibleName(/^History, last 7 days, /);
    // a request that came late would show after a settle: the reads are polled, once the frames have passed
    await house.page.evaluate(
      () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await house.page.waitForTimeout(250);
    await expect
      .poll(async () => (await climate('recorder/statistics_during_period')).length, 'a second week, from memory')
      .toBe(2);
    await expect.poll(async () => (await climate('history/history_during_period')).length).toBe(2);
  });

  test('the heat pump’s chart draws its line and its setpoint from the unit’s history', async ({house}) => {
    tabletOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {current_temperature: 19.5, temperature: 22},
    });
    await house.tab('climate');
    await item(house, 'hp').click(CORNER);
    await expect(detail(house).locator('.legend')).toContainText('Heat pump');
    await expect(charts(house)).toBeVisible();
    await expect(detail(house).locator('hp-chart .apexcharts-series')).toHaveCount(3);
  });

  test('on a phone the dial sets its target: ArrowUp raises it by half a degree and sends the call', async ({
    house,
  }) => {
    phoneOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {current_temperature: 19.5, temperature: 22, min_temp: 16, max_temp: 30},
    });
    await house.tab('climate');
    await tile(house, 'hp').click(CORNER);
    await expect(controls(house).locator('hp-stepper'), 'the dial is the target on a phone').toHaveCount(0);
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await expect(dial).toHaveAttribute('aria-valuemin', '16');
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '22.5');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.heat_pump","temperature":22\.5\}$/);
  });
});

// a house may have any number of heat pumps: each is a card of its own, with its own detail and controls
test.describe('with two heat pumps', () => {
  test.use({
    houseOpts: {
      cfg: {
        ...FULL_CFG,
        entities: {...FULL_CFG.entities, heat_pump: ['climate.heat_pump', 'climate.upstairs']},
        names: {
          'climate.heat_pump': {en: 'Living room heat pump'},
          'climate.upstairs': {en: 'Upstairs heat pump'},
        },
      },
      time: AFTERNOON,
      frozen: true,
    },
  });
  const UPSTAIRS = 'hp:climate.upstairs';
  const unit = (attributes: Record<string, unknown>) => ({
    min_temp: 16,
    max_temp: 30,
    hvac_modes: ['off', 'heat', 'cool'],
    fan_modes: ['quiet', 'auto'],
    fan_mode: 'auto',
    ...attributes,
  });

  test.beforeEach(async ({house}) => {
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: unit({hvac_action: 'heating', current_temperature: 20.8, temperature: 21.5}),
    });
    await house.setState('climate.upstairs', {
      state: 'cool',
      attributes: unit({hvac_action: 'idle', current_temperature: 22, temperature: 24}),
    });
    await house.tab('climate');
  });

  test('each has its card, lit by what it does itself, and opens its own detail', async ({house}) => {
    const keys = await itemKeys(house);
    expect(keys.filter(key => key?.startsWith('climate:hp'))).toEqual(['climate:hp', `climate:${UPSTAIRS}`]);
    await expect(tile(house, 'hp')).toHaveAccessibleName(/^Living room heat pump, 20\.8°, setpoint 21\.5°, /);
    await expect(tile(house, UPSTAIRS)).toHaveAccessibleName(/^Upstairs heat pump, 22\.0°, setpoint 24°, /);
    await expect(tileHost(house, 'hp')).toHaveAttribute('tone', 'heat');
    await expect(tileHost(house, UPSTAIRS)).toHaveAttribute('tone', 'cool');
    await item(house, UPSTAIRS).click(CORNER);
    await expect(detail(house).locator('h3')).toHaveText('Upstairs heat pump');
    await expect(controls(house).locator('hp-seg [role="radio"][aria-checked="true"]').first()).toHaveText('Cool');
  });

  test('a mode set in one’s detail goes to that unit alone', async ({house}) => {
    await item(house, UPSTAIRS).click(CORNER);
    await controls(house).locator('hp-seg').first().getByRole('radio', {name: 'Heat'}).click();
    await expectCall(house, /^climate\.set_hvac_mode \{"entity_id":"climate\.upstairs","hvac_mode":"heat"\}$/);
    expect(house.calls.filter(call => call.includes('climate.heat_pump'))).toEqual([]);
  });
});

// the heat pump's controls: its mode, target, fan, preset and louvers, each a command of its own; the unit here offers what these test
test.describe('the heat pump’s controls, on a tablet', () => {
  test.use({
    houseOpts: {cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}}},
  });

  const UNIT = {
    state: 'heat',
    attributes: {
      hvac_action: 'heating',
      current_temperature: 19.5,
      temperature: 22,
      min_temp: 16,
      max_temp: 30,
      hvac_modes: ['off', 'heat', 'cool', 'dry', 'heat_cool', 'fan_only'],
      fan_modes: ['quiet', 'low', 'auto'],
      preset_modes: ['none', 'boost'],
      swing_modes: ['off', 'vertical', 'vertical_3'],
      fan_mode: 'auto',
      preset_mode: 'none',
      swing_mode: 'off',
    },
  };

  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.setState('climate.heat_pump', UNIT);
    await house.tab('climate');
    await item(house, 'hp').click(CORNER);
  });

  test('its mode group sends the mode, shows it at once and says it in lower case', async ({house}) => {
    const group = controls(house).locator('hp-seg').first();
    const radios = group.getByRole('radio');
    await expect(radios).toHaveText(['Off', 'Heat', 'Cool', 'Dry', 'Auto', 'Fan']);
    await expect(group.getByRole('radiogroup')).toHaveAccessibleName('Heat pump mode');
    await radios.nth(2).click();
    await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');
    await expectCall(house, /^climate\.set_hvac_mode \{"entity_id":"climate\.heat_pump","hvac_mode":"cool"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Heat pump: cool');
  });

  test('its dial sends one call for a burst of keys, and the fan, the preset and the louvers send theirs', async ({
    house,
  }) => {
    // under Liquid Glass the sheet is full screen and the dial sets the target (Controls 14); Material's stepper is below
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await expect(dial).toHaveAttribute('aria-valuenow', '22');
    await dial.focus();
    for (let key = 0; key < 3; key++) await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '23.5');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.heat_pump","temperature":23\.5\}$/);
    await expectOneSetpoint(house, 'three keys are one call');
    await controls(house).locator('hp-seg').nth(1).getByRole('radio', {name: 'Quiet'}).click();
    await expectCall(house, /^climate\.set_fan_mode \{"entity_id":"climate\.heat_pump","fan_mode":"quiet"\}$/);
    await controls(house).locator('hp-seg').nth(2).getByRole('radio', {name: 'Boost'}).click();
    await expectCall(house, /^climate\.set_preset_mode \{"entity_id":"climate\.heat_pump","preset_mode":"boost"\}$/);
    await controls(house)
      .getByRole('radiogroup', {name: 'Louver position'})
      .getByRole('radio', {name: 'Swing up and down'})
      .click();
    await expectCall(house, /^climate\.set_swing_mode \{"entity_id":"climate\.heat_pump","swing_mode":"vertical"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Louvers: swing up and down');
  });

  test('a unit that sets its side-to-side louvers apart has a choice per direction, each with its own call', async ({
    house,
  }) => {
    await house.setState('climate.heat_pump', {
      ...UNIT,
      attributes: {
        ...UNIT.attributes,
        swing_modes: ['vertical', 'horizontal', 'Vertical_1', 'Vertical_7', 'Horizontal_3'],
        swing_mode: 'Vertical_7',
        swing_horizontal_modes: ['horizontal', 'Horizontal_1', 'Horizontal_3'],
        swing_horizontal_mode: 'Horizontal_3',
      },
    });
    const vertical = controls(house).getByRole('radiogroup', {name: 'Vertical louver position'});
    const horizontal = controls(house).getByRole('radiogroup', {name: 'Horizontal louver position'});
    await expect(vertical.getByRole('radio')).toHaveText(['Swing', 'Position 1', 'Position 7']);
    await expect(vertical.getByRole('radio', {checked: true})).toHaveText('Position 7');
    await expect(horizontal.getByRole('radio', {checked: true})).toHaveText('Position 3');
    await expect(controls(house).getByRole('radiogroup', {name: 'Louver position', exact: true})).toHaveCount(0);
    await horizontal.getByRole('radio', {name: 'Swing'}).click();
    await expectCall(
      house,
      /^climate\.set_swing_horizontal_mode \{"entity_id":"climate\.heat_pump","swing_horizontal_mode":"horizontal"\}$/,
    );
    await expect(house.root().locator('#toast')).toHaveText('Horizontal louvers: swing');
    await vertical.getByRole('radio', {name: 'Position 1'}).click();
    await expectCall(house, /^climate\.set_swing_mode \{"entity_id":"climate\.heat_pump","swing_mode":"Vertical_1"\}$/);
  });

  // a long list of positions would not fit a row of buttons: it stays the select it was
  test('a unit with many louver positions keeps a select, with its own call', async ({house}) => {
    const swing = ['off', 'Vertical_1', 'Vertical_2', 'Vertical_3', 'Vertical_4', 'Vertical_5'];
    await house.setState('climate.heat_pump', {...UNIT, attributes: {...UNIT.attributes, swing_modes: swing}});
    const select = controls(house).getByLabel('Louver position');
    await expect(select.locator('option')).toHaveCount(6);
    await expect(controls(house).getByRole('radiogroup', {name: 'Louver position'})).toHaveCount(0);
    await select.selectOption('Vertical_4');
    await expectCall(house, /^climate\.set_swing_mode \{"entity_id":"climate\.heat_pump","swing_mode":"Vertical_4"\}$/);
  });

  test('its groups wear the mode’s colour: heat’s while it heats, cool’s in cool mode, none while it is automatic and idle', async ({
    house,
  }) => {
    const thumbTone = (index: number) =>
      controls(house)
        .locator('hp-seg')
        .nth(index)
        .locator('.thumb')
        .evaluate(el => el.style.getPropertyValue('--hp-tone'));
    await expect.poll(() => thumbTone(0)).toBe('var(--tile-glow-heat)');
    await expect.poll(() => thumbTone(1)).toBe('var(--tile-glow-heat)');
    await house.setState('climate.heat_pump', {
      state: 'heat_cool',
      attributes: {...UNIT.attributes, hvac_action: 'idle'},
    });
    await expect.poll(() => thumbTone(0)).toBe('');
    // a tap shows its mode at once, before the unit says it
    await controls(house).locator('hp-seg').first().getByRole('radio', {name: 'Cool'}).click();
    await expect.poll(() => thumbTone(0)).toBe('var(--tile-glow-cool)');
    await expect.poll(() => thumbTone(2)).toBe('var(--tile-glow-cool)');
  });

  test('a mode with no target has no stepper, and off has no fan, preset or louvers', async ({house}) => {
    const radios = controls(house).locator('hp-seg').first().getByRole('radio');
    await radios.nth(3).click();
    await expect(controls(house).locator('hp-stepper'), 'dry has no target').toHaveCount(0);
    await expect(controls(house).locator('hp-seg')).toHaveCount(4);
    await radios.nth(0).click();
    await expect(controls(house).locator('hp-seg'), 'off leaves the modes alone').toHaveCount(1);
    await expect(controls(house).locator('select')).toHaveCount(0);
  });

  test('offline it says so and has no control', async ({house}) => {
    await house.setState('climate.heat_pump', {state: 'unavailable'});
    await expect(controls(house)).toContainText("The heat pump is offline, so it can't be adjusted right now.");
    await expect(controls(house).locator('hp-seg, hp-stepper, select')).toHaveCount(0);
  });

  // Material keeps its sheet, its gauge and its target stepper on a tablet
  test.describe('under Material', () => {
    test.use({
      houseOpts: {
        cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}},
        design: 'material',
      },
    });

    test('its target stepper sends one call for a burst of taps', async ({house}) => {
      const target = controls(house).locator('hp-stepper[aria-label="Target"]');
      await expect(target.locator('.sv b')).toHaveText('22.0°');
      for (let tap = 0; tap < 3; tap++) await target.getByRole('button', {name: 'Raise target'}).click();
      await expect(target.locator('.sv b')).toHaveText('23.5°');
      await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.heat_pump","temperature":23\.5\}$/);
      await expectOneSetpoint(house, 'three taps are one call');
    });
  });
});

// a unit with seven modes (#481, ADR 0037): under Material the first four are the connected group and the rest are behind "More", a menu; Liquid Glass keeps the one row
const SEVEN = {
  state: 'heat',
  attributes: {
    hvac_action: 'heating',
    current_temperature: 19.5,
    temperature: 22,
    min_temp: 16,
    max_temp: 30,
    hvac_modes: ['off', 'heat', 'cool', 'dry', 'fan_only', 'auto', 'eco'],
    fan_modes: ['quiet', 'low', 'auto'],
    fan_mode: 'auto',
  },
};
const SEVEN_MODES = {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}};
const SET_AUTO = /^climate\.set_hvac_mode \{"entity_id":"climate\.heat_pump","hvac_mode":"auto"\}$/;
const SET_FAN = /^climate\.set_hvac_mode \{"entity_id":"climate\.heat_pump","hvac_mode":"fan_only"\}$/;

test.describe('a heat pump with seven modes, on a tablet', () => {
  const modes = (house: House) => controls(house).locator('hp-seg').first();
  const more = (house: House) => modes(house).getByRole('button', {name: /^More modes/});
  const menu = (house: House) => modes(house).getByRole('menu', {name: 'More modes'});

  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.setState('climate.heat_pump', SEVEN);
    await house.tab('climate');
    await item(house, 'hp').click(CORNER);
  });

  test.describe('under Liquid Glass', () => {
    test.use({houseOpts: {cfg: SEVEN_MODES}});

    test('every mode is a radio in the one row, and there is no More button', async ({house}) => {
      await expect(modes(house).getByRole('radio')).toHaveCount(7);
      await expect(more(house)).toHaveCount(0);
    });
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: SEVEN_MODES, design: 'material'}});

    test('four radios and a More button; its menu holds the other three, and a pick chooses it and shows it on More', async ({
      house,
    }) => {
      await expect(modes(house).getByRole('radio')).toHaveText(['Off', 'Heat', 'Cool', 'Dry']);
      await expect(modes(house).getByRole('radiogroup')).toHaveAccessibleName('Heat pump mode');
      await expect(more(house)).toHaveAccessibleName('More modes');
      await expect(more(house)).toHaveAttribute('aria-expanded', 'false');
      await more(house).click();
      await expect(menu(house)).toBeVisible();
      await expect(more(house)).toHaveAttribute('aria-expanded', 'true');
      const items = menu(house).getByRole('menuitemradio');
      await expect(items).toHaveText(['Fan', 'Auto', 'Eco']);
      await expect(menu(house).getByRole('menuitemradio', {checked: true})).toHaveCount(0);
      await items.nth(1).click();
      await expectCall(house, SET_AUTO);
      await expect(menu(house)).toBeHidden();
      // the choice is behind More: its word is the button's, drawn chosen, and the menu has it checked
      await expect(more(house)).toHaveText('Auto');
      await expect(more(house)).toHaveAccessibleName('More modes, Auto');
      await expect(more(house)).toHaveAttribute('data-chosen', '');
      await expect(modes(house).getByRole('radio', {checked: true})).toHaveCount(0);
      await more(house).click();
      await expect(menu(house).getByRole('menuitemradio', {checked: true})).toHaveText('Auto');
    });

    test('the arrows run across all seven: one into the overflow chooses it, ArrowDown on More opens the menu and Escape closes it', async ({
      house,
    }) => {
      await modes(house).getByRole('radio').nth(3).focus();
      await house.page.keyboard.press('ArrowRight');
      await expectCall(house, SET_FAN);
      await expect(more(house)).toBeFocused();
      await expect(more(house)).toHaveText('Fan');
      await expect(menu(house)).toBeHidden();
      await house.page.keyboard.press('ArrowDown');
      await expect(menu(house)).toBeVisible();
      await expect(menu(house).getByRole('menuitemradio', {name: 'Fan'})).toBeFocused();
      await house.page.keyboard.press('ArrowDown');
      await house.page.keyboard.press('Enter');
      await expectCall(house, SET_AUTO);
      await expect(menu(house)).toBeHidden();
      await expect(more(house)).toBeFocused();
      await house.page.keyboard.press('Enter');
      await expect(menu(house)).toBeVisible();
      await house.page.keyboard.press('Escape');
      await expect(menu(house)).toBeHidden();
      await expect(more(house)).toBeFocused();
    });
  });
});

test.describe('a heat pump with seven modes under Material, on a phone', () => {
  test.use({houseOpts: {cfg: SEVEN_MODES, design: 'material'}});

  test('Escape in the menu closes only the menu, not the sheet the group is in, and the focus returns to More', async ({
    house,
  }) => {
    phoneOnly();
    await house.setState('climate.heat_pump', {...SEVEN, state: 'auto'});
    await house.tab('climate');
    await tile(house, 'hp').click(CORNER);
    const modes = controls(house).locator('hp-seg').first();
    const more = modes.getByRole('button', {name: /^More modes/});
    await expect(more).toHaveAccessibleDescription('Selected: Auto');
    await more.focus();
    await house.page.keyboard.press('Enter');
    const menu = modes.getByRole('menu', {name: 'More modes'});
    await expect(menu).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();
    await expect(sheet(house)).toBeVisible();
    await expect(controls(house)).toBeVisible();
  });
});

// a room's controls and the house's: the quick buttons, the setpoint stepper with the frost guard's rules, and the two buttons that ask in a dialog
test.describe('a room’s and the house’s controls, on a tablet', () => {
  // the card that sets every room: its controls are on the page, not in a sheet
  const allControls = (house: House) => itemOf(house, 'climate:all').locator('hp-climate-controls');

  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.tab('climate');
  });

  // under Liquid Glass the sheet has the dial and the quick buttons; the stepper is Material's (below)
  test('a quick button sends its setpoint and Off is the frost guard; the dial’s keys send one call', async ({
    house,
  }) => {
    await item(house, 'bedroom').click(CORNER);
    const quick = controls(house).locator('.quick button');
    const dial = detail(house).locator('hp-dial [role="slider"]');
    await expect(quick.filter({hasText: '21°'})).toHaveAttribute('aria-pressed', 'true');
    await quick.filter({hasText: 'Off'}).click();
    await expect(quick.filter({hasText: 'Off'})).toHaveAttribute('aria-pressed', 'true');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":5\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Bedroom off');
    await quick.filter({hasText: '22°'}).click();
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    await expect(dial).toHaveAttribute('aria-valuenow', '22');
    await dial.focus();
    for (let key = 0; key < 3; key++) await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '23.5');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":23\.5\}$/);
  });

  test('a thermostat that is unavailable says so and has no control', async ({house}) => {
    await house.setState('climate.garage', {state: 'unavailable'});
    await item(house, 'garage').click(CORNER);
    await expect(controls(house)).toContainText('This thermostat is unavailable');
    await expect(controls(house).locator('hp-stepper, .quick')).toHaveCount(0);
  });

  test('“All off” asks in a dialog and sends nothing; its Turn off sends one call with every room’s id', async ({
    house,
  }) => {
    const dialog = allControls(house).locator('hp-dialog[data-ask="alloff"] dialog');
    await expect(dialog).toBeHidden();
    await allControls(house).getByRole('button', {name: 'All off'}).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('h4')).toHaveText('Turn every room off?');
    await expect(dialog.locator('p')).toHaveText('Each room drops to the 5° frost guard.');
    await house.page.waitForTimeout(300);
    expect(setpoints(house), callsMessage(house, 'the question alone changes nothing')).toEqual([]);
    await dialog.getByRole('button', {name: 'Turn off'}).click();
    await expect(dialog).toBeHidden();
    await expectCall(house, /^climate\.set_temperature /);
    await expectOneSetpoint(house, 'the confirmation is one call');
    const [data] = setpoints(house);
    expect(data.temperature).toBe(5);
    expect([...(data.entity_id as string[])].sort()).toEqual([
      'climate.bedroom',
      'climate.garage',
      'climate.living_room',
      'climate.office',
    ]);
    await expect(house.root().locator('#toast')).toHaveText('All rooms off (5° frost guard)');
  });

  test('“Set all” names its value in the dialog, a stepper changes it, and Set all sends it to every room', async ({
    house,
  }) => {
    const stepper = allControls(house).locator('hp-stepper[aria-label="Set every room to"]');
    const dialog = allControls(house).locator('hp-dialog[data-ask="allset"] dialog');
    await expect(stepper.locator('.sv b')).toHaveText('21.0°');
    await allControls(house).getByRole('button', {name: 'Set all to 21.0°'}).click();
    await expect(dialog.locator('h4')).toHaveText('Set every room to 21.0°?');
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toBeHidden();
    await stepper.getByRole('button', {name: 'Raise set every room to'}).click();
    await expect(stepper.locator('.sv b')).toHaveText('21.5°');
    await allControls(house).getByRole('button', {name: 'Set all to 21.5°'}).click();
    await expect(dialog.locator('h4')).toHaveText('Set every room to 21.5°?');
    await dialog.getByRole('button', {name: 'Set all', exact: true}).click();
    await expectCall(house, /^climate\.set_temperature /);
    await expectOneSetpoint(house, 'the confirmation of Set all is one call');
    expect(setpoints(house)[0]?.temperature).toBe(21.5);
    await expect(house.root().locator('#toast')).toHaveText('All rooms set to 21.5°');
  });

  test('“Set all” is a tint in heat’s tone, “All off” is clear glass, and a room’s quick buttons are clear with the one that is on tinted', async ({
    house,
  }) => {
    const kind = (name: string | RegExp) => allControls(house).getByRole('button', {name});
    await expect(kind(/^Set all to/)).toHaveClass(/btn-tint/);
    await expect(kind('All off')).toHaveClass(/btn-clear/);
    expect(await kind(/^Set all to/).evaluate(el => getComputedStyle(el).getPropertyValue('--btn-tone'))).toBe(
      '#e0643a',
    );
    await item(house, 'bedroom').click(CORNER);
    const quick = controls(house).locator('.quick button');
    await expect(quick.filter({hasText: '21°'})).toHaveClass(/btn-tint/);
    await expect(quick.filter({hasText: '19°'})).toHaveClass(/btn-clear/);
    await expect(quick.first()).toHaveCSS('min-height', '44px');
  });

  test('Cancel, Escape and the backdrop send nothing, and a tap inside the dialog does not close it', async ({
    house,
  }) => {
    const dialog = allControls(house).locator('hp-dialog[data-ask="alloff"] dialog');
    const open = () => allControls(house).getByRole('button', {name: 'All off'}).click();
    await open();
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toBeHidden();
    await open();
    await house.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await open();
    await dialog.locator('p').click();
    await expect(dialog).toBeVisible();
    await house.page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await house.page.waitForTimeout(1300);
    expect(setpoints(house), callsMessage(house, 'a question that was not confirmed')).toEqual([]);
  });

  test('the tab no longer asks for a second tap, and the frost guard’s note stays', async ({house}) => {
    await expect(allControls(house)).not.toContainText('second tap');
    await expect(allControls(house)).not.toContainText('Tap again');
    await expect(allControls(house)).toContainText('Off means the 5° frost guard');
  });

  test('the dialog open has no serious or critical accessibility finding', async ({house}) => {
    await allControls(house).getByRole('button', {name: 'All off'}).click();
    await expect(allControls(house).locator('hp-dialog[data-ask="alloff"] dialog')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  // Material keeps its sheet, its gauge and its setpoint stepper on a tablet
  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

    test('five taps on + are one climate.set_temperature, at the last value, and the value shows at once', async ({
      house,
    }) => {
      await item(house, 'bedroom').click(CORNER);
      const stepper = controls(house).locator('hp-stepper[aria-label="Setpoint"]');
      await expect(stepper.locator('.sv b')).toHaveText('21.0°');
      for (let tap = 0; tap < 5; tap++) await stepper.getByRole('button', {name: 'Raise setpoint'}).click();
      await expect(stepper.locator('.sv b'), 'shown before it is sent').toHaveText('23.5°');
      await expect(controls(house).locator('.quick button[aria-pressed="true"]')).toHaveCount(0);
      await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":23\.5\}$/);
      await expectOneSetpoint(house, 'five taps are one call');
      await expect(house.root().locator('#toast')).toHaveText('Bedroom set to 23.5°');
    });

    test('a quick button sends its setpoint, Off is the frost guard, and a step up from off is 15', async ({house}) => {
      await item(house, 'bedroom').click(CORNER);
      const quick = controls(house).locator('.quick button');
      await expect(quick.filter({hasText: '21°'})).toHaveAttribute('aria-pressed', 'true');
      await quick.filter({hasText: 'Off'}).click();
      await expect(quick.filter({hasText: 'Off'})).toHaveAttribute('aria-pressed', 'true');
      const stepper = controls(house).locator('hp-stepper[aria-label="Setpoint"]');
      await expect(stepper.locator('.sv b')).toHaveText('Off');
      await expect(stepper.getByRole('button', {name: 'Lower setpoint'})).toBeDisabled();
      await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":5\}$/);
      await expect(house.root().locator('#toast')).toHaveText('Bedroom off');
      await stepper.getByRole('button', {name: 'Raise setpoint'}).click();
      await expect(stepper.locator('.sv b')).toHaveText('15.0°');
      await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":15\}$/);
      await quick.filter({hasText: '22°'}).click();
      await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    });
  });
});

// the heater each room's tile draws (spec 43, Controls 14): central heating is a thermostat, any other room a baseboard until an admin chooses another picture, for every screen. The choice is behind the gear in the sheet's
// header ("Settings"), not in the sheet's body
test.describe('the picture of a heating tile', () => {
  const gear = (house: House) => pane(house).getByRole('button', {name: 'Settings'});
  const menu = (house: House) => pane(house).getByRole('menu', {name: 'Picture'});
  const options = (house: House) => menu(house).getByRole('menuitemradio');

  test.describe('as an admin', () => {
    test.beforeEach(async ({house}) => {
      await house.tab('climate');
    });

    test('a room with no choice is a baseboard', async ({house}) => {
      for (const room of ['bedroom', 'garage', 'living_room', 'office'])
        await expect(tileHost(house, room)).toHaveAttribute('object', 'baseboard');
    });

    test('the sheet of a room has no Picture row in its body: the choice is behind a gear in its header', async ({
      house,
    }) => {
      await tile(house, 'bedroom').click(CORNER);
      await expect(controls(house)).toBeVisible();
      await expect(controls(house).locator('.clbl', {hasText: 'Picture'})).toHaveCount(0);
      await expect(controls(house).locator('hp-seg')).toHaveCount(0);
      await expect(gear(house)).toBeVisible();
      await expect(gear(house)).toHaveAttribute('aria-haspopup', 'menu');
      await expect(gear(house)).toHaveAttribute('aria-expanded', 'false');
      await expect(menu(house)).toBeHidden();
      // beside Close, in the sheet's header
      const close = await sheet(house).getByRole('button', {name: 'Close'}).boundingBox();
      const box = await gear(house).boundingBox();
      expect(box!.y).toBeLessThan(close!.y + close!.height);
      expect(box!.x + box!.width).toBeLessThanOrEqual(close!.x + 1);
    });

    test('the gear opens the choice, a tap saves it for every screen, redraws the tile, closes the menu and gives the focus back', async ({
      house,
    }) => {
      await tile(house, 'bedroom').click(CORNER);
      await gear(house).click();
      await expect(gear(house)).toHaveAttribute('aria-expanded', 'true');
      await expect(menu(house)).toBeVisible();
      await expect(options(house)).toHaveText(['Baseboard', 'Convector', 'Radiator', 'Thermostat']);
      await expect(options(house).first()).toHaveAttribute('aria-checked', 'true');
      await expect(options(house).first()).toBeFocused();
      await options(house).nth(1).click();
      await expect
        .poll(() => house.ws.at(-1))
        .toEqual({type: 'frontend/set_system_data', key: 'home_panel', value: {pictures: {bedroom: 'convector'}}});
      await expect(menu(house)).toBeHidden();
      await expect(gear(house)).toHaveAttribute('aria-expanded', 'false');
      await expect(gear(house)).toBeFocused();
      await expect(house.root().locator('#toast')).toHaveText('Picture saved');
      await expect(tileHost(house, 'bedroom')).toHaveAttribute('object', 'convector');
      await expect(tileHost(house, 'office')).toHaveAttribute('object', 'baseboard');
      // the choice is the one pressed when the menu is opened again
      await gear(house).click();
      await expect(options(house).nth(1)).toHaveAttribute('aria-checked', 'true');
      await expect(options(house).first()).toHaveAttribute('aria-checked', 'false');
    });

    test('the keys work: Enter opens the menu on the choice, the arrows move, Escape closes it, the focus returns, and the sheet stays', async ({
      house,
    }) => {
      await tile(house, 'bedroom').click(CORNER);
      await gear(house).focus();
      await house.page.keyboard.press('Enter');
      await expect(menu(house)).toBeVisible();
      await expect(options(house).first()).toBeFocused();
      await house.page.keyboard.press('ArrowDown');
      await expect(options(house).nth(1)).toBeFocused();
      await house.page.keyboard.press('Escape');
      await expect(menu(house)).toBeHidden();
      await expect(gear(house)).toBeFocused();
      await expect(gear(house)).toHaveAttribute('aria-expanded', 'false');
      await expect(sheet(house)).toHaveAttribute('open', '');
      // ArrowDown on the button opens it too, and Enter on an entry chooses it
      await house.page.keyboard.press('ArrowDown');
      await expect(menu(house)).toBeVisible();
      await house.page.keyboard.press('ArrowDown');
      await house.page.keyboard.press('ArrowDown');
      await house.page.keyboard.press('Enter');
      await expect
        .poll(() => house.ws.at(-1))
        .toEqual({type: 'frontend/set_system_data', key: 'home_panel', value: {pictures: {bedroom: 'radiator'}}});
      await expect(gear(house)).toBeFocused();
    });

    test('the sheet with the menu open has no serious or critical accessibility finding', async ({house}) => {
      await tile(house, 'bedroom').click(CORNER);
      await gear(house).click();
      await expect(menu(house)).toBeVisible();
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    });

    test('a save merges into what the house has now: a picture another screen chose meanwhile stays', async ({
      house,
    }) => {
      await tile(house, 'bedroom').click(CORNER);
      await gear(house).click();
      await expect(options(house).first()).toHaveAttribute('aria-checked', 'true');
      // another screen saves the office's picture after this one read the house's value
      await house.page.evaluate(() => {
        window.SYSDATA = {home_panel: {pictures: {office: 'radiator'}, future: 1}};
      });
      await options(house).nth(1).click();
      await expect
        .poll(() => house.ws.at(-1))
        .toEqual({
          type: 'frontend/set_system_data',
          key: 'home_panel',
          value: {pictures: {office: 'radiator', bedroom: 'convector'}, future: 1},
        });
    });

    test('the house’s sheet has no gear, and no Picture row', async ({house}) => {
      await tile(house, 'house').click(CORNER);
      await expect(pane(house).locator('hp-climate-controls')).toBeVisible();
      await expect(gear(house)).toHaveCount(0);
      await expect(pane(house).locator('hp-climate-controls .clbl', {hasText: 'Picture'})).toHaveCount(0);
    });
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

    test('the gear is “Réglages” and its menu is the image’s', async ({house}) => {
      await house.tab('climate');
      await tile(house, 'bedroom').click(CORNER);
      await pane(house).getByRole('button', {name: 'Réglages'}).click();
      await expect(pane(house).getByRole('menu', {name: 'Image'}).getByRole('menuitemradio')).toHaveText([
        'Plinthe',
        'Convecteur',
        'Radiateur',
        'Thermostat',
      ]);
    });
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

    test('the gear is there too, and a choice saves', async ({house}) => {
      await house.tab('climate');
      await tile(house, 'bedroom').click(CORNER);
      await expect(controls(house).locator('hp-seg')).toHaveCount(0);
      await gear(house).click();
      await expect(options(house)).toHaveText(['Baseboard', 'Convector', 'Radiator', 'Thermostat']);
      await options(house).nth(3).click();
      await expect
        .poll(() => house.ws.at(-1))
        .toEqual({type: 'frontend/set_system_data', key: 'home_panel', value: {pictures: {bedroom: 'thermostat'}}});
      await expect(gear(house)).toBeFocused();
    });
  });

  test.describe('with a heat pump', () => {
    test.use({
      houseOpts: {cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}}},
    });

    test('its sheet has no gear: it has no choice to make', async ({house}) => {
      await house.setState('climate.heat_pump', {
        state: 'heat',
        attributes: {hvac_action: 'heating', current_temperature: 19.5, temperature: 22, min_temp: 16, max_temp: 30},
      });
      await house.tab('climate');
      await item(house, 'hp').click(CORNER);
      await expect(detail(house).locator('h3')).toHaveText('Heat pump');
      await expect(gear(house)).toHaveCount(0);
    });
  });

  test.describe('with a choice saved, as someone who is not an admin', () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        admin: false,
        sysdata: {home_panel: {pictures: {bedroom: 'radiator', office: 'nonsense'}}},
      },
    });

    test('the tile draws the saved picture, a bad one is a baseboard, and the sheet has no gear', async ({house}) => {
      await house.tab('climate');
      await expect(tileHost(house, 'bedroom')).toHaveAttribute('object', 'radiator');
      await expect(tileHost(house, 'office')).toHaveAttribute('object', 'baseboard');
      await tile(house, 'bedroom').click(CORNER);
      await expect(controls(house)).toBeVisible();
      await expect(gear(house)).toHaveCount(0);
      await expect(controls(house).locator('.clbl', {hasText: 'Picture'})).toHaveCount(0);
    });
  });
});

// the thermostat's sheet under Liquid Glass (spec 43, Controls 14): on a tablet the dial is as large as its column and the screen's height allow and fills the left side, with its quick buttons under it, and the three figures,
// the chart and the note are the right side; the phone keeps its one column, the dial first and the history under it; Material keeps its single column
test.describe('the climate sheet’s two columns', () => {
  const sides = async (house: House) => {
    const box = async (loc: ReturnType<typeof detail>) => (await loc.boundingBox())!;
    return {
      width: house.page.viewportSize()!.width,
      dial: await box(detail(house).locator('hp-dial .dial')),
      quick: await box(controls(house).locator('.quick')),
      figures: await box(detail(house).locator('.tiles')),
      chart: await box(detail(house).locator('hp-chart').first()),
      head: await box(detail(house).locator('.big').first()),
    };
  };

  test('on a tablet: the dial is on the left, at least 40% of the screen wide, with the quick buttons under it; the figures and the chart are on the right', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    await expect(charts(house)).toHaveCount(1);
    const {width, dial, quick, figures, chart, head} = await sides(house);
    expect(dial.x + dial.width).toBeLessThanOrEqual(width / 2 + 24);
    expect(dial.width).toBeGreaterThanOrEqual(width * 0.4);
    expect(Math.abs(dial.height - dial.width)).toBeLessThan(2);
    // under the dial, in its column
    expect(quick.y).toBeGreaterThan(dial.y + dial.height * 0.7);
    expect(quick.x + quick.width).toBeLessThanOrEqual(width / 2 + 24);
    // the figures side by side on the right, the chart under them
    expect(figures.x).toBeGreaterThanOrEqual(width / 2);
    expect(chart.x).toBeGreaterThanOrEqual(width / 2);
    expect(chart.y).toBeGreaterThan(figures.y + figures.height);
    await expect(tileFigures(house)).toHaveCount(3);
    const rows = await detail(house)
      .locator('.tile')
      .evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().y)));
    expect(new Set(rows).size).toBe(1);
    // the room's name and state stay at the top, over both columns, and the dial is still the setpoint's slider
    expect(head.y).toBeLessThan(dial.y);
    await expect(detail(house).locator('.big .status')).toContainText('Heating to 21');
    await expect(detail(house).locator('hp-dial [role="slider"]')).toBeVisible();
    // the whole sheet fits: no scrolling to reach the dial and its buttons
    expect(quick.y + quick.height).toBeLessThanOrEqual(house.page.viewportSize()!.height);
  });

  // the height the dial may take is the screen's less what is above and under it: on other tablets than 1180 by 820, lying or standing, it is still large and the quick buttons are still on the first screen
  for (const size of [
    {width: 1024, height: 768},
    {width: 1366, height: 1024},
    {width: 1024, height: 600},
  ])
    test(`on a ${size.width} by ${size.height} tablet: two columns, a large dial and its quick buttons on the first screen`, async ({
      house,
    }) => {
      tabletOnly();
      await house.page.setViewportSize(size);
      await house.tab('climate');
      await tile(house, 'bedroom').click(CORNER);
      await expect(charts(house)).toHaveCount(1);
      const {width, dial, quick, figures} = await sides(house);
      expect(dial.x + dial.width).toBeLessThanOrEqual(width / 2 + 24);
      expect(dial.width).toBeGreaterThanOrEqual(Math.min(width * 0.4, size.height - 340));
      expect(dial.width, 'never smaller than the phone’s').toBeGreaterThanOrEqual(259);
      expect(figures.x).toBeGreaterThanOrEqual(width / 2);
      expect(quick.y + quick.height).toBeLessThanOrEqual(size.height);
      expect(await house.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

  test('on a tablet held upright: one column, the dial larger than the phone’s, the quick buttons on the first screen and the figures under them', async ({
    house,
  }) => {
    tabletOnly();
    await house.page.setViewportSize({width: 768, height: 1024});
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    await expect(charts(house)).toHaveCount(1);
    const {width, dial, quick, figures, chart} = await sides(house);
    expect(dial.width).toBeGreaterThanOrEqual(480);
    expect(dial.x + dial.width / 2).toBeCloseTo(width / 2, -1);
    expect(quick.y).toBeGreaterThan(dial.y + dial.height * 0.7);
    expect(quick.y + quick.height).toBeLessThanOrEqual(1024);
    expect(figures.y).toBeGreaterThan(quick.y + quick.height);
    expect(figures.width).toBeGreaterThan(width * 0.8);
    expect(chart.y).toBeGreaterThan(figures.y + figures.height);
  });

  // the gear and Close are one group in the sheet's header: where the header runs out of room they go to the next row together, at its end, and Close is never alone
  test('on a narrow tablet the gear and Close stay side by side, at the end of the header', async ({house}) => {
    tabletOnly();
    await house.page.setViewportSize({width: 768, height: 1024});
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    const close = (await sheet(house).getByRole('button', {name: 'Close'}).boundingBox())!;
    const gearBox = (await pane(house).getByRole('button', {name: 'Settings'}).boundingBox())!;
    expect(Math.abs(gearBox.y - close.y)).toBeLessThan(4);
    expect(gearBox.x + gearBox.width).toBeLessThan(close.x);
    const panel = (await sheet(house).locator('.panel').boundingBox())!;
    expect(panel.x + panel.width - (close.x + close.width)).toBeLessThan(48);
  });

  // the two columns change nothing in how the sheet goes: a drag down from the heading closes it, and a press on the gear in the same header is the gear's, not a drag
  test('on a tablet a drag down from the heading closes the two-column sheet; a press on the gear does not drag it', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    await expect(detail(house).locator('.cdet')).toHaveClass(/split/);
    await sheet(house)
      .locator('.panel')
      .evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    const panel = (await sheet(house).locator('.panel').boundingBox())!;
    const drag = async (from: {x: number; y: number}) => {
      await house.page.mouse.move(from.x, from.y);
      await house.page.mouse.down();
      for (let i = 1; i <= 10; i++) {
        await house.page.mouse.move(from.x, from.y + (panel.height * 0.5 * i) / 10);
        await house.page.waitForTimeout(30);
      }
      await house.page.waitForTimeout(150);
      await house.page.mouse.up();
    };
    const gearBox = (await pane(house).getByRole('button', {name: 'Settings'}).boundingBox())!;
    await drag({x: gearBox.x + gearBox.width / 2, y: gearBox.y + gearBox.height / 2});
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect.poll(async () => (await sheet(house).locator('.panel').boundingBox())!.y).toBeLessThanOrEqual(48);
    const heading = (await sheet(house).locator('h2').boundingBox())!;
    await drag({x: heading.x + 20, y: heading.y + heading.height / 2});
    await expect(sheet(house)).toHaveCount(0);
  });

  test('on a tablet the dial stays in view while the right side scrolls', async ({house}) => {
    tabletOnly();
    await house.page.setViewportSize({width: 1180, height: 600});
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    await expect(charts(house)).toHaveCount(1);
    const before = (await detail(house).locator('hp-dial .dial').boundingBox())!;
    await detail(house).locator('.note').scrollIntoViewIfNeeded();
    const after = (await detail(house).locator('hp-dial .dial').boundingBox())!;
    expect(after.y + after.height).toBeGreaterThan(0);
    expect(after.y).toBeLessThan(house.page.viewportSize()!.height);
    expect(after.width).toBeCloseTo(before.width, 0);
  });

  test('on a phone: one column, the dial first and the figures and the chart under it', async ({house}) => {
    phoneOnly();
    await house.tab('climate');
    await tile(house, 'bedroom').click(CORNER);
    await expect(charts(house)).toHaveCount(1);
    const {dial, quick, figures, chart} = await sides(house);
    expect(dial.width).toBeLessThanOrEqual(262);
    expect(quick.y).toBeGreaterThan(dial.y);
    expect(figures.y).toBeGreaterThan(quick.y + quick.height);
    expect(chart.y).toBeGreaterThan(figures.y + figures.height);
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

    test('on a tablet: one column, the gauge, the figures and the chart under the controls', async ({house}) => {
      tabletOnly();
      await house.tab('climate');
      await tile(house, 'bedroom').click(CORNER);
      await expect(detail(house).locator('.cdet')).not.toHaveClass(/split/);
      const quick = (await controls(house).locator('.quick').boundingBox())!;
      const figures = (await detail(house).locator('.tiles').boundingBox())!;
      expect(figures.y).toBeGreaterThan(quick.y + quick.height - 1);
      // Material's narrower sheet has no room for the gear and Close beside the range: they go to the next row together, at its end
      const close = (await sheet(house).getByRole('button', {name: 'Close'}).boundingBox())!;
      const gearBox = (await pane(house).getByRole('button', {name: 'Settings'}).boundingBox())!;
      expect(Math.abs(gearBox.y + gearBox.height / 2 - (close.y + close.height / 2))).toBeLessThan(4);
      expect(gearBox.x + gearBox.width).toBeLessThan(close.x);
    });
  });
});

// the phone's dial (spec 43, Controls 9): the arc and the figure in the unit's tone, the knob that grows while it is held, and a tick in the hand at each half degree
test.describe('the dial’s knob and arc, on a phone', () => {
  const WITH_PUMP = {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}};
  test.use({houseOpts: {cfg: WITH_PUMP}});
  const HEAT = 'rgb(224, 100, 58)';
  const COOL = 'rgb(60, 130, 220)';
  const UNIT = {
    state: 'cool',
    attributes: {
      hvac_action: 'cooling',
      current_temperature: 25,
      temperature: 23,
      min_temp: 16,
      max_temp: 30,
      hvac_modes: ['off', 'heat', 'cool', 'heat_cool'],
    },
  };
  const dial = (house: House) => detail(house).locator('hp-dial');
  const arc = (house: House) => dial(house).locator('.dact');
  const figure = (house: House) => dial(house).locator('.dialc b');
  const open = async (house: House, key: string) => {
    phoneOnly();
    await house.tab('climate');
    await tile(house, key).click(CORNER);
    await expect(dial(house).locator('[role="slider"]')).toBeVisible();
  };
  // the setpoint under a pointer, as the drag tests above place it: 270 degrees round from 135 on the 5 to 30 scale
  const pointerAt = async (house: House, value: number, lo = 5, hi = 30) => {
    const box = (await dial(house).locator('svg').boundingBox())!;
    const angle = ((135 + ((value - lo) / (hi - lo)) * 270) * Math.PI) / 180;
    return {
      x: box.x + box.width / 2 + Math.cos(angle) * box.width * 0.38,
      y: box.y + box.height / 2 + Math.sin(angle) * box.width * 0.38,
    };
  };
  const listen = (house: House) =>
    house.page.evaluate(() => {
      const heard: string[] = [];
      (window as unknown as {heard: string[]}).heard = heard;
      window.addEventListener('haptic', e => heard.push((e as CustomEvent<string>).detail));
    });
  const heard = (house: House) => house.page.evaluate(() => (window as unknown as {heard: string[]}).heard);

  test('a drag over two degrees ticks four times, once for each half degree, and sends one call when the finger lifts', async ({
    house,
  }) => {
    await open(house, 'bedroom');
    await listen(house);
    const from = await pointerAt(house, 21);
    await house.page.mouse.move(from.x, from.y);
    await house.page.mouse.down();
    for (const value of [21.5, 22, 22.5, 23]) {
      const to = await pointerAt(house, value);
      await house.page.mouse.move(to.x, to.y, {steps: 4});
    }
    await expect(figure(house)).toHaveText('23.0°');
    expect(await heard(house), 'one selection tick for each of the four half degrees, none for a pointer move').toEqual(
      ['selection', 'selection', 'selection', 'selection'],
    );
    expect(setpoints(house), callsMessage(house, 'nothing is sent under the finger')).toEqual([]);
    await house.page.mouse.up();
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":23\}$/);
    await expectOneSetpoint(house, 'a drag is one call');
    expect(await heard(house), 'lifting the finger is not a tick').toHaveLength(4);
  });

  test('a drag to the lowest and the highest setpoint ticks lightly at each end', async ({house}) => {
    await open(house, 'bedroom');
    await listen(house);
    const from = await pointerAt(house, 21);
    await house.page.mouse.move(from.x, from.y);
    await house.page.mouse.down();
    // the highest setpoint is at the bottom right of the arc, the lowest at the bottom left
    const high = await pointerAt(house, 30);
    await house.page.mouse.move(high.x, high.y, {steps: 6});
    await expect(figure(house)).toHaveText('30.0°');
    expect((await heard(house)).at(-1)).toBe('light');
    const low = await pointerAt(house, 5);
    await house.page.mouse.move(low.x, low.y, {steps: 12});
    await expect(figure(house)).toHaveText('Off');
    expect((await heard(house)).at(-1)).toBe('light');
    await house.page.mouse.up();
  });

  test('the knob grows to 1.1 about its centre while it is held, and is the kit’s knob', async ({house}) => {
    await open(house, 'bedroom');
    const knob = dial(house).locator('span.dknob');
    await expect(knob).toHaveCSS('scale', '1');
    await expect(knob).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    expect(await knob.evaluate(el => getComputedStyle(el).boxShadow)).toContain('inset');
    const from = await pointerAt(house, 21);
    await house.page.mouse.move(from.x, from.y);
    await house.page.mouse.down();
    await expect(knob).toHaveCSS('scale', '1.1');
    await house.page.mouse.up();
    await expect(knob).toHaveCSS('scale', '1');
  });

  test('a heating room’s arc is heat’s orange and its figure heat’s ink', async ({house}) => {
    await open(house, 'bedroom');
    await expect(arc(house)).toHaveCSS('stroke', HEAT);
    await expect(figure(house)).toHaveCSS('color', 'rgb(156, 61, 23)');
    await expect(dial(house).locator('.dtrack')).toHaveCSS('stroke', 'rgba(0, 0, 0, 0.06)');
  });

  test('the heat pump cooling has a blue arc and a blue figure, and automatic and idle has both ends', async ({
    house,
  }) => {
    await house.setState('climate.heat_pump', UNIT);
    await open(house, 'hp');
    await expect(arc(house)).toHaveCSS('stroke', COOL);
    await expect(figure(house)).toHaveCSS('color', 'rgb(26, 90, 168)');
    await house.setState('climate.heat_pump', {
      state: 'heat_cool',
      attributes: {...UNIT.attributes, hvac_action: 'idle'},
    });
    await expect(dial(house).locator('linearGradient stop')).toHaveCount(2);
    expect(await arc(house).getAttribute('stroke')).toBe('url(#dialg)');
    await house.setState('climate.heat_pump', {state: 'off', attributes: UNIT.attributes});
    await expect(arc(house)).toHaveCount(0);
  });

  // the owner's ask: the heat pump's drawn air is blue while it cools, on its tile, as the dial is in its sheet
  const air = (house: House) => tileHost(house, 'hp').locator('.obj .lg');
  test('the heat pump’s tile blows blue air while it cools, and warm air while it heats', async ({house}) => {
    phoneOnly();
    await house.setState('climate.heat_pump', UNIT);
    await house.tab('climate');
    await expect(tileHost(house, 'hp')).toHaveAttribute('data-hp-tone', 'cool');
    await expect(air(house)).toHaveCSS('stroke', COOL);
    await expect(air(house)).toHaveCSS('opacity', '1');
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {...UNIT.attributes, hvac_action: 'heating'},
    });
    await expect(air(house)).toHaveCSS('stroke', HEAT);
  });

  test.describe('in the dark theme', () => {
    test.use({houseOpts: {cfg: WITH_PUMP, theme: 'dark'}});

    test('the heat pump’s tile blows the lighter blue while it cools', async ({house}) => {
      phoneOnly();
      await house.setState('climate.heat_pump', UNIT);
      await house.tab('climate');
      await expect(air(house)).toHaveCSS('stroke', 'rgb(92, 158, 232)');
      await expect(air(house)).toHaveCSS('opacity', '1');
    });

    test('cool is a lighter blue, and its figure holds 4.5:1', async ({house}) => {
      await house.setState('climate.heat_pump', UNIT);
      await open(house, 'hp');
      await expect(arc(house)).toHaveCSS('stroke', 'rgb(92, 158, 232)');
      await expect(figure(house)).toHaveCSS('color', 'rgb(125, 180, 245)');
      const {violations} = await new AxeBuilder({page: house.page})
        .include('home-panel')
        .withRules(['color-contrast'])
        .analyze();
      expect(violations.flatMap(v => v.nodes.map(n => JSON.stringify(n.target)))).toEqual([]);
    });
  });

  test('in the light theme the figure of a cooling unit holds 4.5:1', async ({house}) => {
    await house.setState('climate.heat_pump', UNIT);
    await open(house, 'hp');
    const {violations} = await new AxeBuilder({page: house.page})
      .include('home-panel')
      .withRules(['color-contrast'])
      .analyze();
    expect(violations.flatMap(v => v.nodes.map(n => JSON.stringify(n.target)))).toEqual([]);
  });

  // the owner's design keeps its dial: the circle with its outline and the four-colour arc
  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: WITH_PUMP, design: 'material'}});

    test('the dial keeps its circle knob and its gradient', async ({house}) => {
      await open(house, 'bedroom');
      await expect(dial(house).locator('circle.dknob')).toHaveCount(1);
      await expect(dial(house).locator('span.dknob')).toHaveCount(0);
      expect(await arc(house).getAttribute('stroke')).toBe('url(#dialg)');
      await expect(dial(house).locator('linearGradient stop')).toHaveCount(4);
    });
  });
});

// Spec 37's anomaly notes: a line on a room's thermostat tile and under the title of its detail when yesterday's mean temperature stood out from the room's own
// thirty days. The test house's smooth curves give none; the harness bends yesterday's daily statistics of the office's sensor (`bend`), about 5° warmer.
// Before noon, so the recorder's last daily row is today's and the one before it yesterday's.
const NOTE_MORNING = '2026-11-07T08:00:00-05:00';
const OFFICE_T = 'sensor.office_temperature';
const WARMER = /^\d+\.\d° warmer than usual yesterday\.$/;
// the reads of the rooms' daily mean temperatures, which the notes alone ask
const roomMeans = async (house: House) =>
  (await house.asked('recorder/statistics_during_period')).filter(
    m => m.period === 'day' && (m.statistic_ids as string[]).includes(OFFICE_T),
  ).length;

test.describe('a room’s anomaly note, on both shapes', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NOTE_MORNING, bend: {id: OFFICE_T, daysAgo: 1, factor: 1.25}}});

  test('the office’s tile says it was warmer than usual yesterday, and so does its detail; the others say nothing', async ({
    house,
  }) => {
    await house.tab('climate');
    await expect(tileHost(house, 'office').locator('.tnote')).toHaveText(WARMER);
    await expect(tile(house, 'office')).toHaveAttribute('aria-label', /warmer than usual yesterday\.$/);
    await expect(page(house).locator('hp-device-tile .tnote')).toHaveCount(1);
    // four tiles and a sheet ask the one window, which the cache answers once
    expect(await roomMeans(house)).toBe(1);
    await tile(house, 'office').click(CORNER);
    const note = detail(house).locator('hp-note.anote');
    await expect(note).toHaveText(WARMER);
    await expect(note.locator('[aria-live], [tabindex], button')).toHaveCount(0);
    // the detail is a polite live region (a setpoint's change is said); the note is not news to say, so it opts out
    await expect(note).toHaveAttribute('aria-live', 'off');
    expect(await roomMeans(house)).toBe(1);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('a light change gives zero mutations in the Climate page', async ({house}) => {
    await house.tab('climate');
    await expect(tileHost(house, 'office').locator('.tnote')).toHaveText(WARMER);
    await house.mutations.reset();
    await house.setState('light.office_1', {state: 'off'});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('#pane-climate hp-climate-item'), 'mutations').toBe(0);
  });
});

test.describe('anomaly notes on a usual day, and turned off', () => {
  test('the test house’s curves give no note, on the tiles or in a room’s detail', async ({house}) => {
    await house.tab('climate');
    await expect(tileHost(house, 'office').locator('.kind')).toBeVisible();
    await expect.poll(() => roomMeans(house)).toBe(1);
    await expect(page(house).locator('hp-device-tile .tnote')).toHaveCount(0);
    await tile(house, 'office').click(CORNER);
    await expect(detail(house).locator('h3')).toHaveText('Office');
    await expect(detail(house).locator('hp-note')).toHaveCount(0);
  });

  test.describe('with `anomaly_notes: false`', () => {
    test.use({
      houseOpts: {
        cfg: {...FULL_CFG, anomaly_notes: false},
        time: NOTE_MORNING,
        bend: {id: OFFICE_T, daysAgo: 1, factor: 1.25},
      },
    });

    test('no line and no read of the rooms’ daily means', async ({house}) => {
      await house.tab('climate');
      await expect(tileHost(house, 'office').locator('.kind')).toBeVisible();
      await tile(house, 'office').click(CORNER);
      await expect(detail(house).locator('h3')).toHaveText('Office');
      await expect(page(house).locator('hp-device-tile .tnote')).toHaveCount(0);
      await expect(detail(house).locator('hp-note')).toHaveCount(0);
      expect(await roomMeans(house)).toBe(0);
    });
  });
});

// spec 48: a door, window or opening contact left open while the heating it belongs to runs; the pill beside the bar's chips counts the minutes
describe_opening();
function describe_opening() {
  const DOOR = 'binary_sensor.front_door';
  const pill = (house: House) => page(house).locator('hp-climate-opening');
  const open = (house: House, minutes: number) => house.setStateSince(DOOR, {state: 'on'}, minutes * 60_000);

  test.describe('an opening while the heat runs', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
    test.beforeEach(async ({house}) => {
      tabletOnly();
      await house.tab('climate');
    });

    test('the full house has no pill, and a door open less than the open time says nothing', async ({house}) => {
      await expect(pill(house).locator('.chip')).toHaveCount(0);
      expect(await barLayout(house).then(l => l.chips)).toHaveLength(3);
      // the outside is 4.2°, so the open time is 5 minutes
      await open(house, 4);
      await expect(pill(house).locator('.chip')).toHaveCount(0);
    });

    test('says how long the door has been open, then that it was closed, then nothing', async ({house}) => {
      await open(house, 4);
      await house.clock.fastForward(61_000);
      await expect(pill(house).locator('.chip')).toHaveText('Front door open 5 min while the heat runs');
      await expect(pill(house)).toHaveAttribute('data-state', 'open');
      await expect(pill(house).locator('[aria-live], [role="status"]')).toHaveCount(0);
      await house.setStateSince(DOOR, {state: 'off'}, 0);
      await expect(pill(house).locator('.chip')).toHaveText('Last door closed just now');
      await house.clock.fastForward(3 * 60_000);
      await expect(pill(house).locator('.chip')).toHaveText('Last door closed 3 min ago');
      await house.clock.fastForward(7 * 60_000);
      await expect(pill(house).locator('.chip')).toHaveCount(0);
      expect(house.calls).toEqual([]);
    });

    test('has no serious or critical accessibility finding with the pill shown', async ({house}) => {
      await open(house, 12);
      await expect(pill(house).locator('.chip')).toHaveText('Front door open 12 min while the heat runs');
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    });

    test('a door open while its room is idle and no room heats says nothing', async ({house}) => {
      for (const room of ['living_room', 'bedroom']) {
        await house.setState(`climate.${room}`, {attributes: {hvac_action: 'idle'}});
        await house.setState(`sensor.${room}_power`, {state: '0'});
      }
      await open(house, 12);
      await expect(pill(house).locator('.chip')).toHaveCount(0);
    });
  });

  test.describe('with the front door ignored', () => {
    test.use({houseOpts: {cfg: {...FULL_CFG, comfort: {ignore: [DOOR]}}, time: AFTERNOON}});
    test('it is never counted', async ({house}) => {
      tabletOnly();
      await house.tab('climate');
      await open(house, 12);
      await expect(pill(house).locator('.chip')).toHaveCount(0);
    });
  });

  test.describe('with a longer open time', () => {
    test.use({houseOpts: {cfg: {...FULL_CFG, comfort: {open_minutes: 15}}, time: AFTERNOON}});
    test('a door open 12 minutes says nothing, and 15 says so', async ({house}) => {
      tabletOnly();
      await house.tab('climate');
      await open(house, 12);
      await expect(pill(house).locator('.chip')).toHaveCount(0);
      await house.clock.fastForward(3 * 60_000 + 1_000);
      await expect(pill(house).locator('.chip')).toHaveText('Front door open 15 min while the heat runs');
    });
  });
}

// The rooms as one list (a person's view of the page, `dashboard.list`): the toggle at the bar's end draws the thermostat tiles as one card of rows where the first tile was, saves the choice in the person's own user data,
// and a row opens the same detail sheet a tile does. The layout the house saved is never written by it.
test.describe('the rooms as a list', () => {
  const toggle = (house: House) => bar(house).locator('hp-view-toggle button');
  const list = (house: House) => page(house).locator('hp-climate-rooms');
  const rows = (house: House) => list(house).locator('button.row');
  const views = (house: House) =>
    house.ws
      .filter(m => m.type === 'frontend/set_user_data')
      .map(m => (m.value as {views?: Record<string, string>}).views);
  const gridKeys = (house: House) =>
    house
      .root()
      .locator(`${GRID} > [data-key]`)
      .evaluateAll(els => els.map(el => el.getAttribute('data-key')));

  test.beforeEach(async ({house}) => {
    await house.tab('climate');
  });

  test('the toggle draws the rooms as one list where the tiles were, saved as the person’s own, and back again', async ({
    house,
  }) => {
    await expect(toggle(house)).toHaveAccessibleName('Show as a list');
    await expect(toggle(house)).toHaveAttribute('aria-pressed', 'false');
    await toggle(house).click();
    await expect(toggle(house)).toHaveAttribute('aria-pressed', 'true');
    expect(await gridKeys(house)).toEqual([
      'climate:house',
      'climate:rooms',
      'climate:all',
      ...ORDER.filter(key => key.startsWith('climate:figure:')),
      'climate:history',
    ]);
    await expect(list(house)).toHaveAttribute('data-size', 'row');
    await expect(rows(house)).toHaveCount(4);
    await expect(list(house).locator('.name')).toHaveText(['Bedroom', 'Garage', 'Living room', 'Office']);
    await expect.poll(() => views(house).at(-1)).toEqual({climate: 'list'});
    expect(house.ws.filter(m => m.type === 'frontend/set_system_data')).toEqual([]);
    await toggle(house).click();
    await expect(toggle(house)).toHaveAttribute('aria-pressed', 'false');
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect.poll(() => views(house).at(-1)).toEqual({});
  });

  test('a row says the room, its readings and its setpoint, lit while it heats, and opens the room’s detail', async ({
    house,
  }) => {
    await toggle(house).click();
    const bedroom = rows(house).first();
    await expect(bedroom).toHaveAccessibleName(
      /^Bedroom, 20\.8°(, (rising|falling))?, humidity 47%(, (rising|falling))?, set to 21\.0°, heating$/,
    );
    await expect(bedroom.locator('.set')).toHaveClass(/\bheat\b/);
    await expect(rows(house).nth(1).locator('.set')).not.toHaveClass(/\bheat\b/);
    expect((await bedroom.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await rows(house).nth(3).click();
    await expect(sheet(house)).toBeVisible();
    await expect(detail(house).getByRole('heading', {name: 'Office'})).toBeVisible();
  });

  test('the rows scroll sideways together when they are wider than the card', async ({house}) => {
    phoneOnly();
    await toggle(house).click();
    const sizes = await list(house).evaluate(host => {
      const scroll = host.shadowRoot!.querySelector<HTMLElement>('.scroll')!;
      return {scroll: scroll.scrollWidth, client: scroll.clientWidth, swipe: scroll.hasAttribute('data-no-swipe')};
    });
    expect(sizes.scroll).toBeGreaterThan(sizes.client);
    expect(sizes.swipe).toBe(true);
  });

  test('edit mode arranges the tiles, and the toggle is gone while it does', async ({house}) => {
    await toggle(house).click();
    await expect(list(house)).toBeVisible();
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    await expect(list(house)).toHaveCount(0);
    await expect(bar(house).locator('hp-view-toggle')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER);
  });

  test('has no serious or critical accessibility finding with the list shown', async ({house}) => {
    await toggle(house).click();
    await expect(rows(house)).toHaveCount(4);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test.describe('in Québec French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

    test('the toggle and a row speak French', async ({house}) => {
      await expect(toggle(house)).toHaveAccessibleName('Afficher en liste');
      await toggle(house).click();
      await expect(rows(house).first()).toHaveAccessibleName(
        /^.+, 20,8°.*humidité 47.{1,2}%.*réglé à 21,0°, en chauffe$/,
      );
    });
  });
});
