// The alarm panel (spec 31, B8): its tile on the Security tab and in its room, the sheet with the modes it supports, arming with the code typed
// on the keypad, disarming (which always asks), a wrong code, and the triggered state on the tile, the dock's Security entry and the live pill.
// The test house has a disarmed alarm in the living room that wants a number to arm and to disarm. Read back: the screen, the calls Home
// Assistant got, and where the code must not be (the page's storage, the toast, the console, the field once the question has closed).
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const ALARM = 'alarm_control_panel.house_alarm';
const tiles = (house: House) => house.root().locator('#pane-cams hp-security-pane hp-alarm-tiles');
const tile = (house: House) => tiles(house).locator(`hp-device-tile[data-entity="${ALARM}"]`);
const sheet = (house: House) => house.root().locator('hp-alarm-sheet');
// the question's dialog (its heading and buttons), and the `<hp-dialog>` whose slotted field and keypad the sheet draws
const question = (house: House) => sheet(house).locator('hp-dialog[data-ask="alarm"] dialog');
const ask = (house: House) => sheet(house).locator('hp-dialog[data-ask="alarm"]');
const sent = (house: House) => house.calls.filter(c => c.startsWith('alarm_control_panel.'));
const openSheet = async (house: House) => {
  await house.tab('cams');
  await tile(house).locator('button.tap').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Arm home', 'Arm away', 'Arm night', 'Disarm']);
};
const typeOnKeypad = async (house: House, code: string) => {
  for (const digit of code) await ask(house).locator(`.keypad [data-key="${digit}"]`).click();
};

test('the Security tab shows the alarm first, under its heading; a tap opens its sheet and sends nothing', async ({
  house,
}) => {
  await house.tab('cams');
  await expect(tiles(house).locator('h3')).toHaveText('Alarm');
  await expect(house.root().locator('#pane-cams hp-security-pane h3').first()).toHaveText('Alarm');
  await expect(tile(house).locator('.state .now')).toHaveText('Disarmed');
  await openSheet(house);
  await expect(sheet(house).locator('[data-action="disarm"]')).toBeDisabled();
  expect(sent(house)).toEqual([]);
  const results = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});

test('arming asks for the code on the keypad, sends it with the call, and shows Arming at once', async ({house}) => {
  await openSheet(house);
  await sheet(house).locator('[data-action="night"]').click();
  await expect(question(house)).toBeVisible();
  await expect(question(house).locator('h4')).toHaveText('Arm House alarm?');
  await typeOnKeypad(house, '1294');
  await ask(house).locator('.keypad [data-key="back"]').click();
  await typeOnKeypad(house, '5');
  await expect(ask(house).locator('input[name="code"]')).toHaveValue('1295');
  await house.page.waitForTimeout(300);
  expect(sent(house), 'typing the code sends nothing').toEqual([]);
  await question(house).getByRole('button', {name: 'Arm night'}).click();
  await expectCall(
    house,
    /^alarm_control_panel\.alarm_arm_night \{"entity_id":"alarm_control_panel\.house_alarm","code":"1295"\}$/,
  );
  await expect(question(house)).toBeHidden();
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('Arming');
  await house.page.keyboard.press('Escape');
  await expect(tile(house).locator('.state .now')).toHaveText('Arming');
});

test('disarming always asks; Cancel sends nothing and empties the field; the code typed on the keyboard goes with the call', async ({
  house,
}) => {
  await house.setState(ALARM, {state: 'armed_away'});
  await openSheet(house);
  await sheet(house).locator('[data-action="disarm"]').click();
  await expect(question(house).locator('h4')).toHaveText('Disarm House alarm?');
  await ask(house).locator('input[name="code"]').fill('4321');
  await question(house).getByRole('button', {name: 'Cancel'}).click();
  await expect(question(house)).toBeHidden();
  expect(sent(house)).toEqual([]);
  await sheet(house).locator('[data-action="disarm"]').click();
  await expect(ask(house).locator('input[name="code"]')).toHaveValue('');
  await ask(house).locator('input[name="code"]').fill('4321');
  await question(house).getByRole('button', {name: 'Disarm'}).click();
  await expectCall(
    house,
    /^alarm_control_panel\.alarm_disarm \{"entity_id":"alarm_control_panel\.house_alarm","code":"4321"\}$/,
  );
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('Disarming');
});

test('a wrong code: the panel says it failed, the alarm stays armed, and the code is nowhere in the page', async ({
  house,
}) => {
  const logged: string[] = [];
  house.page.on('console', m => {
    if (!m.text().startsWith('SERVICE ')) logged.push(m.text());
  });
  await house.setState(ALARM, {state: 'armed_home'});
  await openSheet(house);
  await house.failNext('alarm_control_panel.alarm_disarm');
  await sheet(house).locator('[data-action="disarm"]').click();
  await typeOnKeypad(house, '9876');
  await question(house).getByRole('button', {name: 'Disarm'}).click();
  const toast = house.root().locator('hp-toast #toast');
  await expect(toast).toContainText("Didn't work");
  await expect(toast).not.toContainText('9876');
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('Armed home');
  await sheet(house).locator('[data-action="disarm"]').click();
  await expect(ask(house).locator('input[name="code"]')).toHaveValue('');
  const stored = await house.page.evaluate(
    () => JSON.stringify({...localStorage}) + JSON.stringify({...sessionStorage}),
  );
  expect(stored).not.toContain('9876');
  expect(logged.filter(line => line.includes('9876'))).toEqual([]);
  expect(await house.page.locator('home-panel').evaluate(panel => panel.shadowRoot?.innerHTML ?? '')).not.toContain(
    '9876',
  );
});

test('triggered: the tile, the dock’s Security entry and the live pill take the attention', async ({house}) => {
  await house.setState('binary_sensor.kitchen_sink_leak', {state: 'off'}); // the test house's wet sensor has its own spec (leaks.spec.ts)
  await house.setState(ALARM, {state: 'triggered'});
  const entry = house.root().locator('#rail #tab-cams');
  await expect(entry).toHaveAttribute('data-alert', '');
  await expect(entry).toHaveAttribute('aria-label', 'Security, Alarm triggered');
  // the pill's red "!" (its attention, or the bubble beside a running activity), and the alarm first in the Status popup it opens
  await expect(house.root().locator('hp-live-pill .lwarn').first()).toBeVisible();
  await house.root().locator('hp-live-pill button').first().click();
  await expect(house.root().locator('hp-status-popup')).toContainText('Alarm triggered: House alarm');
  await house.page.keyboard.press('Escape');
  await house.tab('cams');
  await expect(tile(house).locator('.state .now')).toHaveText('Triggered');
  await expect(tile(house)).toHaveAttribute('attention', '');
  await house.setState(ALARM, {state: 'disarmed'});
  await expect(entry).not.toHaveAttribute('data-alert');
  await expect(entry).not.toHaveAttribute('aria-label');
});

test('the living room shows its alarm in its Security part', async ({house}) => {
  await openRoom(house, 'living_room');
  const room = house.root().locator('#pane-room hp-security-room hp-alarm-tiles');
  await expect(room.locator('hp-device-tile')).toHaveAttribute('data-entity', ALARM);
});
