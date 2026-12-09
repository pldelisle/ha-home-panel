// The connection map's classifier (spec 54, ticket 1): linkOf, linksOf and hubsOf on literal registries with made-up devices, at the registries seam.
// One case for each link, a via device, the cloud fallback without manifests, a Bluetooth proxy that is not a Bluetooth device, the exclusions the owner's rule names and a device with no entity.
import {describe, expect, test} from 'vitest';
import type {DeviceRegistryEntry, Registries} from '../../../../src/core/hass.ts';
import {
  EXCLUDED_INTEGRATIONS,
  coordinatorsOf,
  hubsOf,
  linkOf,
  linksOf,
  type Link,
} from '../../../../src/features/network/connections/link.ts';
import {manifestMap, type Manifests} from '../../../../src/providers/integration-manifests.ts';

type House = {devices: DeviceRegistryEntry[]; platforms: Record<string, string[]>};

/** Registries from devices and, for each device id, the platforms of its entities (one entity each, with an invented id). */
const registriesOf = ({devices, platforms}: House): Registries => ({
  devices: Object.fromEntries(devices.map(device => [device.id, device])),
  entities: Object.fromEntries(
    Object.entries(platforms).flatMap(([deviceId, list]) =>
      list.map((platform, n) => [
        `sensor.${deviceId}_${n}`,
        {entity_id: `sensor.${deviceId}_${n}`, device_id: deviceId, platform},
      ]),
    ),
  ),
});

const manifests: Manifests = manifestMap([
  {domain: 'hue', iotClass: 'local_push', dependencies: []},
  {domain: 'acme_cloud', iotClass: 'cloud_polling', dependencies: []},
  {domain: 'acme_push', iotClass: 'cloud_push', dependencies: []},
  {domain: 'acme_lamp', iotClass: 'local_polling', dependencies: []},
  {domain: 'acme_tag', iotClass: 'local_push', dependencies: ['bluetooth_adapters']},
  {domain: 'esphome', iotClass: 'local_push', dependencies: ['bluetooth', 'http']},
  {domain: 'ecobee', iotClass: 'local_polling', dependencies: []},
  {domain: 'acme_odd', iotClass: null, dependencies: []},
  {domain: 'acme_helper', iotClass: 'calculated', dependencies: []},
  {domain: 'homekit_controller', iotClass: 'local_push', dependencies: ['bluetooth_adapters', 'zeroconf']},
  {domain: 'lamarzocco', iotClass: 'cloud_push', dependencies: ['bluetooth_adapters']},
]);

/** The link of a device that has one entity of the platform. */
const linkOfPlatform = (
  platform: string,
  known: Manifests | null = manifests,
  extra: Partial<DeviceRegistryEntry> = {},
) => {
  const device = {id: 'd1', name: 'Den speaker', ...extra};
  return linkOf(device, registriesOf({devices: [device], platforms: {d1: [platform]}}), known);
};

describe("linkOf: the platform of a device's entities", () => {
  test.each<[string, Link]>([
    ['zha', 'zigbee'],
    ['zwave_js', 'zwave'],
    ['thread', 'thread'],
    ['otbr', 'thread'],
    ['bthome', 'bluetooth'],
    ['xiaomi_ble', 'bluetooth'],
    ['switchbot', 'bluetooth'],
    ['govee_ble', 'bluetooth'],
    ['inkbird', 'bluetooth'],
    ['ibeacon', 'bluetooth'],
    ['bluetooth', 'bluetooth'],
    ['acme_cloud', 'cloud'],
    ['acme_push', 'cloud'],
    ['hue', 'network'],
    ['acme_lamp', 'network'],
    ['matter', 'network'],
  ])('%s is %s', (platform, link) => {
    expect(linkOfPlatform(platform)).toBe(link);
  });

  test('an integration whose manifest says Bluetooth is a Bluetooth one, whatever its name', () => {
    expect(linkOfPlatform('acme_tag')).toBe('bluetooth');
  });

  test('a manifest that depends on `bluetooth` is a Bluetooth proxy, a Wi-Fi device, not a Bluetooth one', () => {
    expect(linkOfPlatform('esphome')).toBe('network');
  });

  test('HomeKit accessories and a cloud integration that can also pair by Bluetooth are no Bluetooth devices', () => {
    expect(linkOfPlatform('homekit_controller')).toBe('network');
    expect(linkOfPlatform('lamarzocco')).toBe('cloud');
  });

  test('a calculated integration (a helper) says nothing of the link; a device with only such entities is left out', () => {
    const device = {id: 'd1', name: 'Kitchen bulb'};
    expect(
      linkOf(device, registriesOf({devices: [device], platforms: {d1: ['acme_helper', 'acme_tag']}}), manifests),
    ).toBe('bluetooth');
    expect(linkOfPlatform('acme_helper')).toBeNull();
  });

  test('a service entry is drawn only as a cloud service', () => {
    expect(linkOfPlatform('acme_cloud', manifests, {entry_type: 'service'})).toBe('cloud');
    expect(linkOfPlatform('acme_lamp', manifests, {entry_type: 'service'})).toBeNull();
    expect(linkOfPlatform('acme_helper', manifests, {entry_type: 'service'})).toBeNull();
  });

  test('the manifest wins over the table of cloud integrations', () => {
    expect(linkOfPlatform('ecobee')).toBe('network');
  });

  test('an integration with no iot_class in its manifest falls to the table, and an unknown one is the network', () => {
    expect(linkOfPlatform('acme_odd')).toBe('network');
    expect(linkOfPlatform('nest')).toBe('cloud');
    expect(linkOfPlatform('some_unknown_integration')).toBe('network');
  });

  test('a device with entities of two integrations takes the most specific link', () => {
    const device = {id: 'd1', name: 'Kitchen bulb'};
    const registries = registriesOf({devices: [device], platforms: {d1: ['acme_cloud', 'hue', 'zha']}});
    expect(linkOf(device, registries, manifests)).toBe('zigbee');
    const cloudAndLocal = registriesOf({devices: [device], platforms: {d1: ['hue', 'acme_cloud']}});
    expect(linkOf(device, cloudAndLocal, manifests)).toBe('cloud');
  });

  test('entities with no device or no platform class nothing', () => {
    const device = {id: 'd1', name: 'Den speaker'};
    const registries: Registries = {
      devices: {d1: device},
      entities: {
        'sensor.a': {entity_id: 'sensor.a', platform: 'zha'},
        'sensor.b': {entity_id: 'sensor.b', device_id: 'd1'},
      },
    };
    expect(linkOf(device, registries, manifests)).toBeNull();
  });
});

describe('linkOf: without the manifests (a refused call)', () => {
  test('the common cloud integrations are the cloud and any other local one the network', () => {
    expect(linkOfPlatform('hilo', null)).toBe('cloud');
    expect(linkOfPlatform('tuya', null)).toBe('cloud');
    expect(linkOfPlatform('hue', null)).toBe('network');
    expect(linkOfPlatform('acme_tag', null)).toBe('network');
  });

  test('the radios and the Bluetooth integrations need no manifest', () => {
    expect(linkOfPlatform('zha', null)).toBe('zigbee');
    expect(linkOfPlatform('zwave_js', null)).toBe('zwave');
    expect(linkOfPlatform('xiaomi_ble', null)).toBe('bluetooth');
  });
});

describe('linkOf: Matter and Thread', () => {
  test('a Matter device is on the network unless the registry says Thread', () => {
    expect(linkOfPlatform('matter')).toBe('network');
    expect(linkOfPlatform('matter', manifests, {connections: [['mac', 'aa:bb:cc:00:00:01']]})).toBe('network');
  });

  test('a Matter device with a thread connection is on Thread', () => {
    expect(linkOfPlatform('matter', manifests, {connections: [['thread', 'invented']]})).toBe('thread');
  });

  test('a Matter device whose via device is a border router is on Thread; one whose via device is not, is not', () => {
    const house: House = {
      devices: [
        {id: 'router', name: 'Den border router'},
        {id: 'bridge', name: 'Hall bridge'},
        {id: 'lamp', name: 'Kitchen bulb', via_device_id: 'router'},
        {id: 'plug', name: 'Porch plug', via_device_id: 'bridge'},
        {id: 'sensor', name: 'Hall sensor', via_device_id: 'gone'},
      ],
      platforms: {router: ['otbr'], bridge: ['hue'], lamp: ['matter'], plug: ['matter'], sensor: ['matter']},
    };
    const links = linksOf(registriesOf(house), manifests);
    expect(links.get('lamp')).toBe('thread');
    expect(links.get('plug')).toBe('network');
    expect(links.get('sensor')).toBe('network');
  });
});

describe('linkOf: a device with a via device keeps its own link', () => {
  test('a Zigbee bulb behind a cloud hub is Zigbee and the hub is cloud', () => {
    const house: House = {
      devices: [
        {id: 'hub', name: 'Den hub'},
        {id: 'bulb', name: 'Kitchen bulb', via_device_id: 'hub'},
        {id: 'lamp', name: 'Hall lamp', via_device_id: 'hub'},
      ],
      platforms: {hub: ['acme_cloud'], bulb: ['zha'], lamp: ['acme_lamp']},
    };
    const links = linksOf(registriesOf(house), manifests);
    expect(links.get('bulb')).toBe('zigbee');
    expect(links.get('lamp')).toBe('network');
    expect(links.get('hub')).toBe('cloud');
  });
});

describe('the exclusions', () => {
  test('every integration of the table is named, and leaves its device out', () => {
    expect([...EXCLUDED_INTEGRATIONS].sort()).toEqual(
      [
        'glances',
        'hassio',
        'home_panel',
        'netdata',
        'portainer',
        'prometheus',
        'proxmoxve',
        'qnap',
        'synology_dsm',
        'systemmonitor',
        'truenas',
        'uptime_kuma',
        'unraid',
      ].sort(),
    );
    for (const platform of EXCLUDED_INTEGRATIONS) expect(linkOfPlatform(platform), platform).toBeNull();
  });

  test('a device with one entity of an excluded integration among others is left out', () => {
    const device = {id: 'd1', name: 'Rack unit'};
    const registries = registriesOf({devices: [device], platforms: {d1: ['hue', 'portainer']}});
    expect(linkOf(device, registries, manifests)).toBeNull();
  });

  test.each([
    ['NAS', undefined],
    ['DS-1', 'Acme NAS'],
    ['ReadyNAS 104', 'Acme'],
    ['DiskStation', null],
    ['rackstation', 'Acme'],
    ['The nas box', null],
    ['RT6600ax', 'Synology'],
    ['TS-464', 'QNAP Systems, Inc.'],
    ['Mini X', 'iXsystems'],
  ])(
    'a device whose model or manufacturer says NAS or names a NAS maker (%s, %s) is left out, on any platform',
    (model, manufacturer) => {
      expect(linkOfPlatform('hue', manifests, {model, manufacturer})).toBeNull();
    },
  );

  test.each(['Canvas', 'Bananas', 'Nasal'])('a model that only contains the letters (%s) is not a NAS', model => {
    expect(linkOfPlatform('hue', manifests, {model})).toBe('network');
  });

  test('a device with no entity has no link and is left out', () => {
    const device = {id: 'd1', name: 'Den speaker'};
    const registries = registriesOf({devices: [device], platforms: {}});
    expect(linkOf(device, registries, manifests)).toBeNull();
    expect(linksOf(registries, manifests).size).toBe(0);
  });

  test('registries without entities or devices class nothing', () => {
    expect(linksOf({}, manifests).size).toBe(0);
    expect(hubsOf({}, manifests)).toEqual([]);
    expect(linkOf({id: 'd1'}, {}, manifests)).toBeNull();
  });
});

describe('hubsOf', () => {
  const house: House = {
    devices: [
      {id: 'stick', name: 'Den Zigbee stick'},
      {id: 'bulb', name: 'Kitchen bulb', via_device_id: 'stick'},
      {id: 'plug', name: 'Porch plug', via_device_id: 'stick'},
      {id: 'zwave', name: 'Hall Z-Wave stick'},
      {id: 'lock', name: 'Front lock', via_device_id: 'zwave'},
      {id: 'router', name: 'Den border router'},
      {id: 'hub', name: 'Hall hub'},
      {id: 'lamp', name: 'Hall lamp', via_device_id: 'hub'},
      {id: 'quiet', name: 'Garage sensor'},
      {id: 'nas', name: 'Rack unit'},
      {id: 'backup', name: 'Rack backup', via_device_id: 'nas'},
      {id: 'ghost', name: 'Ghost', via_device_id: 'hub'},
      {id: 'lonely', name: 'Hall radio'},
    ],
    platforms: {
      stick: ['zha'],
      bulb: ['zha'],
      plug: ['zha'],
      zwave: ['zwave_js'],
      lock: ['zwave_js'],
      router: ['otbr'],
      hub: ['hue'],
      lamp: ['hue'],
      quiet: ['acme_lamp'],
      nas: ['synology_dsm'],
      backup: ['hue'],
      lonely: ['zha'],
    },
  };
  const hubs = hubsOf(registriesOf(house), manifests);

  test('a radio coordinator is a hub of its link, and so is a border router with no device behind it', () => {
    expect(hubs).toContainEqual({id: 'stick', link: 'zigbee', coordinator: true});
    expect(hubs).toContainEqual({id: 'zwave', link: 'zwave', coordinator: true});
    expect(hubs).toContainEqual({id: 'router', link: 'thread', coordinator: true});
  });

  test('a device another device hangs off is a hub, and not a coordinator unless it is the radio', () => {
    expect(hubs).toContainEqual({id: 'hub', link: 'network', coordinator: false});
  });

  test('a device nothing hangs off, an excluded device and one that hangs off it are no hub', () => {
    const ids = hubs.map(hub => hub.id);
    expect(ids).not.toContain('bulb');
    expect(ids).not.toContain('quiet');
    expect(ids).not.toContain('nas');
    expect(ids).not.toContain('lonely');
    expect(ids).not.toContain('ghost');
    expect(ids).toHaveLength(4);
  });
});

describe('coordinatorsOf: a radio coordinator that has no entity', () => {
  const coordinators = (house: House) => Object.fromEntries(coordinatorsOf(registriesOf(house), manifests));

  test('a device with no entity that Zigbee or Z-Wave devices hang off is their coordinator', () => {
    const house: House = {
      devices: [
        {id: 'stick', name: 'Den Zigbee stick'},
        {id: 'bulb', name: 'Kitchen bulb', via_device_id: 'stick'},
        {id: 'plug', name: 'Porch plug', via_device_id: 'stick'},
        {id: 'zwave', name: 'Hall Z-Wave stick'},
        {id: 'lock', name: 'Front lock', via_device_id: 'zwave'},
      ],
      platforms: {bulb: ['zha'], plug: ['zha'], lock: ['zwave_js']},
    };
    expect(coordinators(house)).toEqual({stick: 'zigbee', zwave: 'zwave'});
  });

  test('the link most of the devices behind it have wins; a tie takes the more specific one', () => {
    const house: House = {
      devices: [
        {id: 'stick', name: 'Den stick'},
        {id: 'a', name: 'Lamp A', via_device_id: 'stick'},
        {id: 'b', name: 'Lamp B', via_device_id: 'stick'},
        {id: 'c', name: 'Lock C', via_device_id: 'stick'},
        {id: 'other', name: 'Hall stick'},
        {id: 'd', name: 'Lamp D', via_device_id: 'other'},
        {id: 'e', name: 'Lock E', via_device_id: 'other'},
      ],
      platforms: {a: ['zha'], b: ['zha'], c: ['zwave_js'], d: ['zha'], e: ['zwave_js']},
    };
    expect(coordinators(house)).toEqual({stick: 'zigbee', other: 'zigbee'});
  });

  test('a device with entities, a hub of another link, a NAS, a service and a device nothing hangs off are not one', () => {
    const house: House = {
      devices: [
        {id: 'stick', name: 'Den Zigbee stick'},
        {id: 'bulb', name: 'Kitchen bulb', via_device_id: 'stick'},
        {id: 'bridge', name: 'Hall bridge'},
        {id: 'lamp', name: 'Hall lamp', via_device_id: 'bridge'},
        {id: 'rack', name: 'Rack unit', model: 'DiskStation DS1'},
        {id: 'backup', name: 'Rack plug', via_device_id: 'rack'},
        {id: 'feed', name: 'Forecast', entry_type: 'service'},
        {id: 'dish', name: 'Hall dish', via_device_id: 'feed'},
        {id: 'alone', name: 'Spare stick'},
      ],
      platforms: {stick: [], bulb: ['zha'], lamp: ['hue'], backup: ['zha'], dish: ['zha']},
    };
    expect(coordinators(house)).toEqual({stick: 'zigbee'});
    expect(coordinatorsOf({}, manifests).size).toBe(0);
  });
});
