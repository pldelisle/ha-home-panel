// Leak sensors (spec 31, B11): their tiles on the Security tab and in their room (Dry, or Leak with the attention glow), and a wet one taking the
// attention on the dock's Security entry, on Home's Security card and in the live pill, until it is dry. The test house has two dry sensors (under the kitchen
// sink and in the utility room): each test here makes the sink's wet. Read back: the screen, and that a tap on a tile sends nothing.
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

// the test house is dry: the sink's sensor is wet from the start
test.beforeEach(async ({house}) => {
  await house.setState(WET, {state: 'on'});
});

const WET = 'binary_sensor.kitchen_sink_leak';
const DRY = 'binary_sensor.utility_leak';
const GRID = '#pane-cams hp-dashboard-pane #hdash-cams';
const tile = (house: House, id: string) => house.root().locator(`${GRID} > [data-key="leak:${id}"] hp-device-tile`);

test('the Security tab shows each sensor as a tile: Leak with the glow, Dry without; a tap opens its history and sends nothing', async ({
  house,
}) => {
  tabletOnly();
  await house.tab('cams');
  await expect(tile(house, WET).locator('.state .now')).toHaveText('Leak');
  await expect(tile(house, WET)).toHaveAttribute('attention', '');
  await expect(tile(house, DRY).locator('.state .now')).toHaveText('Dry');
  await expect(tile(house, DRY)).not.toHaveAttribute('attention');
  // a tap opens the history of the sensor, and nothing is sent
  await tile(house, WET).locator('button.tap').click();
  await expect(house.root().locator('hp-sensor-history hp-sheet h2')).toHaveText('Kitchen sink leak sensor');
  await house.page.waitForTimeout(200);
  expect(house.calls).toEqual([]);
});

test('a wet sensor lights the dock’s Security entry, the live pill and Home’s Security card until it is dry', async ({
  house,
}) => {
  tabletOnly();
  const entry = house.root().locator('#rail #tab-cams');
  await expect(entry).toHaveAttribute('data-alert', '');
  await expect(entry).toHaveAttribute('aria-label', 'Security, Water leak');
  await house.root().locator('hp-live-pill button').first().click();
  await expect(house.root().locator('hp-status-popup')).toContainText('Water leak: Kitchen sink leak sensor');
  await house.page.keyboard.press('Escape');
  const card = house.root().locator('#pane-home hp-security-card');
  await expect(card.locator('.seccard.wet')).toHaveCount(1);
  await expect(card.locator('.hh .right')).toHaveText('Water leak · Kitchen sink leak sensor');

  await house.setState(WET, {state: 'off'});
  await expect(entry).not.toHaveAttribute('data-alert');
  await expect(entry).not.toHaveAttribute('aria-label');
  await expect(card.locator('.seccard.wet')).toHaveCount(0);
  await expect(card.locator('.hh .right')).not.toContainText('Leak');

  await house.setState(DRY, {state: 'on'});
  await expect(entry).toHaveAttribute('aria-label', 'Security, Water leak');
  await expect(card.locator('.hh .right')).toHaveText('Water leak · Utility room leak sensor');
});

test('Home says the leak on a phone too, and the room shows its sensor in its Security part', async ({house}) => {
  await expect(house.root().locator('#pane-home hp-security-card .seccard.wet')).toHaveCount(1);
  await openRoom(house, 'kitchen');
  const room = house.root().locator('#pane-room hp-security-room hp-leak-tiles');
  await expect(room.locator('hp-device-tile')).toHaveAttribute('data-entity', WET);
  await expect(room.locator('hp-device-tile .state .now')).toHaveText('Leak');
});
