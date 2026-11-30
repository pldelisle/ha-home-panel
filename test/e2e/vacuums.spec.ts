// The robot vacuums (spec 31, B7): their tiles in their rooms (the Devices subject's room part, which has no tab yet), the error that asks for a
// look, a tap that opens the sheet, and the sheet's Start, Pause, Return to the dock, Locate and fan speed. The test house has the kitchen's
// vacuum cleaning (72 %) and the office's stopped on "Main brush stuck" (31 %). Read back: the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const KITCHEN = 'vacuum.kitchen_vacuum';
const OFFICE = 'vacuum.office_vacuum';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House, id: string) => room(house).locator(`hp-vacuum-tiles hp-device-tile[data-entity="${id}"]`);
const sheet = (house: House) => house.root().locator('hp-vacuum-sheet');
const sent = (house: House) => house.calls.filter(c => c.startsWith('vacuum.'));
const openRoom = async (house: House, areaId: string) => {
  await house.root().locator(`#rail [data-room="${areaId}"]`).click();
  await expect(room(house)).toBeVisible();
};

test('the kitchen’s vacuum says Cleaning with its battery; a tap opens its sheet and sends nothing', async ({
  house,
}) => {
  await openRoom(house, 'kitchen');
  await expect(room(house).locator('hp-vacuum-tiles h3')).toHaveText('Vacuums');
  const vacuum = tile(house, KITCHEN);
  await expect(vacuum.locator('.state .now')).toHaveText('Cleaning');
  await expect(vacuum).toContainText('Battery 72%');
  await vacuum.locator('button.tap').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Start', 'Pause', 'Return to the dock', 'Locate']);
  await expect(sheet(house).locator('.dnote')).toHaveText('Battery 72%');
  expect(sent(house)).toEqual([]);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('the office’s vacuum asks for a look and says its error', async ({house}) => {
  await openRoom(house, 'office');
  const vacuum = tile(house, OFFICE);
  await expect(vacuum.locator('.state .now')).toHaveText('Error: Main brush stuck');
  await expect(vacuum).toHaveAttribute('attention', '');
});

test('the sheet pauses, sends home, locates and starts; the tile follows at once', async ({house}) => {
  await openRoom(house, 'kitchen');
  await tile(house, KITCHEN).locator('button.tap').click();
  const action = (name: string) => sheet(house).locator(`[data-action="${name}"]`);
  await expect(action('start')).toBeDisabled();
  await action('pause').click();
  await expectCall(house, /^vacuum\.pause \{"entity_id":"vacuum\.kitchen_vacuum"\}$/);
  await expect(tile(house, KITCHEN).locator('.state .now')).toHaveText('Paused');
  await action('returnHome').click();
  await expectCall(house, /^vacuum\.return_to_base \{"entity_id":"vacuum\.kitchen_vacuum"\}$/);
  await action('locate').click();
  await expectCall(house, /^vacuum\.locate \{"entity_id":"vacuum\.kitchen_vacuum"\}$/);
  await action('start').click();
  await expectCall(house, /^vacuum\.start \{"entity_id":"vacuum\.kitchen_vacuum"\}$/);
});

test('the fan speed is chosen in the sheet; Escape closes it and the room stays', async ({house}) => {
  await openRoom(house, 'kitchen');
  await tile(house, KITCHEN).locator('button.tap').click();
  const speed = sheet(house).locator('[data-control="fan-speed"]');
  await expect(speed.getByRole('radio', {name: 'Standard'})).toHaveAttribute('aria-checked', 'true');
  await speed.getByRole('radio', {name: 'Max'}).click();
  await expectCall(house, /^vacuum\.set_fan_speed \{"entity_id":"vacuum\.kitchen_vacuum","fan_speed":"max"\}$/);
  await expect(house.root().locator('#rail [data-room="kitchen"]')).toHaveAttribute('aria-selected', 'true');
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});
