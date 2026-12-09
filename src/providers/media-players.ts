// speakers: the media players that are speakers, each with its area and the name it goes by in that room.
// Pattern: a pure rule over states and registries (Bernhardt, functional core); a provider since #264 (ADR 0025), because Media and the
// smart stack's now-playing card both read it. The two platforms it leaves out have their own controls (a camera's speaker, the television).
// `NOT_SPEAKERS` and the name rule copy the legacy `speakers()`, which #266 deletes with the legacy stack, its last reader.
// What each player is comes from its device's row in the device registry (`speakerDeviceOf`): a HomePod mini, a HomePod or an Apple TV by the model the integration reports, else a speaker.
// Must not: read the DOM, the clock or `hass` itself, reorder the players (the baselines depend on the house's order) or hold text for the household.
import {fold} from '../core/fold.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf, isHidden} from '../core/registry.ts';

/** A speaker as the pane lists it, before its state is read. */
export interface Speaker {
  /** `media_player.*`. */
  id: string;
  /** The area it sits in; never empty, a player with no area is not listed. */
  areaId: string;
  /** Its name without the words of its area. */
  name: string;
  /** What the device is, which picks its icon and its drawing: `speaker` when the registry does not say. */
  device: SpeakerDevice;
}

/** The players the panel draws as themselves; any other is a `speaker`. */
export type SpeakerDevice = 'speaker' | 'homePodMini' | 'homePod' | 'appleTv';

/**
 * What a player's device is, by the registry's model: "HomePod mini" (or its hardware id `AudioAccessory5,*`) is a HomePod mini, any other
 * "HomePod" (`AudioAccessory1,*` and `6,*`) a HomePod, "Apple TV" (`AppleTV*`) an Apple TV. The maker must be Apple when the registry names one,
 * so another brand's model that happens to share a word is still a speaker. A player with no device, or a model the rule does not know, is a `speaker`.
 */
export function speakerDeviceOf(id: string, {entities, devices}: Registries): SpeakerDevice {
  const deviceId = entities?.[id]?.device_id;
  const device = deviceId ? devices?.[deviceId] : undefined;
  if (!device) return 'speaker';
  const maker = fold(device.manufacturer ?? '');
  if (maker && !maker.includes('apple')) return 'speaker';
  // spaces, dashes and underscores dropped, so "HomePod Mini", "HomePod_mini" and "homepodmini" read the same
  const model = fold(device.model ?? '').replace(/[\s_-]+/g, '');
  if (/homepodmini|audioaccessory5/.test(model)) return 'homePodMini';
  if (/homepod|audioaccessory[16]/.test(model)) return 'homePod';
  if (/appletv/.test(model)) return 'appleTv';
  return 'speaker';
}

/** Platforms whose players are not speakers for this list: a camera's speaker and a television have controls of their own. */
const NOT_SPEAKERS = ['unifiprotect', 'samsungtv'];

/** The words of a name, folded; a possessive's `'s` is not part of a word (`Mom's` is `Mom`). */
const words = (text: string): string[] =>
  fold(text)
    .replace(/'s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * A name without the words of the areas given, as a room's own tile says it ("Living Room TV" in the Living room is "TV"); a name
 * that would be emptied is kept whole. Both the speakers' names and a room view's television use it.
 */
export function withoutWords(full: string, ...areaNames: string[]): string {
  const drop = new Set(areaNames.flatMap(words));
  const short = full
    .split(/\s+/)
    .filter(word => !drop.has(words(word)[0]))
    .join(' ');
  return short || full;
}

/** Every visible player that is not the television (`tvId`, null when there is none) and sits in an area, in the house's order. */
export function speakers(states: HassEntities, registries: Registries, names: Names, tvId: string | null): Speaker[] {
  return Object.keys(states)
    .filter(
      id =>
        id.startsWith('media_player.') &&
        id !== tvId &&
        !isHidden(id, registries) &&
        !NOT_SPEAKERS.includes(registries.entities?.[id]?.platform ?? ''),
    )
    .map(id => ({id, areaId: areaOf(id, registries)}))
    .filter(({areaId}) => areaId)
    .map(({id, areaId}) => {
      // the area's name as Home Assistant gives it and as the panel shows it: the words of both are the ones to drop
      const area = registries.areas?.[areaId]?.name ?? '';
      // "HomePod mini Kitchen" in the Kitchen is just "HomePod mini"
      return {
        id,
        areaId,
        name: withoutWords(names.name(id), area, area ? names.name(areaId) : ''),
        device: speakerDeviceOf(id, registries),
      };
    });
}
