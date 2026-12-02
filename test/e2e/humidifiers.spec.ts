// The humidifiers (spec 31, B9): their tiles in their rooms (the Devices subject's room part, which has no tab yet), a tap that turns one on or off at once,
// a slide to a target within its limits, and the sheet's switch, target and modes. The test house has the bedroom's humidifier (on, target 45 %, limits 30
// to 70, modes normal, eco and sleep, 38 % in the room). Read back: the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const HUMIDIFIER = 'humidifier.bedroom_humidifier';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House) => room(house).locator(`hp-humidifier-tiles hp-device-tile[data-entity="${HUMIDIFIER}"]`);
const sheet = (house: House) => house.root().locator('hp-humidifier-sheet');

test('the bedroom’s humidifier says its target and the room’s humidity, and turns off and on with a tap', async ({
  house,
}) => {
  await openRoom(house, 'bedroom');
  await expect(room(house).locator('hp-humidifier-tiles h3')).toHaveText('Humidifiers');
  await expect(tile(house).locator('.state .now')).toHaveText('45%');
  await expect(tile(house)).toContainText('Humidifier · 38% in the room');
  await tile(house).locator('button.tap').click();
  await expectCall(house, /^humidifier\.turn_off \{"entity_id":"humidifier\.bedroom_humidifier"\}$/);
  await expect(tile(house).locator('.state .now')).toHaveText('Off');
  await tile(house).locator('button.tap').click();
  await expectCall(house, /^humidifier\.turn_on \{"entity_id":"humidifier\.bedroom_humidifier"\}$/);
  await expect(tile(house).locator('.state .now')).toHaveText('45%');
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('a slide sets the target, kept within the humidifier’s limits', async ({house}) => {
  await openRoom(house, 'bedroom');
  await tile(house).locator('[role="slider"]').focus();
  await house.page.keyboard.press('End');
  await expectCall(house, /^humidifier\.set_humidity \{"entity_id":"humidifier\.bedroom_humidifier","humidity":70\}$/);
  await expect(tile(house).locator('.state .now')).toHaveText('70%');
  await house.page.keyboard.press('Home');
  await expectCall(house, /^humidifier\.set_humidity \{"entity_id":"humidifier\.bedroom_humidifier","humidity":30\}$/);
});

test('the sheet: the switch, the target and a mode; the room stays behind it', async ({house}) => {
  await openRoom(house, 'bedroom');
  await tile(house).locator('button.details').click();
  const target = sheet(house).getByRole('slider', {name: 'Target'});
  await expect(target).toHaveAttribute('aria-valuenow', '45');
  await expect(
    sheet(house).locator('[data-slider="target"] hp-slider .mark'),
    'the room’s 38 % is a marker',
  ).toHaveCount(1);
  await target.focus();
  await house.page.keyboard.press('PageUp');
  await expect(target).toHaveAttribute('aria-valuenow', '55');
  await expectCall(house, /^humidifier\.set_humidity \{"entity_id":"humidifier\.bedroom_humidifier","humidity":55\}$/);
  await expect(sheet(house).locator('[data-control="mode"]').getByRole('radio', {name: 'Normal'})).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await sheet(house).locator('[data-control="mode"]').getByRole('radio', {name: 'Sleep'}).click();
  await expectCall(house, /^humidifier\.set_mode \{"entity_id":"humidifier\.bedroom_humidifier","mode":"sleep"\}$/);
  await expect(sheet(house).locator('.dnote')).toHaveText('Humidity in the room: 38%');
  await sheet(house).locator('[data-control="power"]').getByRole('switch').click();
  await expectCall(house, /^humidifier\.turn_off \{"entity_id":"humidifier\.bedroom_humidifier"\}$/);
  await expect(room(house)).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});
