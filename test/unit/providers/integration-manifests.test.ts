// The integration manifests' provider: the map by domain, the loader that falls back to null when the call is refused, and the two questions the connection map asks (cloud, Bluetooth).
import {describe, expect, test} from 'vitest';
import {
  BLUETOOTH_INTEGRATIONS,
  CLOUD_INTEGRATIONS,
  isBluetooth,
  isCloud,
  loadManifests,
  manifestMap,
} from '../../../src/providers/integration-manifests.ts';

const rows = [
  {domain: 'acme_cloud', iotClass: 'cloud_push', dependencies: []},
  {domain: 'acme_local', iotClass: 'local_push', dependencies: ['bluetooth_adapters']},
  {domain: 'acme_proxy', iotClass: 'local_push', dependencies: ['bluetooth']},
  {domain: 'acme_none', iotClass: null, dependencies: []},
];

describe('manifestMap and loadManifests', () => {
  test('the manifests by domain, the last row of a domain winning', () => {
    const map = manifestMap([...rows, {domain: 'acme_cloud', iotClass: 'local_push', dependencies: []}]);
    expect([...map.keys()]).toEqual(['acme_cloud', 'acme_local', 'acme_proxy', 'acme_none']);
    expect(map.get('acme_cloud')?.iotClass).toBe('local_push');
  });

  test('asks for the manifests whatever the config, and answers the map', async () => {
    const asked: unknown[] = [];
    const manifests = await loadManifests({
      manifests: options => {
        asked.push(options);
        return Promise.resolve(rows);
      },
    });
    expect(asked).toEqual([{stale: false}]);
    expect(manifests?.get('acme_local')?.dependencies).toEqual(['bluetooth_adapters']);
  });

  test('a refused call is null, not a throw', async () => {
    const refused = {manifests: () => Promise.reject(new Error('Unauthorized'))};
    await expect(loadManifests(refused)).resolves.toBeNull();
  });
});

describe('isCloud', () => {
  const manifests = manifestMap(rows);

  test('the manifest decides: cloud_push and cloud_polling are cloud, a local class is not', () => {
    expect(isCloud(manifests, 'acme_cloud')).toBe(true);
    expect(isCloud(manifestMap([{domain: 'x', iotClass: 'cloud_polling', dependencies: []}]), 'x')).toBe(true);
    expect(isCloud(manifests, 'acme_local')).toBe(false);
  });

  test('the manifest wins over the table', () => {
    expect(isCloud(manifestMap([{domain: 'hilo', iotClass: 'local_push', dependencies: []}]), 'hilo')).toBe(false);
  });

  test('a manifest with no iot_class, a domain with none and no manifests at all use the table', () => {
    expect(isCloud(manifests, 'acme_none')).toBe(false);
    expect(isCloud(manifestMap([{domain: 'hilo', iotClass: null, dependencies: []}]), 'hilo')).toBe(true);
    expect(isCloud(manifests, 'hilo')).toBe(true);
    expect(isCloud(null, 'hilo')).toBe(true);
    expect(isCloud(null, 'acme_cloud')).toBe(false);
  });

  test('the table is only integrations that are cloud ones', () => {
    expect(CLOUD_INTEGRATIONS.has('synology_dsm')).toBe(false);
    expect(CLOUD_INTEGRATIONS.has('esphome')).toBe(false);
  });
});

describe('isBluetooth', () => {
  const manifests = manifestMap(rows);

  test('the bluetooth_adapters dependency makes a Bluetooth integration; bluetooth alone (a proxy) does not', () => {
    expect(isBluetooth(manifests, 'acme_local')).toBe(true);
    expect(isBluetooth(manifests, 'acme_proxy')).toBe(false);
    expect(isBluetooth(manifests, 'acme_cloud')).toBe(false);
  });

  test('the named Bluetooth integrations are, with or without a manifest', () => {
    for (const domain of BLUETOOTH_INTEGRATIONS) {
      expect(isBluetooth(null, domain), domain).toBe(true);
      expect(isBluetooth(manifests, domain), domain).toBe(true);
    }
  });

  test('a cloud integration that can also pair by Bluetooth, and HomeKit accessories, are no Bluetooth devices', () => {
    const odd = manifestMap([
      {domain: 'lamarzocco', iotClass: 'cloud_push', dependencies: ['bluetooth_adapters']},
      {domain: 'homekit_controller', iotClass: 'local_push', dependencies: ['bluetooth_adapters', 'zeroconf']},
    ]);
    expect(isBluetooth(odd, 'lamarzocco')).toBe(false);
    expect(isBluetooth(odd, 'homekit_controller')).toBe(false);
    expect(isBluetooth(null, 'homekit_controller')).toBe(false);
  });

  test('no manifests and no name in the table is no Bluetooth', () => {
    expect(isBluetooth(null, 'acme_local')).toBe(false);
    expect(isBluetooth(manifests, 'unknown')).toBe(false);
  });
});
