// The Upkeep provider (spec 49): Home Assistant's own updates found by platform, the backup's sensors found by translation key, and the one rule that says a backup is late.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {EntityRegistryEntry, HassEntities, Registries} from '../../../src/core/hass.ts';
import {DAY_MS, HOUR_MS} from '../../../src/core/figures.ts';
import {
  BACKUP_MARGIN_MS,
  backupIds,
  backupLate,
  upkeepBackup,
  upkeepIds,
  upkeepUpdates,
  type UpkeepBackup,
} from '../../../src/providers/upkeep.ts';
import {fullHouse} from '../features/media/support.ts';
import {registriesOf} from '../../../src/core/registry.ts';

const config = resolveConfig({});
const NOW = Date.parse('2026-11-07T14:00:00-05:00');

const entry = (entity_id: string, platform: string, extra: Partial<EntityRegistryEntry> = {}): EntityRegistryEntry => ({
  entity_id,
  platform,
  ...extra,
});
const house = (rows: EntityRegistryEntry[], states: HassEntities): [HassEntities, Registries] => [
  states,
  {entities: Object.fromEntries(rows.map(row => [row.entity_id, row]))},
];
const state = (entity_id: string, value: string, attributes: Record<string, unknown> = {}) => ({
  entity_id,
  state: value,
  attributes,
  last_changed: '',
  last_updated: '',
  context: {id: '', parent_id: null, user_id: null},
});

describe('upkeepUpdates', () => {
  const rows = [
    entry('update.core', 'hassio'),
    entry('update.marketplace_project', 'marketplace'),
    entry('update.old_hacs', 'hacs'),
    entry('update.gateway_firmware', 'unifi'),
  ];

  test('counts the updates of the default platforms that are on, and never a device’s firmware', () => {
    const [states, registries] = house(rows, {
      'update.core': state('update.core', 'on', {title: 'Home Assistant Core', latest_version: '2026.12.1'}),
      'update.marketplace_project': state('update.marketplace_project', 'on', {
        friendly_name: 'Home panel Update',
        latest_version: '3.4.0',
        in_progress: true,
      }),
      'update.old_hacs': state('update.old_hacs', 'on'),
      'update.gateway_firmware': state('update.gateway_firmware', 'on', {latest_version: '9'}),
    });
    expect(upkeepUpdates(states, registries, config)).toEqual([
      {id: 'update.core', title: 'Home Assistant Core', version: '2026.12.1', installing: false},
      {id: 'update.marketplace_project', title: 'Home panel Update', version: '3.4.0', installing: true},
      {id: 'update.old_hacs', title: 'update.old_hacs', version: null, installing: false},
    ]);
  });

  test('leaves out a skipped version, an update that is off or has no state, and a disabled entry', () => {
    const [states, registries] = house(
      [
        entry('update.skipped', 'hassio'),
        entry('update.off', 'hassio'),
        entry('update.disabled', 'hassio', {disabled_by: 'user'}),
        entry('update.nostate', 'hassio'),
        entry('update.newer', 'hassio'),
      ],
      {
        'update.skipped': state('update.skipped', 'on', {latest_version: '2', skipped_version: '2'}),
        'update.off': state('update.off', 'off'),
        'update.disabled': state('update.disabled', 'on'),
        'update.newer': state('update.newer', 'on', {latest_version: '3', skipped_version: '2'}),
      },
    );
    expect(upkeepUpdates(states, registries, config)?.map(update => update.id)).toEqual(['update.newer']);
  });

  test('is empty when the house has some and none waits, and null when it has none of its platforms', () => {
    const [states, registries] = house([entry('update.core', 'hassio')], {'update.core': state('update.core', 'off')});
    expect(upkeepUpdates(states, registries, config)).toEqual([]);
    expect(upkeepUpdates({}, {entities: {}}, config)).toBeNull();
    expect(upkeepUpdates({}, {}, config)).toBeNull();
    // a registry row with no platform is no one's
    expect(upkeepUpdates({}, {entities: {'update.x': {entity_id: 'update.x'}}}, config)).toBeNull();
    const [other, otherRegistries] = house([entry('update.gateway', 'unifi')], {
      'update.gateway': state('update.gateway', 'on'),
    });
    expect(upkeepUpdates(other, otherRegistries, config)).toBeNull();
  });

  test('follows the platforms the config names', () => {
    const [states, registries] = house([entry('update.gateway', 'unifi'), entry('update.core', 'hassio')], {
      'update.gateway': state('update.gateway', 'on'),
      'update.core': state('update.core', 'on'),
    });
    const own = resolveConfig({upkeep: {update_platforms: 'unifi'}});
    expect(upkeepUpdates(states, registries, own)?.map(update => update.id)).toEqual(['update.gateway']);
  });
});

describe('upkeepBackup', () => {
  const sensor = (id: string, key: string, extra: Partial<EntityRegistryEntry> = {}) =>
    entry(id, 'backup', {translation_key: key, ...extra});

  test('finds the four sensors by translation key under any entity id', () => {
    const [states, registries] = house(
      [
        sensor('sensor.a', 'last_successful_automatic_backup'),
        sensor('sensor.b', 'last_attempted_automatic_backup'),
        sensor('sensor.c', 'next_scheduled_automatic_backup'),
        sensor('sensor.d', 'backup_manager_state'),
      ],
      {
        'sensor.a': state('sensor.a', '2026-11-06T18:00:00-05:00'),
        'sensor.b': state('sensor.b', '2026-11-06T19:00:00-05:00'),
        'sensor.c': state('sensor.c', '2026-11-08T04:45:00-05:00'),
        'sensor.d': state('sensor.d', 'create_backup'),
      },
    );
    expect(upkeepBackup(states, registries)).toEqual({
      lastSuccess: Date.parse('2026-11-06T18:00:00-05:00'),
      lastAttempt: Date.parse('2026-11-06T19:00:00-05:00'),
      next: Date.parse('2026-11-08T04:45:00-05:00'),
      running: true,
    });
    expect(backupIds(registries).sort()).toEqual(['sensor.a', 'sensor.b', 'sensor.c', 'sensor.d']);
  });

  test('reads unknown, unavailable, missing and not-a-date as null, and an idle manager as not running', () => {
    const [states, registries] = house(
      [
        sensor('sensor.a', 'last_successful_automatic_backup'),
        sensor('sensor.b', 'last_attempted_automatic_backup'),
        sensor('sensor.c', 'next_scheduled_automatic_backup'),
        sensor('sensor.d', 'backup_manager_state'),
        sensor('sensor.e', 'backup_manager_state'),
        sensor('sensor.f', 'last_successful_automatic_backup', {disabled_by: 'user'}),
      ],
      {
        'sensor.a': state('sensor.a', 'unknown'),
        'sensor.b': state('sensor.b', 'unavailable'),
        'sensor.c': state('sensor.c', 'tomorrow'),
        'sensor.d': state('sensor.d', 'idle'),
      },
    );
    expect(upkeepBackup(states, registries)).toEqual({
      lastSuccess: null,
      lastAttempt: null,
      next: null,
      running: false,
    });
  });

  test('is null when the house has none of the four, and another integration’s sensor is not one', () => {
    expect(upkeepBackup({}, {})).toBeNull();
    const [states, registries] = house([entry('sensor.x', 'other', {translation_key: 'backup_manager_state'})], {
      'sensor.x': state('sensor.x', 'idle'),
    });
    expect(upkeepBackup(states, registries)).toBeNull();
  });

  test('a sensor of the backup integration with another key is not one of the four', () => {
    const [states, registries] = house([sensor('sensor.size', 'last_successful_automatic_backup_size')], {
      'sensor.size': state('sensor.size', '4'),
    });
    expect(upkeepBackup(states, registries)).toBeNull();
  });
});

describe('upkeepIds', () => {
  test('are the platforms’ updates and the four sensors, and not a device’s firmware', () => {
    const registries = registriesOf(fullHouse);
    const ids = upkeepIds(fullHouse.states, registries, config);
    expect(ids.sort()).toEqual([
      'sensor.backup_backup_manager_state',
      'sensor.backup_last_attempted_automatic_backup',
      'sensor.backup_last_successful_automatic_backup',
      'sensor.backup_next_scheduled_automatic_backup',
      'update.home_assistant_core_update',
      'update.home_panel_update',
      'update.studio_code_server_update',
    ]);
    expect(ids).not.toContain('update.gateway_firmware');
  });
});

describe('backupLate', () => {
  const backup = (over: Partial<UpkeepBackup> = {}): UpkeepBackup => ({
    lastSuccess: NOW - 20 * HOUR_MS,
    lastAttempt: NOW - 20 * HOUR_MS,
    next: NOW + 10 * HOUR_MS,
    running: false,
    ...over,
  });
  const after = (ms: number) => ({lastSuccess: NOW - ms, lastAttempt: NOW - ms});

  test('a backup a day old with the next one ahead is on time', () => {
    expect(backupLate(backup(), NOW, 7)).toBeNull();
  });

  test('is overdue a week after the last success, less the three hours of a daylight-saving shift', () => {
    expect(backupLate(backup({...after(6 * DAY_MS + 20 * HOUR_MS)}), NOW, 7)).toBeNull();
    expect(backupLate(backup({...after(7 * DAY_MS + HOUR_MS)}), NOW, 7)).toBe('overdue');
    expect(backupLate(backup({...after(3 * DAY_MS + 4 * HOUR_MS), next: null}), NOW, 3)).toBe('overdue');
    expect(BACKUP_MARGIN_MS).toBe(3 * HOUR_MS);
  });

  test('is overdue when the next one is more than three hours late, not two', () => {
    expect(backupLate(backup({next: NOW - 2 * HOUR_MS}), NOW, 7)).toBeNull();
    expect(backupLate(backup({next: NOW - 4 * HOUR_MS}), NOW, 7)).toBe('overdue');
  });

  test('has failed when the last attempt came after the last success, or there is an attempt and no success', () => {
    expect(backupLate(backup({lastAttempt: NOW - HOUR_MS}), NOW, 7)).toBe('failed');
    expect(backupLate(backup({lastSuccess: null, lastAttempt: NOW - HOUR_MS}), NOW, 7)).toBe('failed');
    expect(backupLate(backup({lastAttempt: NOW - 30 * HOUR_MS}), NOW, 7)).toBeNull();
  });

  test('says nothing while a backup runs, or when automatic backups are not set up', () => {
    expect(backupLate(backup({running: true, lastAttempt: NOW, next: NOW - 9 * HOUR_MS}), NOW, 7)).toBeNull();
    expect(backupLate({lastSuccess: null, lastAttempt: null, next: null, running: false}, NOW, 7)).toBeNull();
    expect(backupLate({lastSuccess: null, lastAttempt: NOW, next: null, running: false}, NOW, 7)).toBeNull();
  });

  test('a success older than the days with no next one is overdue; a next one alone ahead is fine', () => {
    expect(backupLate({lastSuccess: null, lastAttempt: null, next: NOW - 5 * HOUR_MS, running: false}, NOW, 7)).toBe(
      'overdue',
    );
    expect(backupLate({lastSuccess: null, lastAttempt: null, next: NOW + HOUR_MS, running: false}, NOW, 7)).toBeNull();
  });
});
