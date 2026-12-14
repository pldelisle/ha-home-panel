// The path strip of the connection map (spec 54, ticket 3): what the strip under the drawing says of the device chosen, worded: its path as a chain of hops, its link, state and last-seen time, and the buttons it has.
// Pattern: a pure view-model function (Fowler's humble object, the other half; the shape of `apSheetModel`): the model's `pathOf` gives the hops, `words.ts` the sentence, `open.ts` the sheet elsewhere; `t`, `fmt` and `now` are arguments.
// Source: spec 54 ("Interactions: Tap a device"): the path in words, the link type, the state and when it was last seen, Open where the device has a sheet elsewhere, a link to its page in Home Assistant; no control here.
// Must not: import Lit, the DOM or the shell, read the clock (the instant is an argument), send an event, or hold a string a person reads (the catalog says it).
import type {HassEntities, Registries} from '../../../core/hass.ts';
import type {Formatters} from '../../../core/i18n/format.ts';
import type {Translate} from '../../../core/i18n/messages.ts';
import type {IconName} from '../../../ui/icons.ts';
import {signalWord} from '../thread/model.ts';
import {nodeIcons} from './icons.ts';
import {openOf, type OpenRequest} from './open.ts';
import {pathOf, type ConnectionModel, type EdgeKind, type NodeState} from './model.ts';
import {linkWord, nodeWords, pathWords} from './words.ts';

/** One stop of the chain: a box, and the word of the line that leaves it for the next (null at Home Assistant). */
export interface StripHop {
  id: string;
  title: string;
  icon: IconName;
  /** The line to the next hop, and its word ("Thread", "Network", "Path unknown"). */
  via: EdgeKind | null;
  viaWord: string | null;
}

export interface StripView {
  id: string;
  name: string;
  hops: StripHop[];
  /** The whole path as a sentence, for a screen reader. */
  sentence: string;
  /** The device's own link, in a word. */
  link: string;
  /** How well a Thread device hears its parent ("Weak signal"), from the Thread RSSI integration (spec 56); null for any other device. */
  signal: string | null;
  state: NodeState;
  stateWord: string;
  seen: string;
  open: OpenRequest | null;
  /** The device's page in Home Assistant, opened in the top window; null for a node that is no registry device (a client). */
  haPath: string | null;
}

export interface StripDeps {
  t: Translate;
  fmt: Pick<Formatters, 'ago'>;
  now: number;
}

/** The path of Home Assistant's own page for a device. */
export const haPathOf = (deviceId: string): string => `/config/devices/device/${deviceId}`;

/**
 * The strip of a device of the tree, or null for an id that is no device (Home Assistant, a group, a count node: the strip then asks for a choice). `tree` is the whole house, so a device a count node hides has its path.
 */
export function stripOf(
  tree: ConnectionModel,
  id: string,
  registries: Registries,
  states: HassEntities,
  deps: StripDeps,
): StripView | null {
  const node = tree.byId.get(id);
  if (!node || (node.role !== 'device' && node.role !== 'equipment')) return null;
  const {t, fmt, now} = deps;
  const icons = nodeIcons(tree, registries, states);
  const path = pathOf(tree, id);
  const hops = path.map(({id: hopId, via}): StripHop => {
    const hop = tree.byId.get(hopId)!;
    return {
      id: hopId,
      title: hop.name ?? nodeWords(hop, t).title,
      icon: icons.get(hopId) ?? 'more',
      via,
      viaWord: via === null ? null : hopWord(via, t),
    };
  });
  const kind = tree.equipmentDevices.find(device => device.id === id)?.kind;
  return {
    id,
    name: node.name as string,
    hops,
    sentence: pathWords(path, tree.byId, t),
    link: linkWord(node.link!, t),
    signal: node.signal && node.signal !== 'unknown' && node.signal !== 'lan' ? signalWord(node.signal, t) : null,
    state: node.state,
    stateWord: t(`network.connections.state.${node.state}`),
    seen:
      node.lastSeen === null
        ? t('network.connections.never')
        : t('network.connections.ago', fmt.ago(node.lastSeen, now)),
    open: openOf(id, kind, registries, states),
    haPath: registries.devices?.[id] ? haPathOf(id) : null,
  };
}

/** The word on the line between two boxes of the chain: the link, "Network" for the local network, "Path unknown" for a line the house does not know. */
function hopWord(via: EdgeKind, t: Translate): string {
  if (via === 'network') return t('network.connections.strip.network');
  if (via === 'unknown') return t('network.connections.pathUnknown');
  return linkWord(via, t);
}
