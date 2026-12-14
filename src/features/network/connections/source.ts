// Where the connection map reads from (spec 54, ticket 3): the manifests of the integrations through the API client, the tree of the house at the store's hass, and the entity ids the sheet listens to.
// Pattern: lazy load (Fowler, PoEAA) over the provider's `loadManifests` (one read for each API client, shared by the button on the map card and the sheet, as `historyFor` shares the strips), and a memoized read like `networkOf`:
// the tree is rebuilt only when the hass, the names, the manifests, the equipment, the Thread signal or the household's hidden devices change. A host that asks is told to draw again when the manifests arrive; until then (and for a house whose call fails) the provider's tables class the devices.
// Must not: call Home Assistant but through the API client, retry a failed call (the tables stand in), draw or word anything, read the clock, or keep a reply for another API client.
import type {PanelApi} from '../../../core/api.ts';
import type {PanelStore} from '../../../core/store.ts';
import {registriesOf} from '../../../core/registry.ts';
import {loadManifests, type Manifests} from '../../../providers/integration-manifests.ts';
import {networkOf} from '../inputs.ts';
import {routerName} from '../thread/model.ts';
import {clientsOf} from './clients.ts';
import {connectionTree, type ConnectionModel} from './model.ts';

/** A host, as the loader knows it: it can be told to draw again. */
type Host = {requestUpdate(): void};

/** The manifests of one API client: undefined until they have been asked for and answered, null when the call failed. */
export class ManifestLoader {
  private value: Manifests | null | undefined;
  private started = false;
  private readonly hosts = new Set<Host>();

  constructor(private readonly api: Pick<PanelApi, 'manifests'>) {}

  /** The manifests (undefined while they are on their way, null when they could not be read). The first call asks; a host is told to draw again once they arrive. */
  get(host?: Host): Manifests | null | undefined {
    if (this.value !== undefined) return this.value;
    if (host) this.hosts.add(host);
    if (!this.started) {
      this.started = true;
      void loadManifests(this.api).then(manifests => {
        this.value = manifests;
        for (const waiting of this.hosts) waiting.requestUpdate();
        this.hosts.clear();
      });
    }
    return undefined;
  }

  /** A host is gone: it is no longer told. */
  leave(host: Host): void {
    this.hosts.delete(host);
  }
}

const loaders = new WeakMap<object, ManifestLoader>();

/** The one loader of an API client, shared by everything of its panel that asks. */
export function manifestLoaderFor(api: Pick<PanelApi, 'manifests'>): ManifestLoader {
  let loader = loaders.get(api);
  if (!loader) loaders.set(api, (loader = new ManifestLoader(api)));
  return loader;
}

type Reading = Pick<PanelStore, 'hass' | 'names' | 'config' | 't'>;

// the tree last read for a hass, as `networkOf` keeps its inputs: a button and a sheet that ask for the same house read it once
const memo = new WeakMap<
  object,
  {
    names: object;
    unifi: object | null;
    thread: object | null;
    manifests: object | null;
    hide: readonly string[];
    tree: ConnectionModel;
  }
>();

/** The tree of the house as the store has it now, classed with these manifests (null: the provider's tables), or null before Home Assistant has answered. */
export function connectionTreeOf(store: Reading, manifests: Manifests | null): ConnectionModel | null {
  const {hass, names, config} = store;
  if (!hass) return null;
  const hide = config.network.hide;
  const inputs = networkOf(store);
  const unifi = inputs?.unifi ?? null;
  const thread = inputs?.thread ?? null;
  const hit = memo.get(hass);
  if (
    hit &&
    hit.names === names &&
    hit.unifi === unifi &&
    hit.thread === thread &&
    hit.manifests === manifests &&
    hit.hide === hide
  )
    return hit.tree;
  const registries = registriesOf(hass);
  const clients = clientsOf(unifi, registries, hass.states, names);
  const tree = connectionTree({
    registries,
    states: hass.states,
    manifests,
    unifi,
    names,
    clients,
    hide,
    thread: thread && {inputs: thread, routerName: router => routerName(router, store.t)},
  });
  memo.set(hass, {names, unifi, thread, manifests, hide, tree});
  return tree;
}

const idsMemo = new WeakMap<object, readonly string[]>();

/**
 * The ids the sheet reads: every enabled entity of a device, which is what says whether a device is online and when it was last seen. Walks the registry only, never a state, and is kept for as long as the entity registry is the same object.
 */
export function connectionIds({hass}: Pick<PanelStore, 'hass'>): readonly string[] {
  if (!hass?.entities) return [];
  const hit = idsMemo.get(hass.entities);
  if (hit) return hit;
  const ids = Object.values(hass.entities)
    .filter(entity => entity.device_id && !entity.disabled_by)
    .map(entity => entity.entity_id);
  idsMemo.set(hass.entities, ids);
  return ids;
}
