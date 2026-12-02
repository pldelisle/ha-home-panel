// The pinned sensors (spec 31, B14): a figure tile with the name, the value and the unit on Home, or in its room when the config names one; a numeric sensor the
// recorder has statistics for draws a 24-hour sparkline and a text sensor draws none; the history is asked once for each pin, whatever the sensor does.
// The test house with PINS_CFG: the grid power (3 240 W) and the charger's status (Charging) on Home, the water heater's temperature (50 °C) and the car's plug
// (CONNECTED) in the office. Read back: what the screen says.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, PINS_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: PINS_CFG, time: AFTERNOON, frozen: true}});

const home = (house: House) => house.root().locator('hp-devices-home hp-pin-tiles');
const room = (house: House) => house.root().locator('#pane-room hp-pin-tiles');
const tile = (where: ReturnType<typeof home>, id: string) => where.locator(`hp-device-tile[data-entity="${id}"]`);
const state = (where: ReturnType<typeof home>, id: string) => tile(where, id).locator('.state .now:not(.was)');
// the pin's own request: the hourly means and states of this one sensor (Home's tiles ask for the same sensor by the day and by the five minutes)
const statisticsOf = async (house: House, id: string) =>
  (await house.asked('recorder/statistics_during_period')).filter(
    m =>
      m.period === 'hour' &&
      JSON.stringify(m.statistic_ids) === JSON.stringify([id]) &&
      (m.types as string[]).includes('state'),
  );

test.describe('on Home', () => {
  test('a numeric pin says its name, value and unit with a sparkline, a text pin its word with none', async ({
    house,
  }) => {
    await house.tab('home');
    await expect(home(house).locator('h2')).toHaveText('Pinned sensors');
    await expect(home(house).locator('hp-device-tile')).toHaveCount(2);
    await expect(tile(home(house), 'sensor.house_power').locator('.name')).toHaveText('Grid');
    await expect(state(home(house), 'sensor.house_power')).toHaveText('3,240 W');
    await expect(tile(home(house), 'sensor.house_power').locator('svg.spark path.line')).toHaveCount(1);
    await expect(tile(home(house), 'sensor.house_power').locator('svg.spark')).toHaveAttribute(
      'aria-label',
      'Last 24 hours',
    );
    await expect(state(home(house), 'sensor.charger_status')).toHaveText('Charging');
    await expect(tile(home(house), 'sensor.charger_status').locator('svg.spark')).toHaveCount(0);
  });

  test('the pins of a room are not on Home, and the pins of Home are not in the room', async ({house}) => {
    await house.tab('home');
    await expect(tile(home(house), 'sensor.water_heater_temperature')).toHaveCount(0);
    await expect(tile(home(house), 'sensor.fordpass_test_elvehplug')).toHaveCount(0);
    await openRoom(house, 'office');
    await expect(tile(room(house), 'sensor.house_power')).toHaveCount(0);
  });

  test('a new reading draws the figure again and keeps the line, and the history is asked once for the pin', async ({
    house,
  }) => {
    await house.tab('home');
    await expect(state(home(house), 'sensor.house_power')).toHaveText('3,240 W');
    await expect.poll(async () => (await statisticsOf(house, 'sensor.house_power')).length).toBe(1);
    const line = tile(home(house), 'sensor.house_power').locator('svg.spark path.line');
    const before = await line.getAttribute('d');
    for (const watts of ['3300', '3500', '2900']) await house.setState('sensor.house_power', {state: watts});
    await expect(state(home(house), 'sensor.house_power')).toHaveText('2,900 W');
    await expect(line).toHaveAttribute('d', before ?? '');
    expect(await statisticsOf(house, 'sensor.house_power')).toHaveLength(1);
    // the text sensor never asks
    expect(await statisticsOf(house, 'sensor.charger_status')).toHaveLength(0);
  });

  test('a sensor that goes out says Unavailable and draws no line; it comes back with its line', async ({house}) => {
    await house.tab('home');
    const grid = tile(home(house), 'sensor.house_power');
    await expect(grid.locator('svg.spark')).toHaveCount(1);
    await house.setState('sensor.house_power', {state: 'unavailable'});
    await expect(state(home(house), 'sensor.house_power')).toHaveText('Unavailable');
    await expect(grid.locator('svg.spark')).toHaveCount(0);
    await house.setState('sensor.house_power', {state: '3100'});
    await expect(state(home(house), 'sensor.house_power')).toHaveText('3,100 W');
    await expect(grid.locator('svg.spark')).toHaveCount(1);
  });

  test('the section is in French, with the unit after a thin space', async ({house}) => {
    await house.setLanguage('fr');
    await house.tab('home');
    await expect(home(house).locator('h2')).toHaveText('Capteurs épinglés');
    await expect(state(home(house), 'sensor.house_power')).toHaveText('3 240 W');
    await expect(tile(home(house), 'sensor.house_power').locator('svg.spark')).toHaveAttribute(
      'aria-label',
      'Dernières 24 heures',
    );
  });

  test('axe finds nothing', async ({house}) => {
    await house.tab('home');
    await expect(tile(home(house), 'sensor.house_power').locator('svg.spark')).toHaveCount(1);
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.map(v => v.id)).toEqual([]);
  });
});

test.describe('in a room', () => {
  test('the office has its pins as tiles of its grid: a numeric one with a sparkline, a text one without', async ({
    house,
  }) => {
    await openRoom(house, 'office');
    await expect(house.root().locator('#pane-room #hroom > [data-key^="sensor:"]')).toHaveCount(2);
    await expect(room(house).locator('h3')).toHaveCount(0); // a pin of a grid is a tile with no heading over it
    await expect(tile(room(house), 'sensor.water_heater_temperature').locator('.name')).toHaveText('Tank');
    await expect(state(room(house), 'sensor.water_heater_temperature')).toHaveText('50°C');
    await expect(tile(room(house), 'sensor.water_heater_temperature').locator('svg.spark path.line')).toHaveCount(1);
    await expect(tile(room(house), 'sensor.fordpass_test_elvehplug').locator('.name')).toHaveText('Plug');
    await expect(state(room(house), 'sensor.fordpass_test_elvehplug')).toHaveText('CONNECTED');
    await expect(tile(room(house), 'sensor.fordpass_test_elvehplug').locator('svg.spark')).toHaveCount(0);
  });

  test('axe finds nothing', async ({house}) => {
    await openRoom(house, 'office');
    await expect(tile(room(house), 'sensor.water_heater_temperature').locator('svg.spark')).toHaveCount(1);
    const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(results.violations.map(v => v.id)).toEqual([]);
  });
});

test.describe('a house with no pin', () => {
  test.use({houseOpts: {cfg: {people: ['Alex']}, time: AFTERNOON, frozen: true}});

  test('has no pinned section on Home', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('hp-devices-home hp-pin-tiles')).toBeHidden();
  });
});
