// The Lights dashboard (spec 44, Dashboards 5): a bar (`<hp-header-bar>`, the page's one h1) with its chips and the All off pill, then the page grid of `<hp-light-item>`s and cards: a large tile for each room, a small one for each lamp of a room
// that has more than one button, the Adaptive Lighting card and the Scenes row. A tap on a room opens its sheet (the controls first, its history below), a tap on a lamp or on the card a history sheet that leads with a chart.
// The test house has a kitchen (an Island and a Sink, 59 % and off), a living room and an office that Adaptive Lighting runs; four lights are on. The commands the tiles and the sheets send are the old pages' (lights-slide, lights-sheet, lights-links).
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {callsMessage, itemKeys} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

const page = (house: House) => house.root().locator('#pane-lights hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('hp-lights-pane');
const sheet = (house: House) => pane(house).locator('hp-sheet');
const item = (house: House, key: string) => page(house).locator(`#hdash-lights > [data-key="${key}"]`);

const ORDER = [
  'light:kitchen',
  'lamp:light.kitchen_island',
  'lamp:light.kitchen_sink',
  'light:living_room',
  'light:office',
  'lights:al',
  'card:scenes',
];

const barChecks = async (house: House) => {
  await expect(bar(house).getByRole('heading', {level: 1, name: 'Lights'})).toBeVisible();
  await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
  await expect(bar(house).locator('.chip').filter({hasText: ' on'})).toHaveText('4 on');
  await expect(bar(house).locator('.chip').filter({hasText: 'Adaptive'})).toHaveText('Adaptive everywhere');
  await expect(bar(house).locator('hp-lights-all-off button')).toHaveText('All off');
  // no Arrange or Reset order, and no range: the history has its own tabs
  await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
  expect(await itemKeys(house)).toEqual(ORDER);
};

// the history sheets lead with a chart: the sheet's first block holds it
const chartFirst = async (house: House, key: string, selector: string, title: string) => {
  await item(house, key).locator(selector).first().click();
  await expect(sheet(house)).toHaveAttribute('open', '');
  await expect(sheet(house).getByRole('heading', {name: title}).first()).toBeVisible();
  await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
  await sheet(house).locator('.close').click();
  await expect(sheet(house)).toHaveCount(0);
};

test.describe('on a tablet', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await house.tab('lights');
  });

  test('the bar, with its chips and the All off pill, and the items in the default order', async ({house}) => {
    await barChecks(house);
    // a room's tile is large, a lamp's small, the card wide and the scenes a row
    const sizes = await house
      .root()
      .locator('#hdash-lights > [data-key]')
      .evaluateAll(els => els.map(el => el.getAttribute('data-size')));
    expect(sizes).toEqual(['l', 's', 's', 'l', 'l', 'w', 'row']);
  });

  test('a tile says what it did: a room’s name over its state, a lamp’s under its room', async ({house}) => {
    await expect(item(house, 'light:kitchen').locator('.name')).toHaveText('Kitchen');
    await expect(item(house, 'light:kitchen').locator('.state')).toHaveText('59%');
    await expect(item(house, 'light:kitchen').locator('.kind')).toContainText('2 of 3 on');
    await expect(item(house, 'lamp:light.kitchen_island').locator('.kind')).toHaveText('Lights · Kitchen');
    await expect(item(house, 'lamp:light.kitchen_island').locator('.state')).toHaveText('59%');
    await expect(item(house, 'lamp:light.kitchen_sink').locator('.state')).toHaveText('Off');
    await expect(item(house, 'lights:al').locator('hp-chart-card button.tap')).toHaveAccessibleName(
      /^Adaptive Lighting/,
    );
  });

  test('the Adaptive Lighting card draws today’s curve with now marked on it', async ({house}) => {
    const card = item(house, 'lights:al').locator('hp-chart-card');
    await expect(card.locator('.now')).toBeAttached();
    await expect(card.locator('path').first()).toBeVisible();
  });

  test('a tap on each kind of item opens its sheet: the room’s with the controls first and its history below, the lamp’s and the card’s with a chart first', async ({
    house,
  }) => {
    await item(house, 'light:office').locator('hp-device-tile .tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    // the controls first: the pills; the history, under them, is a chart
    await expect(house.root().locator('#lsheet .lpill').first()).toBeVisible();
    const history = pane(house).locator('[slot="history"]');
    await expect(history.getByRole('heading', {name: 'Time on'})).toBeVisible();
    await expect(history.locator('hp-chart .apexcharts-canvas')).toBeAttached();
    await house.root().locator('#sh-light .ldone').click();
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await chartFirst(house, 'lamp:light.kitchen_island', 'hp-device-tile .tap', 'Island');
    await chartFirst(house, 'lights:al', 'hp-chart-card button.tap', 'Adaptive Lighting');
  });

  test('a lamp’s sheet has its chart, then its power and its level, and the controls send the lamp’s own calls', async ({
    house,
  }) => {
    await item(house, 'lamp:light.kitchen_sink').locator('hp-device-tile .tap').click();
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(sheet(house).locator('hp-switch-row')).toHaveCount(1);
    await expect(sheet(house).locator('hp-slider')).toHaveCount(1);
    await sheet(house).locator('hp-switch-row').getByRole('switch').click();
    await expectCall(house, /^light\.toggle \{"entity_id":"light\.kitchen_sink"\}$/);
    expect(
      house.calls.some(c => /island/.test(c)),
      callsMessage(house, 'only the Sink'),
    ).toBe(false);
  });

  test('the Adaptive Lighting sheet has the curve, then the strip with the sun’s marks', async ({house}) => {
    await item(house, 'lights:al').locator('hp-chart-card button.tap').click();
    await expect(sheet(house)).toHaveAttribute('open', '');
    await expect(sheet(house).locator('hp-al-strip')).toBeVisible();
    await expect(sheet(house).locator('hp-chart')).toHaveCount(1);
  });

  test('a lamp’s bulb switches only that lamp, and All off switches every light that is on', async ({house}) => {
    await item(house, 'lamp:light.kitchen_sink').locator('.lbulb').click();
    await expectCall(house, /^light\.toggle \{"entity_id":"light\.kitchen_sink"\}$/);
    expect(
      house.calls.some(c => /island/.test(c)),
      callsMessage(house, 'only the Sink'),
    ).toBe(false);
    await bar(house).locator('hp-lights-all-off button').click();
    await expectCall(house, /^light\.turn_off /);
  });

  test('the bar’s chips follow the lights', async ({house}) => {
    await house.setState('light.office_1', {state: 'off'});
    await expect(bar(house).locator('.chip').filter({hasText: ' on'})).toHaveText('3 on');
    for (const id of ['light.kitchen_island_1', 'light.kitchen_island_2', 'light.living_room_1']) {
      await house.setState(id, {state: 'off'});
    }
    await expect(
      bar(house)
        .locator('.chip')
        .filter({hasText: /on|off/i})
        .first(),
    ).toBeVisible();
  });

  test('has no serious or critical accessibility finding: the bar, the tiles and the cards', async ({house}) => {
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});

test.describe('on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.tab('lights');
  });

  test('the bar and the items, in the default order', async ({house}) => {
    await barChecks(house);
    await expect(sheet(house)).toHaveCount(0);
  });

  test('a tap on a room opens its sheet, control first, full screen, and a tap on a lamp or on the card a history that leads with a chart', async ({
    house,
  }) => {
    await item(house, 'light:office').locator('hp-device-tile .tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    await expect(house.root().locator('#lsheet .lpill').first()).toBeVisible();
    await house.root().locator('#sh-light .ldone').click();
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await chartFirst(house, 'lamp:light.kitchen_sink', 'hp-device-tile .tap', 'Sink');
    await chartFirst(house, 'lights:al', 'hp-chart-card button.tap', 'Adaptive Lighting');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: '2026-11-07T12:00:00-05:00'}});

  test('the bar and the sheets speak French', async ({house}) => {
    await house.tab('lights');
    await expect(bar(house).getByRole('heading', {level: 1})).toHaveText('Lumières');
    await expect(bar(house).locator('.chip').filter({hasText: 'Adaptatif'})).toHaveText('Adaptatif partout');
    await expect(bar(house).locator('hp-lights-all-off button')).toHaveText('Tout éteindre');
    await item(house, 'lights:al').locator('hp-chart-card button.tap').click();
    await expect(sheet(house).getByRole('heading', {name: 'Éclairage adaptatif'}).first()).toBeVisible();
  });
});
