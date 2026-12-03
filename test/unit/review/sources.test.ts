// reviewSources over three houses (spec 45, Review 4): one with an energy dashboard, one with the panel's own meter and power roles, one with neither.
// The ids are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import {NO_ENERGY_SOURCES, readEnergyPrefs} from '../../../src/core/energy-prefs.ts';
import type {HassEntities} from '../../../src/core/hass.ts';
import {GROUPS} from '../../../src/features/energy/history.ts';
import {countedUses, reviewSources} from '../../../src/features/review/core.ts';
import {FLOW_GROUPS} from '../../../src/providers/power-history.ts';

const states = (names: Record<string, string>): HassEntities =>
  Object.fromEntries(
    Object.entries(names).map(([id, name]) => [
      id,
      {
        entity_id: id,
        state: '1',
        attributes: {friendly_name: name},
        last_changed: '',
        last_updated: '',
        context: {id: '', parent_id: null, user_id: null},
      },
    ]),
  );

/** A dashboard with a priced grid, solar, a battery, water, gas and three devices, one inside another. */
const DASHBOARD = readEnergyPrefs({
  energy_sources: [
    {
      type: 'grid',
      flow_from: [{stat_energy_from: 'sensor.meter_in', stat_cost: 'sensor.meter_in_cost'}],
      flow_to: [{stat_energy_to: 'sensor.meter_out', stat_compensation: 'sensor.meter_out_comp'}],
      stat_rate: 'sensor.grid_power',
    },
    {type: 'solar', stat_energy_from: 'sensor.roof', stat_rate: 'sensor.roof_power'},
    {type: 'battery', stat_energy_from: 'sensor.bat_out', stat_energy_to: 'sensor.bat_in', stat_soc: 'sensor.bat_soc'},
    {type: 'water', stat_energy_from: 'sensor.water'},
    {type: 'gas', stat_energy_from: 'sensor.gas', stat_cost: 'sensor.gas_cost'},
  ],
  device_consumption: [
    {stat_consumption: 'sensor.kitchen', name: 'Kitchen'},
    {stat_consumption: 'sensor.oven', included_in_stat: 'sensor.kitchen'},
    {stat_consumption: 'sensor.dryer'},
  ],
});

const PANEL = resolveConfig({
  entities: {
    energy_total: 'sensor.meter',
    grid_power: 'sensor.grid',
    water_heater_power: 'sensor.wh',
    ev_charger_power: 'sensor.ev',
  },
  rooms: [{climate: 'climate.den'}, {climate: 'climate.office', power: 'sensor.office_heat'}],
});

describe('the energy dashboard', () => {
  test('its imports, exports, solar, battery, water, gas and devices, with names from the dashboard or the house', () => {
    const house = states({'sensor.dryer': 'Dryer', 'sensor.water': 'Water'});
    house['sensor.water'].attributes.unit_of_measurement = 'L';
    const sources = reviewSources(DASHBOARD, PANEL, house);
    expect(sources).toEqual({
      origin: 'energy-dashboard',
      imports: [{stat: 'sensor.meter_in', cost: 'sensor.meter_in_cost', kind: 'sum'}],
      exports: [{stat: 'sensor.meter_out', compensation: 'sensor.meter_out_comp'}],
      solar: ['sensor.roof'],
      batteries: [
        {name: null, charge: ['sensor.bat_in'], discharge: ['sensor.bat_out'], soc: 'sensor.bat_soc', power: null},
      ],
      uses: [
        {key: 'sensor.kitchen', name: 'Kitchen', stats: ['sensor.kitchen'], kind: 'sum', parent: null},
        {key: 'sensor.oven', name: null, stats: ['sensor.oven'], kind: 'sum', parent: 'sensor.kitchen'},
        {key: 'sensor.dryer', name: 'Dryer', stats: ['sensor.dryer'], kind: 'sum', parent: null},
      ],
      water: [{stat: 'sensor.water', unit: 'L'}],
      gas: [{stat: 'sensor.gas', unit: null, cost: 'sensor.gas_cost', price: null}],
      gridPower: [{kind: 'signed', stat: 'sensor.grid_power', inverted: false}],
      solarPower: [{kind: 'signed', stat: 'sensor.roof_power', inverted: false}],
      issues: [],
    });
  });

  test('a device inside another is shown under it, never added to the total', () => {
    expect(countedUses(reviewSources(DASHBOARD, PANEL, {})).map(use => use.key)).toEqual([
      'sensor.kitchen',
      'sensor.dryer',
    ]);
  });

  test('each missing piece is an issue: no price, solar without power, a battery without its charge level', () => {
    const bare = readEnergyPrefs({
      energy_sources: [
        {type: 'grid', flow_from: [{stat_energy_from: 'sensor.meter_in'}], flow_to: []},
        {type: 'solar', stat_energy_from: 'sensor.roof'},
        {type: 'battery', stat_energy_from: 'sensor.bat_out', stat_energy_to: 'sensor.bat_in'},
      ],
    });
    expect(reviewSources(bare, PANEL, {}).issues).toEqual(['no-price', 'solar-without-power', 'battery-without-soc']);
  });
});

describe("the panel's own meter and power roles", () => {
  test("a dashboard without a grid import, or none at all, gives way to the grid's power and the Energy tab’s uses, as the Energy tab reads them", () => {
    const expected = {
      origin: 'panel-config',
      imports: [{stat: 'sensor.grid', cost: null, kind: 'mean-power'}],
      exports: [],
      solar: [],
      batteries: [],
      uses: [
        {key: 'heat', name: null, stats: ['sensor.den_power', 'sensor.office_heat'], kind: 'mean-power', parent: null},
        {key: 'wh', name: null, stats: ['sensor.wh'], kind: 'mean-power', parent: null},
        {key: 'ev', name: null, stats: ['sensor.ev'], kind: 'mean-power', parent: null},
      ],
      water: [],
      gas: [],
      gridPower: [{kind: 'signed', stat: 'sensor.grid', inverted: false}],
      solarPower: [],
      issues: [],
    };
    expect(reviewSources(null, PANEL, {})).toEqual(expected);
    expect(reviewSources(NO_ENERGY_SOURCES, PANEL, {})).toEqual(expected);
  });

  test('the uses are the Energy tab’s groups in its order, both read from the shared provider', () => {
    expect(GROUPS).toBe(FLOW_GROUPS);
    const keys = reviewSources(null, PANEL, {}).uses.map(use => use.key);
    expect(keys).toEqual(FLOW_GROUPS.filter(group => group !== 'rest'));
  });

  test("the water heater's own meter is read as a sum; a use with no sensor is left out", () => {
    const config = resolveConfig({
      entities: {energy_total: 'sensor.meter', water_heater_energy: 'sensor.wh_kwh', water_heater_power: 'sensor.wh'},
    });
    expect(reviewSources(null, config, {}).uses).toEqual([
      {key: 'wh', name: null, stats: ['sensor.wh_kwh'], kind: 'sum', parent: null},
    ]);
    expect(reviewSources(null, config, {}).gridPower).toEqual([]);
  });

  test("without the grid's power, the meter is the import, read as its sum", () => {
    const config = resolveConfig({entities: {energy_total: 'sensor.meter'}});
    expect(reviewSources(null, config, {}).imports).toEqual([{stat: 'sensor.meter', cost: null, kind: 'sum'}]);
  });
});

test('a house with neither has nothing to review', () => {
  const config = resolveConfig({entities: {energy_total: null}});
  expect(reviewSources(null, config, {})).toMatchObject({origin: null, imports: [], uses: [], issues: ['no-grid']});
});
