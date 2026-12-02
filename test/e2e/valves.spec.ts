// The valves (spec 31, B9): their tile in its room (the Devices subject's room part, which has no tab yet), a tap that asks before it opens and closes at
// once, and the valve's sheet with Open and Close. The test house has the garage's garden valve, closed, with open and close and no position.
// Read back: the screen and the calls Home Assistant got.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {pressRailAt} from './slider-drive';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const VALVE = 'valve.garden_valve';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House) => room(house).locator(`hp-valve-tiles hp-device-tile[data-entity="${VALVE}"]`);
const dialog = (house: House) => house.root().locator('hp-valve-tiles hp-dialog[data-ask="valve"] dialog');
const sheet = (house: House) => house.root().locator('hp-valve-sheet');
const sent = (house: House) => house.calls.filter(c => c.startsWith('valve.'));

test('the garden valve says Closed; opening asks first and sends nothing until Open', async ({house}) => {
  await openRoom(house, 'garage');
  await expect(room(house).locator('hp-valve-tiles h3')).toHaveText('Valves');
  await expect(tile(house).locator('.state .now')).toHaveText('Closed');
  await tile(house).locator('button.tap').click();
  await expect(dialog(house)).toBeVisible();
  await expect(dialog(house).locator('h4')).toHaveText('Open Garden valve?');
  await house.page.waitForTimeout(300);
  expect(sent(house), 'opening the question changes nothing').toEqual([]);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
  await dialog(house).getByRole('button', {name: 'Open'}).click();
  await expectCall(house, /^valve\.open_valve \{"entity_id":"valve\.garden_valve"\}$/);
  await expect(tile(house).locator('.state .now')).toHaveText('Opening');
});

test('Escape cancels the question, sends nothing, and the focus returns to the tile', async ({house}) => {
  await openRoom(house, 'garage');
  await tile(house).locator('button.tap').click();
  await expect(dialog(house)).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(dialog(house)).toBeHidden();
  await expect(tile(house).locator('button.tap')).toBeFocused();
  expect(sent(house)).toEqual([]);
});

test('an open valve closes at once, with no question', async ({house}) => {
  await house.setState(VALVE, {state: 'open'});
  await openRoom(house, 'garage');
  await expect(tile(house).locator('.state .now')).toHaveText('Open');
  await tile(house).locator('button.tap').click();
  await expectCall(house, /^valve\.close_valve \{"entity_id":"valve\.garden_valve"\}$/);
  await expect(dialog(house)).toBeHidden();
  await expect(tile(house).locator('.state .now')).toHaveText('Closing');
});

test('the sheet has Open and Close and no position for this valve; its Open asks, its Close does not', async ({
  house,
}) => {
  await openRoom(house, 'garage');
  await tile(house).locator('button.details').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Open', 'Close']);
  await expect(sheet(house).locator('[data-slider]')).toHaveCount(0);
  await expect(sheet(house).locator('[data-action="close"]')).toBeDisabled();
  await sheet(house).locator('[data-action="open"]').click();
  await expect(sheet(house).locator('hp-dialog[data-ask="valve"] dialog')).toBeVisible();
  expect(sent(house)).toEqual([]);
  await sheet(house).locator('hp-dialog[data-ask="valve"] dialog').getByRole('button', {name: 'Open'}).click();
  await expectCall(house, /^valve\.open_valve \{"entity_id":"valve\.garden_valve"\}$/);
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});

test('a valve that sets a position has its slider in the sheet', async ({house}) => {
  await house.setState(VALVE, {
    state: 'open',
    attributes: {reports_position: true, current_position: 60, supported_features: 7},
  });
  await openRoom(house, 'garage');
  await tile(house).locator('button.details').click();
  const knob = sheet(house).getByRole('slider', {name: 'Position'});
  await expect(knob).toHaveAttribute('aria-valuenow', '60');
  await expect(knob).toHaveAttribute('aria-valuetext', '60%');
  await pressRailAt(house.page, sheet(house).locator('[data-slider="position"] hp-slider'), 30);
  await expect(knob).toHaveAttribute('aria-valuenow', '30');
  await expectCall(house, /^valve\.set_valve_position \{"entity_id":"valve\.garden_valve","position":30\}$/);
});

test('a closed valve’s slider asks before it opens, the slider goes back, and Open sends the position', async ({
  house,
}) => {
  await house.setState(VALVE, {
    state: 'closed',
    attributes: {reports_position: true, current_position: 0, supported_features: 7},
  });
  await openRoom(house, 'garage');
  await tile(house).locator('button.details').click();
  const slider = sheet(house).getByRole('slider', {name: 'Position'});
  const rail = sheet(house).locator('[data-slider="position"] hp-slider');
  const ask = sheet(house).locator('hp-dialog[data-ask="valve"] dialog');
  await pressRailAt(house.page, rail, 40);
  await expect(ask).toBeVisible();
  await expect(slider).toHaveAttribute('aria-valuenow', '0');
  expect(sent(house), 'the question sends nothing').toEqual([]);
  await ask.getByRole('button', {name: 'Cancel'}).click();
  await expect(ask).toBeHidden();
  expect(sent(house)).toEqual([]);
  await pressRailAt(house.page, rail, 40);
  await ask.getByRole('button', {name: 'Open'}).click();
  await expectCall(house, /^valve\.set_valve_position \{"entity_id":"valve\.garden_valve","position":40\}$/);
});

test('the sheet’s Close closes an open valve at once, with no question', async ({house}) => {
  await house.setState(VALVE, {state: 'open'});
  await openRoom(house, 'garage');
  await tile(house).locator('button.details').click();
  await sheet(house).locator('[data-action="close"]').click();
  await expectCall(house, /^valve\.close_valve \{"entity_id":"valve\.garden_valve"\}$/);
  await expect(sheet(house).locator('hp-dialog[data-ask="valve"] dialog')).toBeHidden();
});
