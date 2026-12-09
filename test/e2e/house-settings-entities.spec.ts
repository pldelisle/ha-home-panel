// House settings' Sensors and devices and The house (spec 42, Install 10): a grid power sensor picked on the bare house brings Energy its cards as it is picked; the picker offers only the kind a key
// takes; a key cleared hides its card; an entity Home Assistant no longer has is marked and kept, and one of the wrong kind typed into the YAML shows its problem; the house picture is one address
// or a day and night pair. What the panel saved is read from the harness's log of `frontend/set_system_data`; the houses are made up.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>};

/** the saved options' writes the panel sent, in order */
const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);

const settings = (house: House) => house.root().locator('hp-house-settings');
const sheet = (house: House) => settings(house).locator('hp-sheet .sheet');
const note = (house: House) => settings(house).locator('.hsnote');
/** an entity picker's box, by its field's label */
const picker = (house: House, label: string) =>
  settings(house).locator('hp-config-form').getByRole('combobox', {name: label, exact: true});
/** the picker element that holds that box */
const pickerOf = (house: House, label: string) =>
  settings(house)
    .locator('hp-config-form hp-entity-picker')
    .filter({has: house.page.getByRole('combobox', {name: label, exact: true})});
/** an Energy page's card, by its key */
const energyItem = (house: House, key: string) =>
  house.root().locator(`#pane-energy hp-energy-item[data-key="${key}"]`);

/** House settings on a section, and on one of its subjects when it has them (Sensors and devices is a page per subject) */
const openSection = async (house: House, id: string, subject?: string) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(sheet(house)).toBeVisible();
  await settings(house).locator(`.sec[data-section="${id}"]`).click();
  if (id === 'entities' && !subject) return;
  if (subject) await settings(house).locator(`.sub[data-group="${subject}"]`).click();
  await expect(settings(house).locator('hp-config-form')).toBeVisible();
};

/** from one subject of a section to another */
const openSubject = async (house: House, subject: string) => {
  await settings(house).locator('#hs-back').click();
  await settings(house).locator(`.sub[data-group="${subject}"]`).click();
};

const closeSheet = async (house: House) => {
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toBeHidden();
};

test.describe('the bare house, with a power meter and an energy meter Home Assistant has but the options do not name', () => {
  test.use({houseOpts: {house: 'bare', cfg: {}}});

  test.beforeEach(async ({house}) => {
    await house.setState('sensor.meter_power', {
      state: '1250',
      attributes: {device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Meter power'},
    });
    await house.setState('sensor.meter_energy', {
      state: '5120.4',
      attributes: {device_class: 'energy', unit_of_measurement: 'kWh', friendly_name: 'Meter energy'},
    });
  });

  // Energy's tab is always in the dock; with no meter its page has no card, and the meter picked brings its Now card at once
  test('a grid power sensor picked and saved brings the Energy page its cards at once', async ({house}) => {
    await house.tab('energy');
    await expect(energyItem(house, 'energy:now')).toHaveCount(0);
    await openSection(house, 'entities');
    // a row per subject, each opening its page
    await expect(settings(house).locator('.sub .name')).toContainText(['Weather', 'Sun', 'Energy']);
    await settings(house).locator('.sub[data-group="energy"]').click();

    const grid = picker(house, 'Grid power');
    await grid.fill('meter');
    // the power key offers the power sensor alone: the energy meter is another kind
    const options = pickerOf(house, 'Grid power').getByRole('option');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Meter power');
    await options.first().click();
    await expect(grid).toHaveValue('Meter power');

    await expect
      .poll(() => writes(house))
      .toEqual([{version: 1, config: {entities: {grid_power: 'sensor.meter_power'}}}]);
    await expect(note(house)).toHaveText('Saved.');
    await closeSheet(house);
    await expect(energyItem(house, 'energy:now')).toBeVisible();
  });

  test('an energy key offers the energy meter and never the power one', async ({house}) => {
    await openSection(house, 'entities', 'energy');
    await picker(house, 'Energy total').fill('meter');
    const options = pickerOf(house, 'Energy total').getByRole('option');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Meter energy');
  });
});

test.describe('the full house, its options saved', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: FULL_CFG}}}});

  test('the water heater’s keys cleared and saved hide its card', async ({house}) => {
    await house.tab('energy');
    await expect(energyItem(house, 'energy:load:wh')).toBeVisible();
    await openSection(house, 'entities', 'waterHeater');
    for (const label of ['Water heater power', 'Water heater temperature']) {
      await expect(picker(house, label)).not.toHaveValue('');
      await pickerOf(house, label).getByRole('button', {name: 'Clear'}).click();
      await expect(picker(house, label)).toHaveValue('');
    }
    const {water_heater_power, water_heater_temperature, ...rest} = FULL_CFG.entities;
    expect(water_heater_power && water_heater_temperature).toBeTruthy();
    // saved as it is made: a slow browser may write between the two, so the last write is the one read
    await expect.poll(() => writes(house).at(-1)).toEqual({version: 1, config: {...FULL_CFG, entities: rest}});
    await closeSheet(house);
    await expect(house.root().locator('#pane-energy')).toBeVisible();
    await expect(energyItem(house, 'energy:load:wh')).toHaveCount(0);
  });

  test('the house picture as a day and night pair, with a preview of each', async ({house}) => {
    await openSection(house, 'house');
    const field = settings(house).locator('hp-house-image-field');
    await expect(field.getByRole('radio', {name: 'One picture'})).toBeChecked();
    await field.getByRole('radio', {name: 'Day and night'}).click();
    await field.getByRole('textbox', {name: 'House picture, day'}).fill('/wallpapers/house-day.svg');
    await field.getByRole('textbox', {name: 'House picture, night'}).fill('/wallpapers/house-night.svg');
    await expect(field.locator('[data-picture="day"] img.preview')).toBeVisible();
    await expect(field.locator('[data-picture="night"] img.preview')).toBeVisible();
    await expect
      .poll(() => writes(house).at(-1)?.config.house_image)
      .toEqual({
        day: '/wallpapers/house-day.svg',
        night: '/wallpapers/house-night.svg',
      });

    // back to one picture: the day's address alone, and a preview that fails stays out of the way
    await field.getByRole('radio', {name: 'One picture'}).click();
    const one = field.getByRole('textbox', {name: 'Picture address'});
    await expect(one).toHaveValue('/wallpapers/house-day.svg');
    await one.fill('/no-such-picture.webp');
    await expect(field.locator('[data-picture="one"] img.preview')).toBeHidden();
    await expect
      .poll(() => writes(house).at(-1)?.config.house_image)
      .not.toEqual(expect.objectContaining({night: '/wallpapers/house-night.svg'}));
    await house.page.waitForTimeout(800);
    expect(writes(house).at(-1)?.config.house_image).toEqual('/no-such-picture.webp');
  });
});

test.describe('a house whose options name an entity gone from Home Assistant and one of the wrong kind', () => {
  const config = {
    ...FULL_CFG,
    entities: {
      ...FULL_CFG.entities,
      grid_power: 'sensor.gone_meter',
      ev_charger_power: 'sensor.water_heater_temperature',
    },
  };
  test.use({houseOpts: {cfg: config}});

  test('both show, each with its problem, and a change is saved with the one not found kept', async ({house}) => {
    await house.setState('sensor.water_heater_temperature', {attributes: {device_class: 'temperature'}});
    await openSection(house, 'entities', 'energy');

    const grid = picker(house, 'Grid power');
    await expect(grid).toHaveValue('sensor.gone_meter');
    await expect(grid).toHaveAccessibleDescription(/Not found in Home Assistant\. It is kept until you change it\./);
    await openSubject(house, 'charger');
    const charger = picker(house, 'Charger power');
    await expect(charger).toHaveAccessibleDescription(/Not the kind of entity this field takes \(sensor · power\)\./);

    // the marks do not hold the save: another key changed is saved, and the one not found is kept
    await pickerOf(house, 'Charger power').getByRole('button', {name: 'Clear'}).click();
    await expect.poll(() => writes(house).length).toBe(1);
    const {ev_charger_power, ...rest} = config.entities;
    expect(ev_charger_power).toBeTruthy();
    expect(writes(house)[0].config.entities).toEqual(rest);
  });
});
