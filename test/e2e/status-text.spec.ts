// A filled capsule means "tap me" in this panel (the live pill, the scene chips, Settings' buttons), so a fact is drawn as text with a dot
// (epic #376, audit follow-up #393, review #393–#400): Automations' date and a run's outcome, Air's two ratings, Home's people, Climate's
// state, the water heater's and Hilo's state and the header's peak chip have no fill, no shadow and no rounded box, still say their word,
// and read at 4.5:1 on their card.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, isPhone, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T14:00:00-05:00'}});

/** every one of the `.status` elements has no fill, no shadow, no rounded box and a word; at least `min` of them show */
async function expectPlainText(statuses: Locator, min: number) {
  await expect(statuses.first()).toBeVisible();
  const all = await statuses.all();
  expect(all.length).toBeGreaterThanOrEqual(min);
  for (const status of all) {
    await expect(status).toHaveText(/\S/);
    await expect(status).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(status).toHaveCSS('box-shadow', 'none');
    await expect(status).toHaveCSS('border-top-left-radius', '0px');
  }
}

const contrast = async (house: House) => {
  const {violations} = await new AxeBuilder({page: house.page})
    .include('home-panel')
    .withRules(['color-contrast'])
    .analyze();
  return violations.flatMap(v => v.nodes.map(n => JSON.stringify(n.target)));
};

// Air is under More on a phone
const openAir = async (house: House) => {
  if (!isPhone(house)) return house.tab('air');
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="air"] button').click();
  await expect(house.root().locator('#pane-air')).toBeVisible();
};

test('Home’s people say home or away in text with a dot, not in a capsule', async ({house}) => {
  // a tablet's Home has no Who's home card: the header's people say it
  test.skip(!isPhone(house), 'the phone has the Who’s home card');
  await house.tab('home');
  const people = house.root().locator('hp-who-chips .status:visible');
  await expectPlainText(people, 1);
  await expect(people.first().locator('small')).toHaveText(/^(home|away)$/);
  expect(await contrast(house)).toEqual([]);
});

test('the Air rating of the outside is text with a dot, and the room’s is its purifier tile’s large word', async ({
  house,
}) => {
  await openAir(house);
  const pane = house.root().locator('#pane-air');
  await expect(pane.locator('hp-air-item[data-key^="air:room:"] hp-device-tile .state')).toHaveText('Moderate');
  await expect(pane.locator('hp-air-item[data-key^="air:room:"] .status')).toHaveCount(0);
  // the station's words are in the sheet the outside card opens
  await pane.locator('hp-air-item[data-key="air:outside"] button.tap').click();
  const station = pane.locator('hp-air-outside hp-air-station');
  await expectPlainText(station.locator('.aqsum .status'), 1);
  await expect(station.locator('.aqsum .status')).toHaveText('Good');
  expect(await contrast(house)).toEqual([]);
});

test('Automations’ date and the runs’ outcomes are text with a dot', async ({house}) => {
  tabletOnly(); // the phone has no Automations tab
  await house.tab('auto');
  const pane = house.root().locator('#pane-auto');
  await expect(pane.locator('.augraph svg').first()).toBeVisible({timeout: 10_000});
  await expect(pane.locator('hp-run-timeline .status')).toHaveText(/^Sat, Nov 7 · 2:00 pm$/);
  await expectPlainText(pane.locator('hp-run-timeline .status, hp-flow-card .status'), 2);
  await expect(pane.locator('hp-flow-card .status').first()).toHaveText(/^(done|stopped|error|running|no run)/);
  expect(await contrast(house)).toEqual([]);
});

test('Climate’s state is text with a dot, not a capsule', async ({house}) => {
  await house.tab('climate'); // a tile opens the detail in a sheet, on a tablet and on a phone
  await house
    .root()
    .locator('#pane-climate hp-climate-item[data-key="thermostat:bedroom"] button.tap')
    .click({position: {x: 16, y: 16}});
  const state = house.root().locator('#pane-climate hp-climate-detail .big .status');
  await expectPlainText(state, 1);
  await expect(state.locator('i')).toHaveCount(1);
  expect(await contrast(house)).toEqual([]);
});

test('the water heater’s and Hilo’s states are text with a dot', async ({house}) => {
  tabletOnly(); // a phone reaches the Energy page through More
  await house.tab('energy');
  await house.setState('sensor.hilo_gateway_hilo_rate_low', {state: '0.0732'});
  await house.setState('sensor.hilo_gateway_hilo_rate_current', {state: '0.0732'});
  // the cards are in sheets, one at a time: the water heater's tile, then Hilo's
  await house.root().locator('#pane-energy hp-energy-item[data-key="energy:load:wh"] button.tap').click();
  const water = house.root().locator('hp-water-card .hero .status');
  await expectPlainText(water, 1);
  await expect(water).toHaveText('Idle · 0 W');
  expect(await contrast(house)).toEqual([]);
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('hp-water-card')).toHaveCount(0);
  await house.root().locator('#pane-energy hp-energy-item[data-key="energy:grid"] button.tap').click();
  const hilo = house.root().locator('hp-hilo-card .hero .status');
  await expectPlainText(hilo, 1);
  await expect(hilo).toHaveText('Low tier');
  expect(await contrast(house)).toEqual([]);
});

test.describe('with the Hydro-Québec peak sensor', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, hydro_quebec_peak: 'binary_sensor.critical_peak'}},
      time: '2026-11-07T14:00:00-05:00',
    },
  });

  test('the header’s peak chip is warning text with a dot, not a capsule', async ({house}) => {
    await house.setState('binary_sensor.critical_peak', {state: 'on'});
    const chip = house.root().locator('#chips hp-peak-chip .status');
    await expectPlainText(chip, 1);
    await expect(chip).toHaveText('Critical peak now');
    await expect(chip).toHaveClass(/\bwarn\b/);
    expect(await contrast(house)).toEqual([]);
  });
});
