// readEnergyPrefs against three settings Home Assistant can answer (spec 45, Review 2): the older grid format with prices, the newer one with
// solar, batteries in both formats, water, gas and devices, and settings that are not an object. The ids are invented.
import {describe, expect, test} from 'vitest';
import {batteryStats, NO_ENERGY_SOURCES, powerRate, readEnergyPrefs} from '../../../src/core/energy-prefs.ts';

/** The older format: one grid source with flow_from / flow_to lists. */
const OLD_GRID = {
  energy_sources: [
    {
      type: 'grid',
      flow_from: [
        {
          stat_energy_from: 'sensor.meter_peak',
          stat_cost: 'sensor.meter_peak_cost',
          entity_energy_price: null,
          number_energy_price: null,
        },
        {
          stat_energy_from: 'sensor.meter_offpeak',
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: 0.08,
        },
        {
          stat_energy_from: 'sensor.meter_unpriced',
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: null,
        },
      ],
      flow_to: [
        {
          stat_energy_to: 'sensor.meter_return',
          stat_compensation: null,
          entity_energy_price_export: 'sensor.feed_in_price',
        },
      ],
      cost_adjustment_day: 0,
    },
  ],
  device_consumption: [],
};

/** The newer format: a grid source per tariff with its statistics on it, power sensors, solar, two batteries, water, gas, devices. */
const NEW_FULL = {
  energy_sources: [
    {
      type: 'grid',
      stat_energy_from: 'sensor.grid_import',
      stat_energy_to: 'sensor.grid_export',
      stat_cost: 'sensor.grid_import_cost',
      stat_compensation: 'sensor.grid_export_compensation',
      power_config: {stat_rate_inverted: 'sensor.grid_power'},
      stat_rate: 'sensor.grid_power_inverted',
    },
    {type: 'solar', stat_energy_from: 'sensor.solar_energy', name: 'Roof', stat_rate: 'sensor.solar_power'},
    {
      type: 'battery',
      name: 'Garage battery',
      stat_energy_from: 'sensor.battery_out',
      stat_energy_to: 'sensor.battery_in',
      stat_soc: 'sensor.battery_soc',
      power_config: {stat_rate_from: 'sensor.battery_discharge_power', stat_rate_to: 'sensor.battery_charge_power'},
    },
    {
      type: 'battery',
      stat_energy_from_grid: 'sensor.b2_from_grid',
      stat_energy_from_solar: 'sensor.b2_from_solar',
      stat_energy_to_home: 'sensor.b2_to_home',
      stat_soc: null,
    },
    {type: 'battery', name: 'Never discharges', stat_energy_to: 'sensor.b3_in'},
    {type: 'water', stat_energy_from: 'sensor.water_meter', number_energy_price: 0.002},
    {type: 'gas', stat_energy_from: 'sensor.gas_meter', stat_cost: 'sensor.gas_cost'},
    {type: 'wind', stat_energy_from: 'sensor.unknown_kind'},
    {type: 'toString'},
    'not a source',
  ],
  device_consumption: [
    {stat_consumption: 'sensor.heat_pump_energy', name: 'Heat pump'},
    {stat_consumption: 'sensor.heat_pump_backup_energy', included_in_stat: 'sensor.heat_pump_energy'},
    {name: 'No statistic'},
  ],
};

describe('readEnergyPrefs', () => {
  test('reads the older grid format: a cost statistic, a derived cost when a price is set, none when unpriced, a derived compensation', () => {
    expect(readEnergyPrefs(OLD_GRID)).toEqual({
      ...NO_ENERGY_SOURCES,
      grid: {
        imports: [
          {stat: 'sensor.meter_peak', cost: 'sensor.meter_peak_cost', price: null},
          {stat: 'sensor.meter_offpeak', cost: 'sensor.meter_offpeak_cost', price: 0.08},
          {stat: 'sensor.meter_unpriced', cost: null, price: null},
        ],
        exports: [{stat: 'sensor.meter_return', cost: 'sensor.meter_return_compensation', price: null}],
        power: [],
      },
    });
  });

  test('reads the newer format with solar, batteries in both formats, water, gas and devices; skips what it does not know', () => {
    expect(readEnergyPrefs(NEW_FULL)).toEqual({
      grid: {
        imports: [{stat: 'sensor.grid_import', cost: 'sensor.grid_import_cost', price: null}],
        exports: [{stat: 'sensor.grid_export', cost: 'sensor.grid_export_compensation', price: null}],
        power: [{kind: 'signed', stat: 'sensor.grid_power', inverted: true}],
      },
      solar: [
        {
          stat: 'sensor.solar_energy',
          name: 'Roof',
          power: {kind: 'signed', stat: 'sensor.solar_power', inverted: false},
        },
      ],
      batteries: [
        {
          name: 'Garage battery',
          charge: ['sensor.battery_in'],
          discharge: ['sensor.battery_out'],
          soc: 'sensor.battery_soc',
          power: {kind: 'split', from: 'sensor.battery_discharge_power', to: 'sensor.battery_charge_power'},
        },
        {
          name: null,
          charge: ['sensor.b2_from_grid', 'sensor.b2_from_solar'],
          discharge: ['sensor.b2_to_home'],
          soc: null,
          power: null,
        },
      ],
      water: [{stat: 'sensor.water_meter', cost: 'sensor.water_meter_cost', price: 0.002}],
      gas: [{stat: 'sensor.gas_meter', cost: 'sensor.gas_cost', price: null}],
      devices: [
        {stat: 'sensor.heat_pump_energy', name: 'Heat pump', parent: null},
        {stat: 'sensor.heat_pump_backup_energy', name: null, parent: 'sensor.heat_pump_energy'},
      ],
    });
  });

  test.each([null, undefined, 'x', 3, []])('reads %j as nothing configured', wire => {
    expect(readEnergyPrefs(wire)).toEqual(NO_ENERGY_SOURCES);
  });
});

describe('powerRate and batteryStats', () => {
  test('a source with no power sensor has no rate; stat_rate outside power_config is read', () => {
    expect(powerRate({})).toBeNull();
    expect(powerRate({stat_rate: 'sensor.p'})).toEqual({kind: 'signed', stat: 'sensor.p', inverted: false});
  });

  test('a battery measured per direction may lack some of its four statistics', () => {
    expect(batteryStats({stat_energy_to_grid: 'sensor.out'})).toEqual({charge: [], discharge: ['sensor.out']});
  });
});
