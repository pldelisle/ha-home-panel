// The `samsungtv` platform as a TV source: preferred when both it and a generic set exist, and named `Samsung TV` by the
// catalog when the household did not name the device.
// Pattern: an adapter behind the TvSource strategy (Gamma et al.), first in the list; the integration's naming stays here (Evans).
// Its filters copy the legacy `tv()`, which #266 deletes with the legacy stack, its last reader.
// It also names the set's remote keys and the apps it can open by id (spec 53).
// Must not: pick the television (`findTv` does), call the catalog (the model translates `defaultName`) or press a button.
import {readSet, visibleTvs, type RemoteKeys, type TvApp, type TvSource} from './tv-source.ts';

/** The remote's keys on a Samsung set, which `remote.send_command` takes (spec 53). */
export const SAMSUNG_KEYS: RemoteKeys = {
  up: 'KEY_UP',
  down: 'KEY_DOWN',
  left: 'KEY_LEFT',
  right: 'KEY_RIGHT',
  ok: 'KEY_ENTER',
  back: 'KEY_RETURN',
  home: 'KEY_HOME',
};

/** The apps a Samsung set offers when its source list names none, by their Tizen app ids (`play_media`, type `app`). */
export const SAMSUNG_APPS: readonly TvApp[] = [
  {name: 'Netflix', id: '3201907018807'},
  {name: 'YouTube', id: '111299001912'},
  {name: 'Prime Video', id: '3201910019365'},
  {name: 'Disney+', id: '3201901017640'},
];

export const samsungTvSource: TvSource = {
  name: 'samsung-tv',

  // the legacy filter: a Samsung player is a television only when it also says `device_class` `tv`
  candidates: (states, registries) =>
    visibleTvs(states, registries).filter(id => registries.entities?.[id]?.platform === 'samsungtv'),

  read: (id, states, registries, names) => ({
    ...readSet(id, states, registries, names, () => null),
    defaultName: 'media.samsungTv',
    keys: SAMSUNG_KEYS,
    apps: SAMSUNG_APPS,
  }),
};
