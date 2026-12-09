// PanelHass: the subset of Home Assistant's frontend `hass` object that the panel reads or calls, typed once.
// Pattern: anti-corruption layer in type form (Evans, Domain-Driven Design); entity, config and user types come from
// home-assistant-js-websocket (types only), the frontend-only parts are declared here from what the panel uses.
// Must not: import at runtime, hold any value, or grow a property the panel does not read.
import type {HassEntity, HassEntities, HassConfig, HassUser, Connection} from 'home-assistant-js-websocket';

export type {HassEntity, HassEntities};

/** One row of the entity registry (hass.entities). */
export interface EntityRegistryEntry {
  entity_id: string;
  area_id?: string | null;
  device_id?: string | null;
  platform?: string;
  name?: string | null;
  /** True when the entity is hidden in the registry; the panel does not offer a hidden entity. */
  hidden?: boolean;
  /** Who disabled the entity (`user`, `integration`, ...); null or missing for one that is enabled. A disabled entity has no state, so the panel offers none. */
  disabled_by?: string | null;
  /** `diagnostic` or `config` for an entity Home Assistant files under its device's settings; null or missing for a primary one. */
  entity_category?: string | null;
  /** The key the integration names the entity's role by (`device_state`, `wlan_clients`, ...), which the panel reads before any name or id; null or missing when it has none. */
  translation_key?: string | null;
}

/** One row of the device registry (hass.devices). */
export interface DeviceRegistryEntry {
  id: string;
  area_id?: string | null;
  name?: string | null;
  name_by_user?: string | null;
  /** The maker the integration reports, as Home Assistant shows it under the device. */
  manufacturer?: string | null;
  /** The model the integration reports (`UDMB`, `USW-Pro-24`, ...); null or missing when it gives none. */
  model?: string | null;
  /** The id of the device this one hangs off (a meshed access point's parent); null or missing when it has none. */
  via_device_id?: string | null;
  /** The device's connections, as Home Assistant lists them: `['mac', 'aa:bb:...']`. */
  connections?: [string, string][];
  /** For a child device (a switch’s port, in recent Home Assistant releases), the id of the device it belongs to; null or missing otherwise. */
  parent_device_id?: string | null;
  /** `service` for an entry that is a service, not a device (a weather forecast, the sun, a Supervisor add-on); null or missing for a device. */
  entry_type?: string | null;
}

/** One row of the area registry (hass.areas). */
export interface AreaRegistryEntry {
  area_id: string;
  name: string;
  /** The picture the household gave the area in Home Assistant (a path on its own server, such as `/api/image/serve/<id>/512x512`), or null. */
  picture?: string | null;
}

/** The profile's language and formats (hass.locale). */
export interface PanelLocale {
  language: string;
  number_format?: string;
  time_format?: string;
}

/** How the frontend shows its sidebar on this browser (`hass.dockedSidebar`, frontend `src/types.ts`); `hass-dock-sidebar` changes it. */
export type DockedSidebar = 'docked' | 'always_hidden' | 'auto';

export interface PanelHass {
  states: HassEntities;
  entities?: Record<string, EntityRegistryEntry>;
  devices?: Record<string, DeviceRegistryEntry>;
  areas?: Record<string, AreaRegistryEntry>;
  config: Pick<HassConfig, 'time_zone' | 'latitude' | 'longitude'> & {
    country?: string | null;
    location_name?: string;
    currency?: string | null;
    /** Home Assistant's own version (`2026.12.0`), for the diagnostics text. */
    version?: string;
    /** Home Assistant's unit system; only the temperature's unit is read (spec 48). */
    unit_system?: {temperature?: string};
  };
  /** The signed-in person: `id` is what the system data's `look_only` lists (spec 41). */
  user?: Pick<HassUser, 'id' | 'name' | 'is_admin'>;
  locale?: PanelLocale;
  language?: string;
  /** The frontend's sidebar on this browser: Kiosk hides it and gives it back as it was (spec 41). */
  dockedSidebar?: DockedSidebar;
  services?: Record<string, Record<string, unknown>>;
  /** The frontend's: `returnResponse` true makes it resolve to `{context, response}`, the service's reply under `response`. */
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
    notifyOnError?: boolean,
    returnResponse?: boolean,
  ): Promise<unknown>;
  callWS<T = unknown>(msg: {type: string} & Record<string, unknown>): Promise<T>;
  /** The frontend's: a `fetch` of one of Home Assistant's own paths with the user's token in the header (never in the URL). The photo upload is its one use (spec 41, D9). */
  fetchWithAuth?(path: string, init?: RequestInit): Promise<Response>;
  connection?: Pick<Connection, 'subscribeMessage'>;
}

/** The three registries a rule reads to find a platform, a device or an area: what `PanelHass` holds besides the states. */
export type Registries = Pick<PanelHass, 'entities' | 'devices' | 'areas'>;
