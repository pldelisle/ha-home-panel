// liveIds: the entities the pill (#256) will subscribe to. They must be the ones `readLive` reads, so a change to a state a check
// reads reaches the pill and a change to anything else does not: the test records every id the reader asks of the states.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {liveIds} from '../../../../src/features/live/ids.ts';
import {readLive} from '../../../../src/features/live/inputs.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, NOW, storeOf} from '../media/support.ts';

describe('liveIds', () => {
  test('are exactly the ids the reader asks of the states, each once', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const asked = new Set<string>();
    const states = new Proxy(fullHouse.states, {
      get(target, key, receiver) {
        if (typeof key === 'string') asked.add(key);
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const inputs = readLive(states, registriesOf(fullHouse), store.config, store.names, NOW);
    const sensors = new Set(inputs.sensors.map(sensor => sensor.id));
    const leaks = new Set(inputs.leaks.map(leak => leak.id));
    // the door and motion sensors are found by walking every binary sensor, and their light level is read for Security,
    // not for a check: neither is a read the pill must follow
    const read = [...asked].filter(
      id =>
        !(id.startsWith('binary_sensor.') && !sensors.has(id) && !leaks.has(id)) &&
        !inputs.sensors.some(s => s.illuminanceId === id),
    );
    const ids = liveIds(store);
    expect(new Set(ids).size).toBe(ids.length);
    // a room's temperature sensor is read only when its thermostat gives no reading, so it is followed without being asked here
    const temps = new Set(store.config.rooms.map(room => room.temp));
    const present = (list: string[]) => list.filter(id => id in fullHouse.states).sort();
    expect(present(ids.filter(id => !temps.has(id) || asked.has(id)))).toEqual(present(read));
    expect(ids).toEqual(
      expect.arrayContaining(['sensor.fordpass_test_soc', 'binary_sensor.front_door', 'climate.office']),
    );
  });

  test('follow Home Assistant’s own updates and the backup’s four sensors, and not a device’s firmware (spec 49)', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const ids = liveIds(store);
    expect(ids).toEqual(
      expect.arrayContaining([
        'sensor.backup_backup_manager_state',
        'sensor.backup_last_successful_automatic_backup',
        'sensor.backup_last_attempted_automatic_backup',
        'sensor.backup_next_scheduled_automatic_backup',
        'update.home_assistant_core_update',
        'update.studio_code_server_update',
        'update.home_panel_update',
      ]),
    );
    expect(ids).not.toContain('update.gateway_firmware');
    const off = liveIds(storeOf(fullHouse, {...FULL_CFG, upkeep: {enabled: false}}));
    expect(off).not.toContain('update.home_panel_update');
    expect(off).not.toContain('sensor.backup_backup_manager_state');
  });

  test('follow every light, which the Home sentence counts (spec 33), groups and members alike', () => {
    const ids = liveIds(storeOf(fullHouse, FULL_CFG));
    expect(ids).toEqual(
      expect.arrayContaining([
        'light.office_1',
        'light.kitchen_island',
        'light.kitchen_island_1',
        'light.kitchen_sink_1',
      ]),
    );
  });

  test('follow the bridge’s four scope sensors and its issues sensor, and the UniFi equipment’s state sensors, but no tracker and no port (spec 28)', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const ids = liveIds(store);
    expect(ids).toEqual(
      expect.arrayContaining([
        'sensor.home_health_internet',
        'sensor.home_health_dns',
        'sensor.home_health_pihole',
        'sensor.home_health_unifi',
        'sensor.home_health_issues',
        'sensor.gateway_state',
        'sensor.switch_state',
      ]),
    );
    expect(ids).not.toContain('sensor.home_health_synology');
    expect(ids).not.toContain('sensor.network_download');
    expect(ids).not.toContain('device_tracker.laptop_one');
    expect(ids).not.toContain('sensor.switch_port_1_link_speed');
    // the household's own ids for the bridge's sensors are followed instead of the defaults
    const renamed = {
      ...store,
      config: {...store.config, entities: {...store.config.entities, homeHealthUnifi: 'sensor.my_unifi_scope'}},
    };
    expect(liveIds(renamed)).toContain('sensor.my_unifi_scope');
    expect(liveIds(renamed)).not.toContain('sensor.home_health_unifi');
  });

  test('follow every heat pump of the house', () => {
    const config = {...FULL_CFG, entities: {heat_pump: ['climate.hvac', 'climate.attic']}};
    expect(liveIds(storeOf(fullHouse, config))).toEqual(expect.arrayContaining(['climate.hvac', 'climate.attic']));
  });

  test('are none before the first states', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    expect(liveIds({...store, hass: null})).toEqual([]);
  });
});
