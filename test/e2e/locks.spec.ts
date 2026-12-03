// The locks (spec 31, B4; spec 44, Dashboards 11): their tiles on the Security tab and in their room, a corner button that locks at once and asks before it unlocks, a tap that opens the sheet, the latch
// that is only in the sheet and always asks, and the keyboard's way out. The test house has a locked front door with a latch and a jammed
// back door; the charger's lock is the charger's (FULL_CFG). What is read back is the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const GRID = '#pane-cams hp-dashboard-pane #hdash-cams';
const item = (house: House, id: string) => house.root().locator(`${GRID} > [data-key="lock:${id}"]`);
const tile = (house: House, id: string) => item(house, id).locator('hp-device-tile');
const tap = (house: House, id: string) => tile(house, id).locator('button.tap');
// a lock's quick action, in the corner of its tile: Lock when it is not locked, Unlock when it is
const quick = (house: House, id: string, name: string) => item(house, id).getByRole('button', {name});
const dialog = (house: House, id: string) => item(house, id).locator('hp-dialog[data-ask="lock"] dialog');
const sent = (house: House) => house.calls.filter(c => c.startsWith('lock.'));
const sheet = (house: House) => house.root().locator('#pane-cams hp-lock-sheet');

test('the Security tab shows the house’s locks, one tile each, the charger’s lock left to the car', async ({house}) => {
  await house.tab('cams');
  await expect(house.root().locator(`${GRID} > [data-key^="lock:"]`)).toHaveCount(2);
  await expect(tile(house, 'lock.front_door').locator('.state .now')).toHaveText('Locked');
  await expect(tile(house, 'lock.back_door').locator('.state .now')).toHaveText('Jammed');
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('the corner button of a locked lock asks first and sends nothing until Unlock, and the tile does not open its sheet', async ({
  house,
}) => {
  await house.tab('cams');
  await quick(house, 'lock.front_door', 'Unlock Front door lock').click();
  await expect(dialog(house, 'lock.front_door')).toBeVisible();
  await expect(dialog(house, 'lock.front_door').locator('h4')).toContainText('Front door lock');
  await house.page.waitForTimeout(300);
  expect(sent(house), 'opening the question changes nothing').toEqual([]);
  await dialog(house, 'lock.front_door').getByRole('button', {name: 'Unlock'}).click();
  await expectCall(house, /^lock\.unlock \{"entity_id":"lock\.front_door"\}$/);
  await expect(tile(house, 'lock.front_door').locator('.state .now')).toHaveText('Unlocking');
  await expect(sheet(house)).toHaveCount(0);
});

test('the corner button of a jammed lock locks it at once, with no question', async ({house}) => {
  await house.tab('cams');
  await quick(house, 'lock.back_door', 'Lock Back door lock').click();
  await expectCall(house, /^lock\.lock \{"entity_id":"lock\.back_door"\}$/);
  await expect(dialog(house, 'lock.back_door')).toBeHidden();
  await expect(sheet(house)).toHaveCount(0);
});

test('a tap on the tile opens its sheet and sends nothing', async ({house}) => {
  await house.tab('cams');
  await tap(house, 'lock.front_door').click();
  await expect(sheet(house).locator('hp-sheet')).toHaveAttribute('open', '');
  await expect(sheet(house).locator('hp-sheet h2')).toContainText('Front door lock');
  await house.page.waitForTimeout(300);
  expect(sent(house)).toEqual([]);
});

test('Escape cancels the question, sends nothing, and the focus is back on the corner button', async ({house}) => {
  await house.tab('cams');
  await quick(house, 'lock.front_door', 'Unlock Front door lock').focus();
  await house.page.keyboard.press('Enter');
  await expect(dialog(house, 'lock.front_door')).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(dialog(house, 'lock.front_door')).toBeHidden();
  expect(sent(house)).toEqual([]);
  await expect(quick(house, 'lock.front_door', 'Unlock Front door lock')).toBeFocused();
});

test('the latch is only in the sheet, and always asks', async ({house}) => {
  await house.tab('cams');
  await tap(house, 'lock.front_door').click();
  const open = sheet(house).locator('[data-action="open"]');
  await expect(open).toHaveText('Open the latch');
  await expect(sheet(house).locator('.dnote')).toHaveText('Battery 85%');
  await open.click();
  const question = sheet(house).locator('hp-dialog[data-ask="lock"] dialog');
  await expect(question).toBeVisible();
  await house.page.waitForTimeout(300);
  expect(sent(house)).toEqual([]);
  await question.getByRole('button', {name: 'Open the latch'}).click();
  await expectCall(house, /^lock\.open \{"entity_id":"lock\.front_door"\}$/);
});

test('a room view shows its own locks first', async ({house}) => {
  await openRoom(house, 'kitchen');
  const room = house.root().locator('#pane-room hp-security-room hp-lock-tiles');
  await expect(room.locator('hp-device-tile')).toHaveCount(1);
  await expect(room.locator('hp-device-tile')).toHaveAttribute('data-entity', 'lock.back_door');
});
