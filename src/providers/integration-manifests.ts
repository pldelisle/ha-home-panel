// What the integrations' manifests say about how a device reaches Home Assistant: `iot_class` and `dependencies`, from the websocket call `manifest/list`,
// as data the Network feature's connection map receives, with a built-in table for a house where the call is not answered.
// Pattern: anti-corruption layer (Evans, Domain-Driven Design) over a lookup table, and a loader that takes the API client (a port) so the call itself stays in `src/core/api.ts`.
// Admin: `manifest/list` needs no admin. Home Assistant's handler (`handle_manifest_list`, `homeassistant/components/websocket_api/commands.py`) carries no `require_admin`
// (the calls beside it that need one do), and the frontend asks it for every person; it answers the manifests of the loaded integrations, custom ones too. A refusal is then an old or
// odd Home Assistant (or a failed call), not a person's rights, and is treated the same: no manifests, and the table below says which integrations are cloud ones.
// Bluetooth is the manifest's `bluetooth_adapters` dependency, never `bluetooth`: the integrations of Bluetooth devices (`xiaomi_ble`, `switchbot`, `govee_ble`, `bthome`) depend on
// `bluetooth_adapters`, while `esphome`, `shelly` and `ruuvi_gateway` depend on `bluetooth` because they can be a Bluetooth proxy, and are Wi-Fi devices (Home Assistant 2026.2's manifests).
// Two that depend on `bluetooth_adapters` are not Bluetooth devices: a cloud one that can also pair by Bluetooth (`lamarzocco`: its `iot_class` wins) and `homekit_controller`, whose
// accessories are mostly on the network or Thread (`NOT_BLUETOOTH`). `togrill` depends on `bluetooth` alone and is a Bluetooth device: it is in the table.
// Must not: call Home Assistant (the API client does), cache, retry, read the clock, import a feature, or say how a device is classed (the feature's `linkOf` does).
import type {PanelApi} from '../core/api.ts';
import type {IntegrationManifest} from '../core/ha.ts';

/** The manifests of the loaded integrations, by domain; `null` where they could not be read. */
export type Manifests = ReadonlyMap<string, IntegrationManifest>;

/** `cloud_push` and `cloud_polling`: the integration talks to the vendor's servers, not to the device. */
const CLOUD_CLASSES: ReadonlySet<string> = new Set(['cloud_push', 'cloud_polling']);

/** The manifest dependency of an integration whose devices are Bluetooth ones. */
export const BLUETOOTH_DEPENDENCY = 'bluetooth_adapters';

/** The common cloud integrations, for a house whose manifests could not be read (a table is a guess: the manifest wins where there is one). */
export const CLOUD_INTEGRATIONS: ReadonlySet<string> = new Set([
  'cloud',
  'ecobee',
  'fordpass',
  'hilo',
  'home_connect',
  'lg_thinq',
  'myq',
  'nest',
  'netatmo',
  'ring',
  'sensibo',
  'smartthings',
  'switchbot_cloud',
  'tesla_fleet',
  'tuya',
  'wallbox',
  'withings',
]);

/** The integrations of Bluetooth devices, for a house whose manifests could not be read. */
export const BLUETOOTH_INTEGRATIONS: ReadonlySet<string> = new Set([
  'bluetooth',
  'bthome',
  'govee_ble',
  'ibeacon',
  'inkbird',
  'switchbot',
  'togrill',
  'xiaomi_ble',
]);

/** Integrations that depend on `bluetooth_adapters` though their devices are mostly not Bluetooth ones (HomeKit accessories on the network or Thread). */
export const NOT_BLUETOOTH: ReadonlySet<string> = new Set(['homekit_controller']);

/** The manifests as a map by domain; the last of two rows for a domain wins. */
export function manifestMap(rows: readonly IntegrationManifest[]): Manifests {
  return new Map(rows.map(row => [row.domain, row]));
}

/** Reads the manifests through the API client; `null` when the call is refused or fails (the caller then uses the table), never a throw. */
export async function loadManifests(api: Pick<PanelApi, 'manifests'>): Promise<Manifests | null> {
  try {
    return manifestMap(await api.manifests({stale: false}));
  } catch {
    return null;
  }
}

/** Whether the integration is a cloud one: its manifest's `iot_class` when it has one, else the table. */
export function isCloud(manifests: Manifests | null, domain: string): boolean {
  const iotClass = manifests?.get(domain)?.iotClass;
  return iotClass ? CLOUD_CLASSES.has(iotClass) : CLOUD_INTEGRATIONS.has(domain);
}

/**
 * Whether the integration is one of Bluetooth devices: the manifest's dependencies when it has one, else the table. Names in the table are Bluetooth ones whatever the manifest says;
 * a cloud `iot_class` and `NOT_BLUETOOTH` are not, whatever the dependencies say.
 */
export function isBluetooth(manifests: Manifests | null, domain: string): boolean {
  if (BLUETOOTH_INTEGRATIONS.has(domain)) return true;
  if (NOT_BLUETOOTH.has(domain)) return false;
  const manifest = manifests?.get(domain);
  if (!manifest || (manifest.iotClass && CLOUD_CLASSES.has(manifest.iotClass))) return false;
  return manifest.dependencies.includes(BLUETOOTH_DEPENDENCY);
}
