// Batteries (spec 31, B11): the house's one tile on Home, drawn only while a battery is low (20 % or less, or a battery binary sensor that is on),
// naming the lowest; a tap opens the list of every battery, lowest first. The test house has five batteries, the kitchen sink's leak sensor's low at 12%.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const tile = (house: House) => house.root().locator('hp-devices-home hp-battery-tiles hp-device-tile');
const sheet = (house: House) => house.root().locator('hp-battery-sheet');
const LOW = 'sensor.kitchen_sink_leak_battery';

test('Home shows one tile naming the lowest battery; a tap opens the list, lowest first, and sends nothing', async ({
  house,
}) => {
  await expect(tile(house)).toHaveCount(1);
  await expect(tile(house).locator('.name')).toHaveText('Kitchen sink leak sensor');
  await expect(tile(house).locator('.state .now')).toHaveText('12%');
  await expect(tile(house)).toContainText('1 battery low');
  await expect(tile(house)).toHaveAttribute('attention', '');
  await tile(house).locator('button.tap').click();
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('5 batteries, lowest first');
  await expect(sheet(house).locator('.brow')).toHaveText([
    'Kitchen sink leak sensor12%',
    'Back door lock64%',
    'Hall motion80%',
    'Front door lock85%',
    'Utility room leak sensor97%',
  ]);
  await expect(sheet(house).locator('.brow.low')).toHaveCount(1);
  expect(house.calls).toEqual([]);
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(tile(house).locator('button.tap')).toBeFocused();
});

test('the tile follows the batteries: gone when none is low, back with a count when two are', async ({house}) => {
  await house.setState(LOW, {state: '55'});
  await expect(tile(house)).toHaveCount(0);
  await house.setState('sensor.back_door_lock_battery', {state: '9'});
  await expect(tile(house)).toHaveCount(1);
  await expect(tile(house).locator('.name')).toHaveText('Back door lock');
  await expect(tile(house).locator('.state .now')).toHaveText('9%');
  await house.setState(LOW, {state: '12'});
  await expect(tile(house)).toContainText('2 batteries low');
  await expect(tile(house).locator('.name')).toHaveText('Back door lock');
});
