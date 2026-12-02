// The water heaters (spec 31, B9): their tile in its room (the Devices subject's room part, which has no tab yet), which says the tank's temperature and mode,
// and the sheet a tap opens, with the target, the operation mode and Away. The test house has the garage's tank (eco, 49° now, 50° asked, 40 to 60,
// modes eco, electric and off, Away off); its Energy power sensor is not a water heater. Read back: the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const TANK = 'water_heater.tank';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House) => room(house).locator(`hp-water-heater-tiles hp-device-tile[data-entity="${TANK}"]`);
const sheet = (house: House) => house.root().locator('hp-water-heater-sheet');
const sent = (house: House) => house.calls.filter(c => c.startsWith('water_heater.'));

test('the garage’s water heater says its temperature and mode; a tap opens its sheet and sends nothing', async ({
  house,
}) => {
  await openRoom(house, 'garage');
  await expect(room(house).locator('hp-water-heater-tiles h3')).toHaveText('Water heaters');
  await expect(room(house).locator('hp-water-heater-tiles hp-device-tile')).toHaveCount(1);
  await expect(tile(house).locator('.state .now')).toHaveText('49° · Eco');
  await tile(house).locator('button.tap').click();
  const target = sheet(house).getByRole('slider', {name: 'Target'});
  await expect(target).toHaveAttribute('aria-valuenow', '50');
  await expect(target).toHaveAttribute('aria-valuetext', '50°');
  // the tank reads 49°, which falls on the scale from 40 to 60: one marker
  await expect(sheet(house).locator('[data-slider="target"] hp-slider .mark')).toHaveCount(1);
  expect(sent(house)).toEqual([]);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('the sheet sets the target, the mode and Away; the tile follows at once', async ({house}) => {
  await openRoom(house, 'garage');
  await tile(house).locator('button.tap').click();
  const target = sheet(house).getByRole('slider', {name: 'Target'});
  await target.focus();
  for (let i = 0; i < 5; i++) await house.page.keyboard.press('ArrowRight');
  await expect(target).toHaveAttribute('aria-valuenow', '55');
  await expectCall(house, /^water_heater\.set_temperature \{"entity_id":"water_heater\.tank","temperature":55\}$/);
  const modes = sheet(house).locator('[data-control="mode"]');
  await expect(modes.getByRole('radio', {name: 'Eco'})).toHaveAttribute('aria-checked', 'true');
  await modes.getByRole('radio', {name: 'Electric'}).click();
  await expectCall(
    house,
    /^water_heater\.set_operation_mode \{"entity_id":"water_heater\.tank","operation_mode":"electric"\}$/,
  );
  await expect(tile(house).locator('.state .now')).toHaveText('49° · Electric');
  await sheet(house).locator('[data-control="away"]').getByRole('switch').click();
  await expectCall(house, /^water_heater\.set_away_mode \{"entity_id":"water_heater\.tank","away_mode":true\}$/);
  await modes.getByRole('radio', {name: 'Off'}).click();
  await expectCall(
    house,
    /^water_heater\.set_operation_mode \{"entity_id":"water_heater\.tank","operation_mode":"off"\}$/,
  );
  await expect(tile(house).locator('.state .now')).toHaveText('Off');
});

test('Escape closes the sheet and the room stays', async ({house}) => {
  await openRoom(house, 'garage');
  await tile(house).locator('button.tap').click();
  await expect(sheet(house)).toHaveCount(1);
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});
