// Any visible media player that says it is a television (`device_class` `tv`), as a TV source: the generic one, tried last.
// Pattern: an adapter behind the TvSource strategy (Gamma et al.); it is the fallback when no Samsung set exists, and it
// names the set through the resolver, leaving the placeholder `TV` to the catalog (anti-corruption layer, Evans).
// The remote's key names are the platforms' own (spec 53), chosen by the remote's platform, not the player's.
// Must not: know an integration beyond those key names, call the catalog (the model translates `defaultName`) or hold a string the household reads.
import {platformOf, readSet, visibleTvs, type RemoteKeys, type TvSource} from './tv-source.ts';

/** The remote keys of the platforms whose remotes take named keys (spec 53), by the remote's platform. */
export const REMOTE_KEYS: Readonly<Record<string, RemoteKeys>> = {
  androidtv_remote: {
    up: 'DPAD_UP',
    down: 'DPAD_DOWN',
    left: 'DPAD_LEFT',
    right: 'DPAD_RIGHT',
    ok: 'DPAD_CENTER',
    back: 'BACK',
    home: 'HOME',
  },
  apple_tv: {up: 'up', down: 'down', left: 'left', right: 'right', ok: 'select', back: 'menu', home: 'home'},
};

export const tvEntitySource: TvSource = {
  name: 'tv-entity',

  candidates: visibleTvs,

  read: (id, states, registries, names) => {
    // an empty placeholder means "no name", where the legacy panel wrote `name(id, 'TV')`
    const set = readSet(id, states, registries, names, () => names.name(id, '') || null);
    return {...set, defaultName: 'media.tv', keys: REMOTE_KEYS[platformOf(set.remote, registries)] ?? null, apps: []};
  },
};
