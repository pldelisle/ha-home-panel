// The covers (spec 31, B5): the garage door on the Security tab and in its room, a tap that closes at once and asks before it opens, the blinds in
// their rooms (the Devices subject's room part, which has no tab yet) with a slide to a position, and the cover's sheet with its buttons and
// sliders. The test house has a closed garage door, a living-room blind at 40 % and a closed bedroom blind with tilt. Read back: the screen and
// the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {pressRailAt} from './slider-drive';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const GARAGE = 'cover.garage_door';
const security = (house: House) =>
  house.root().locator(`#pane-cams hp-dashboard-pane #hdash-cams > [data-key="garage:${GARAGE}"]`);
const room = (house: House) => house.root().locator('#pane-room');
const tileIn = (scope: ReturnType<House['root']>, id: string) => scope.locator(`hp-device-tile[data-entity="${id}"]`);
const sent = (house: House) => house.calls.filter(c => c.startsWith('cover.'));
const sheet = (house: House) => house.root().locator('hp-cover-sheet');

test('the garage door is on the Security tab, and opening it asks first and sends nothing until Open', async ({
  house,
}) => {
  await house.tab('cams');
  const tile = security(house).locator('hp-device-tile');
  await expect(tile.locator('.state .now')).toHaveText('Closed');
  await security(house).getByRole('button', {name: 'Open Garage door'}).click();
  const dialog = security(house).locator('hp-dialog[data-ask="cover"] dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h4')).toHaveText('Open Garage door?');
  await house.page.waitForTimeout(300);
  expect(sent(house), 'opening the question changes nothing').toEqual([]);
  await dialog.getByRole('button', {name: 'Open'}).click();
  await expectCall(house, /^cover\.open_cover \{"entity_id":"cover\.garage_door"\}$/);
  await expect(tile.locator('.state .now')).toHaveText('Opening');
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('an open garage door closes at once, with no question; a moving one stops', async ({house}) => {
  await house.setState(GARAGE, {state: 'open'});
  await house.tab('cams');
  const tile = security(house).locator('hp-device-tile');
  await security(house).getByRole('button', {name: 'Close Garage door'}).click();
  await expectCall(house, /^cover\.close_cover \{"entity_id":"cover\.garage_door"\}$/);
  await expect(security(house).locator('hp-dialog[data-ask="cover"] dialog')).toBeHidden();
  await house.setState(GARAGE, {state: 'closing'});
  await expect(tile.locator('.state .now')).toHaveText('Closing');
  await security(house).getByRole('button', {name: 'Stop Garage door'}).click();
  await expectCall(house, /^cover\.stop_cover \{"entity_id":"cover\.garage_door"\}$/);
});

test('the garage door is in its room’s Security part, not twice', async ({house}) => {
  await openRoom(house, 'garage');
  await expect(room(house).locator(`hp-device-tile[data-entity="${GARAGE}"]`)).toHaveCount(1);
  await expect(room(house).locator('hp-security-room hp-cover-tiles')).toHaveCount(1);
});

test('a blind is in its room under Devices, says its position, and slides to a new one with the keys', async ({
  house,
}) => {
  await openRoom(house, 'living_room');
  const devices = room(house).locator('.subject[data-subject="devices"]');
  await expect(devices.locator(':scope > h3')).toHaveText('Devices');
  const tile = tileIn(devices, 'cover.living_room_blind');
  await expect(tile.locator('.state .now')).toHaveText('40% open');
  await tile.locator('[role="slider"]').focus();
  await house.page.keyboard.press('End');
  await expectCall(house, /^cover\.set_cover_position \{"entity_id":"cover\.living_room_blind","position":100\}$/);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('a blind’s sheet has Open, Stop, Close, the position and the tilt; the room stays behind it', async ({house}) => {
  await openRoom(house, 'bedroom');
  await tileIn(room(house), 'cover.bedroom_blind').locator('button.details').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Open', 'Stop', 'Close']);
  await expect(sheet(house).locator('[data-slider]')).toHaveCount(2);
  await sheet(house).locator('[data-action="open"]').click();
  await expectCall(house, /^cover\.open_cover \{"entity_id":"cover\.bedroom_blind"\}$/);
  const tilt = sheet(house).getByRole('slider', {name: 'Tilt'});
  await expect(tilt).toHaveAttribute('aria-valuenow', '50');
  await tilt.focus();
  await house.page.keyboard.press('PageUp');
  await house.page.keyboard.press('PageUp');
  await house.page.keyboard.press('PageUp');
  await expectCall(house, /^cover\.set_cover_tilt_position \{"entity_id":"cover\.bedroom_blind","tilt_position":80\}$/);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
  await expect(room(house)).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});

test('the garage door’s sheet has no slider, and its Open asks', async ({house}) => {
  await house.tab('cams');
  await security(house).locator('hp-device-tile').locator('button.tap').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Open', 'Stop', 'Close']);
  await expect(sheet(house).locator('[data-slider]')).toHaveCount(0);
  await sheet(house).locator('[data-action="open"]').click();
  await expect(sheet(house).locator('hp-dialog[data-ask="cover"] dialog')).toBeVisible();
  expect(sent(house)).toEqual([]);
});

test('a garage door that sets a position asks before its slider opens it, and the slider goes back', async ({
  house,
}) => {
  await house.setState(GARAGE, {
    state: 'closed',
    attributes: {device_class: 'garage', current_position: 0, supported_features: 1 | 2 | 4 | 8},
  });
  await house.tab('cams');
  await security(house).locator('hp-device-tile').locator('button.tap').click();
  const slider = sheet(house).getByRole('slider', {name: 'Position'});
  const rail = sheet(house).locator('[data-slider="position"] hp-slider');
  await pressRailAt(house.page, rail, 50);
  const dialog = sheet(house).locator('hp-dialog[data-ask="cover"] dialog');
  await expect(dialog).toBeVisible();
  await expect(slider).toHaveAttribute('aria-valuenow', '0');
  expect(sent(house), 'the question sends nothing').toEqual([]);
  await dialog.getByRole('button', {name: 'Cancel'}).click();
  await expect(dialog).toBeHidden();
  expect(sent(house)).toEqual([]);
  await pressRailAt(house.page, rail, 50);
  await dialog.getByRole('button', {name: 'Open'}).click();
  await expectCall(house, /^cover\.set_cover_position \{"entity_id":"cover\.garage_door","position":50\}$/);
});
