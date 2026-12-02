// The plugs, switches, helpers and fans (spec 31, B6): their tiles in their rooms (the Devices subject's room part, which has no tab yet), a tap
// that turns one on or off at once, the power a plug draws, a fan's slide to a speed, and the fan's sheet with only the controls it supports.
// The test house has the living room's reading-lamp plug (on, 42 W) and its guest-mode helper (off), and the bedroom's ceiling fan (60 %, two
// presets, oscillation and direction); the charger's switch is the car's (FULL_CFG). Read back: the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const FAN = 'fan.bedroom_ceiling_fan';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House, id: string) => room(house).locator(`hp-device-tile[data-entity="${id}"]`);
const sheet = (house: House) => house.root().locator('hp-fan-sheet');

test('the living room’s plug says the power it draws and turns off at once; the helper turns on', async ({house}) => {
  await openRoom(house, 'living_room');
  const switches = room(house).locator('hp-switch-tiles');
  await expect(switches.locator('h3').first()).toHaveText('Plugs and switches'); // each switch is an item of the grid, with its own tiles
  await expect(switches.locator('hp-device-tile')).toHaveCount(2);
  await expect(tile(house, 'switch.charger_pause')).toHaveCount(0);
  const plug = tile(house, 'switch.reading_lamp_plug');
  await expect(plug.locator('.state .now')).toHaveText('On · 42 W');
  await plug.locator('button.tap').click();
  await expectCall(house, /^homeassistant\.turn_off \{"entity_id":"switch\.reading_lamp_plug"\}$/);
  await expect(plug.locator('.state .now')).toHaveText('Off');
  await expect(plug.locator('button.details')).toHaveCount(0);
  const helper = tile(house, 'input_boolean.guest_mode');
  await expect(helper.locator('.state .now')).toHaveText('Off');
  await helper.locator('button.tap').click();
  await expectCall(house, /^homeassistant\.turn_on \{"entity_id":"input_boolean\.guest_mode"\}$/);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('the bedroom’s fan says its speed, turns off on a tap, and slides to a speed with the keys', async ({house}) => {
  await openRoom(house, 'bedroom');
  await expect(room(house).locator('hp-fan-tiles h3')).toHaveText('Fans');
  const fan = tile(house, FAN);
  await expect(fan.locator('.state .now')).toHaveText('60%');
  await fan.locator('[role="slider"]').focus();
  await house.page.keyboard.press('End');
  await expectCall(house, /^fan\.set_percentage \{"entity_id":"fan\.bedroom_ceiling_fan","percentage":100\}$/);
  await fan.locator('button.tap').click();
  await expectCall(house, /^fan\.turn_off \{"entity_id":"fan\.bedroom_ceiling_fan"\}$/);
  await expect(fan.locator('.state .now')).toHaveText('Off');
});

test('the fan’s sheet: the switch, the speed, a preset, the oscillation and the direction; the room stays behind it', async ({
  house,
}) => {
  await openRoom(house, 'bedroom');
  await tile(house, FAN).locator('button.details').click();
  const speed = sheet(house).getByRole('slider', {name: 'Speed'});
  await expect(speed).toHaveAttribute('aria-valuenow', '60');
  await expect(speed).toHaveAttribute('aria-valuetext', '60 %');
  await speed.focus();
  await house.page.keyboard.press('ArrowLeft'); // a step of the fan's own, 20
  await expect(speed).toHaveAttribute('aria-valuenow', '40');
  await expectCall(house, /^fan\.set_percentage \{"entity_id":"fan\.bedroom_ceiling_fan","percentage":40\}$/);
  await sheet(house).locator('[data-control="preset"]').getByRole('radio', {name: 'Sleep'}).click();
  await expectCall(house, /^fan\.set_preset_mode \{"entity_id":"fan\.bedroom_ceiling_fan","preset_mode":"sleep"\}$/);
  await sheet(house).locator('[data-control="oscillate"]').getByRole('switch').click();
  await expectCall(house, /^fan\.oscillate \{"entity_id":"fan\.bedroom_ceiling_fan","oscillating":true\}$/);
  await sheet(house).locator('[data-control="direction"]').getByRole('radio', {name: 'Reverse'}).click();
  await expectCall(house, /^fan\.set_direction \{"entity_id":"fan\.bedroom_ceiling_fan","direction":"reverse"\}$/);
  await sheet(house).locator('[data-control="power"]').getByRole('switch').click();
  await expectCall(house, /^fan\.turn_off \{"entity_id":"fan\.bedroom_ceiling_fan"\}$/);
  await expect(room(house)).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});
