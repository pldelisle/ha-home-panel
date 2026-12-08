// The television port: what a TV source must answer (`TvSource`), the generic inputs it fills (`TvInputs`) and what the sources share.
// Pattern: strategy (Gamma et al., Design Patterns), one interface and two adapters; each adapter is an anti-corruption layer
// (Evans). A set with no name of its own is worded by a catalog key (`defaultName`) that the model translates; the TV and
// wake-button rules are the legacy panel's `tv()`'s, which #266 deleted with the legacy stack.
// Must not: import an adapter, a feature or the DOM, call the catalog (the model does), or read the clock.
import type {HassEntities, Registries} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf, isHidden} from '../core/registry.ts';
import {isAvailable, textAttributeOf} from '../core/states.ts';

export interface TvInputs {
  /** `media_player.*`. */
  id: string;
  /** The name the household gave the device, through the resolver; null when it gave none (the model words `defaultName`). */
  name: string | null;
  /** The catalog message that names a set with no name of its own: `tv.name ?? t(tv.defaultName)`. */
  defaultName: MessageKey;
  areaId: string | null;
  /** The `button.*` to press when turning the set on fails; null when the house has none. */
  wakeButton: string | null;
  /** `on` is any state but `off`. */
  state: 'off' | 'on' | 'unavailable';
  /** The input, as the card shows it: everything from a dash on dropped, a full-width ampersand made plain. */
  source: string | null;
  /** The input as the pane's sub-line shows it: only what a dash opens is cut, and a full-width ampersand stays (the legacy line's rule). */
  summarySource: string | null;
  muted: boolean;
  /** What the player says it does: `playing` or `paused`; `unknown` for a set that reports only `on`, whose button cannot say what a press does. */
  playback: 'playing' | 'paused' | 'unknown';
  /** The volume, from 0 to 1, or null when the set reports none. */
  volume: number | null;
  /** `supported_features`, a bit field; 0 when the set gives none. */
  features: number;
  /** What the set says is on (`media_title`), or null. */
  title: string | null;
  /** The picture of what is on, as the set gives its address, or null. */
  picture: string | null;
  /** The set's `source_list`: its inputs and, for some sets, its apps; empty when it gives none. */
  sources: string[];
  /** The input as Home Assistant names it (the `source_list` entry), uncut, or null. */
  rawSource: string | null;
  /** The `remote.*` of the same set, or null: the remote's arrows are sent through it. */
  remote: string | null;
  /** The remote's key names for this platform (spec 53), or null when the source does not know them: no arrows then. */
  keys: RemoteKeys | null;
  /** The apps to offer when `sources` lists none, each launched by its id (`play_media`, type `app`); empty when the source knows none. */
  apps: readonly TvApp[];
}

/** The remote's keys, as the remote sheet draws them (spec 53). */
export type RemoteKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'home';

/** A platform's names for the remote's keys, which `remote.send_command` takes. */
export type RemoteKeys = Readonly<Record<RemoteKey, string>>;

/** An app a set can open by its id, when its source list does not name its apps. */
export interface TvApp {
  name: string;
  id: string;
}

export interface TvSource {
  /** `samsung-tv`, `tv-entity`. */
  readonly name: string;
  /** The players this source would pick, in preference order; the first source with any wins. */
  candidates(states: HassEntities, registries: Registries): string[];
  read(id: string, states: HassEntities, registries: Registries, names: Names): TvInputs;
}

/** The visible media players that say they are a television, in the order the house lists them. */
export function visibleTvs(states: HassEntities, registries: Registries): string[] {
  return Object.keys(states).filter(
    id => id.startsWith('media_player.') && states[id].attributes.device_class === 'tv' && !isHidden(id, registries),
  );
}

/** The first `button.wake_on_lan_*` whose name mentions a TV: a rule-feeding read of `friendly_name`. */
const wakeButtonOf = (states: HassEntities): string | null =>
  Object.keys(states).find(
    id => id.startsWith('button.wake_on_lan_') && /tv/i.test(textAttributeOf(states, id, 'friendly_name') ?? ''),
  ) ?? null;

/** What a dash opens is the app's detail, which no line of the pane shows. */
const withoutDetail = (source: unknown): string | null =>
  typeof source === 'string' ? source.replace(/\s+[-–].*$/, '') : null;

/** The input as the card shows it: no detail, and Home Assistant writes `＆` full width. */
const cleanSource = (source: unknown): string | null => withoutDetail(source)?.replace(/＆/g, '&') ?? null;

/**
 * What every source reads the same way. `fallbackName` is the name a set whose device the household did not name goes by
 * in this source's integration, or null; it is a function so the resolver is asked only then.
 */
export function readSet(
  id: string,
  states: HassEntities,
  registries: Registries,
  names: Names,
  fallbackName: () => string | null,
): Omit<TvInputs, 'defaultName' | 'keys' | 'apps'> {
  const deviceId = registries.entities?.[id]?.device_id ?? '';
  const device = registries.devices?.[deviceId];
  const state = states[id];
  return {
    id,
    name: device?.name_by_user ? names.name(deviceId) : fallbackName(),
    areaId: areaOf(id, registries) || null,
    wakeButton: wakeButtonOf(states),
    state: !isAvailable(state) ? 'unavailable' : state.state === 'off' ? 'off' : 'on',
    source: cleanSource(state.attributes.source),
    summarySource: withoutDetail(state.attributes.source),
    muted: !!state.attributes.is_volume_muted,
    playback: state.state === 'playing' || state.state === 'paused' ? state.state : 'unknown',
    volume: typeof state.attributes.volume_level === 'number' ? state.attributes.volume_level : null,
    features: typeof state.attributes.supported_features === 'number' ? state.attributes.supported_features : 0,
    title:
      typeof state.attributes.media_title === 'string' && state.attributes.media_title
        ? state.attributes.media_title
        : null,
    picture: typeof state.attributes.entity_picture === 'string' ? state.attributes.entity_picture : null,
    sources: Array.isArray(state.attributes.source_list)
      ? state.attributes.source_list.filter((entry): entry is string => typeof entry === 'string')
      : [],
    rawSource: typeof state.attributes.source === 'string' ? state.attributes.source : null,
    remote: remoteOf(id, states, registries),
  };
}

/**
 * The `remote.*` of the same set: the visible one on the player's device, else the one whose object id is the player's
 * (`media_player.living_room_tv` and `remote.living_room_tv`), else null.
 */
export function remoteOf(id: string, states: HassEntities, registries: Registries): string | null {
  const deviceId = registries.entities?.[id]?.device_id;
  const remotes = Object.keys(states).filter(other => other.startsWith('remote.') && !isHidden(other, registries));
  const sameDevice = deviceId ? remotes.find(other => registries.entities?.[other]?.device_id === deviceId) : undefined;
  return sameDevice ?? remotes.find(other => other === `remote.${id.slice('media_player.'.length)}`) ?? null;
}

/** The platform of an entity in the registry, or an empty string. */
export const platformOf = (id: string | null, registries: Registries): string =>
  (id && registries.entities?.[id]?.platform) || '';
