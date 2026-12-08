// A water heater its switch drives (a load controller's tank,: no `water_heater` entity, an on-off switch beside its power and
// temperature sensors). The test house names the switch in its config (`water_heater_switch`) and puts it in the garage: its tile there is a water heater
// that says the tank's temperature and Idle, Heating or Off, not a plug, and a tap opens Energy's water heater sheet, which leads with On and Off.
// On runs at once; Off asks first and Cancel sends nothing. Read back: the screen and the calls Home Assistant got.
import {test, expect, expectCall, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

const SWITCH = 'switch.water_heater';
test.use({
  houseOpts: {
    cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, water_heater_switch: SWITCH}},
    time: AFTERNOON,
    frozen: true,
  },
});
test.beforeEach(() => tabletOnly());

const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House) => room(house).locator(`hp-water-heater-tiles hp-device-tile[data-entity="${SWITCH}"]`);
const sheet = (house: House) => house.root().locator('hp-energy-pane hp-sheet[open]');
const row = (house: House) => sheet(house).locator('[data-control="water-switch"]');
const question = (house: House) =>
  house.root().locator('hp-energy-pane hp-dialog[data-ask="water-heater-switch"] dialog');
const sent = (house: House) => house.calls.filter(c => c.includes(SWITCH));

async function addSwitch(house: House, state: 'on' | 'off'): Promise<void> {
  await house.register(SWITCH, {platform: 'hilo', area_id: 'garage'});
  await house.setState(SWITCH, {state, attributes: {friendly_name: 'Tank', icon: 'mdi:power-plug'}});
}

test('in its room it is a water heater, not a plug; a tap opens the water heater sheet with On and Off at its head', async ({
  house,
}) => {
  await addSwitch(house, 'on');
  await openRoom(house, 'garage');
  await expect(room(house).locator(`hp-switch-tiles [data-entity="${SWITCH}"]`)).toHaveCount(0);
  await expect(tile(house).locator('.state .now')).toHaveText(/^50(\.0)?° · Idle$/);
  await tile(house).locator('button.tap').click();
  await expect(sheet(house).locator('h2')).toHaveText('Water heater');
  await expect(row(house).getByRole('switch', {name: 'Water heater power'})).toHaveAttribute('aria-checked', 'true');
  await expect(sheet(house).locator('hp-water-card')).toBeVisible();
  await expect(room(house)).toBeVisible(); // the tab did not change
  expect(sent(house)).toEqual([]);
});

test('Off asks first, and Cancel sends nothing; Turn off sends it and the card says Off at once', async ({house}) => {
  await addSwitch(house, 'on');
  await openRoom(house, 'garage');
  await tile(house).locator('button.tap').click();
  const power = row(house).getByRole('switch', {name: 'Water heater power'});
  await power.click();
  await expect(question(house)).toBeVisible();
  await expect(question(house)).toContainText('Turn off the water heater?');
  await question(house).getByRole('button', {name: 'Cancel'}).click();
  await expect(question(house)).toBeHidden();
  expect(sent(house)).toEqual([]);
  await expect(power).toHaveAttribute('aria-checked', 'true');
  await power.click();
  await question(house).getByRole('button', {name: 'Turn off'}).click();
  await expectCall(house, /^homeassistant\.turn_off \{"entity_id":"switch\.water_heater"\}$/);
  await expect(power).toHaveAttribute('aria-checked', 'false');
  await expect(sheet(house).locator('hp-water-card .hero .status')).toHaveText('Off');
});

test('On runs at once, without a question', async ({house}) => {
  await addSwitch(house, 'off');
  await openRoom(house, 'garage');
  await expect(tile(house).locator('.state .now')).toHaveText('Off');
  await tile(house).locator('button.tap').click();
  await row(house).getByRole('switch', {name: 'Water heater power'}).click();
  await expectCall(house, /^homeassistant\.turn_on \{"entity_id":"switch\.water_heater"\}$/);
  await expect(question(house)).toBeHidden();
});
