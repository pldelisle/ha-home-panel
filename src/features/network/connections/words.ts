// The connection map's words (spec 54, ticket 2): what each node says under its name, the path of a device in a sentence, and the one sentence a screen reader hears for the drawing.
// Pattern: a pure view-model function, the words of the model (the model carries data, the catalog says it: `t` is an argument, so the module owns no locale), after `mapSentence` for the equipment map; a name a person gave is data
// and comes as it is (the model has run it through the display-name resolver). Source: spec 54 ("Interactions": the path in words and the sentence; "Québec French": the first list of words).
// Must not: import Lit, the DOM or the shell, read the clock, hold text a person reads (a catalog key says it), or decide where a device hangs (the model does).
import type {MessageKey} from '../../../core/i18n/en.ts';
import type {Translate} from '../../../core/i18n/messages.ts';
import {signalWord} from '../thread/model.ts';
import type {Link} from './link.ts';
import {type Branch, type ConnectionCounts, type ConnectionNode, type EdgeKind, type PathStep} from './model.ts';

const LINK_WORDS: Record<Link, MessageKey> = {
  ethernet: 'network.connections.link.ethernet',
  wifi: 'network.connections.link.wifi',
  thread: 'network.connections.link.thread',
  zigbee: 'network.connections.link.zigbee',
  zwave: 'network.connections.link.zwave',
  bluetooth: 'network.connections.link.bluetooth',
  cloud: 'network.connections.link.cloud',
  network: 'network.connections.link.network',
};

/** "over Thread": a hop's link in a path. The local network says nothing in a path, so it has no phrase. */
const PATH_WORDS: Record<Exclude<EdgeKind, 'network'>, MessageKey> = {
  ethernet: 'network.connections.path.ethernet',
  wifi: 'network.connections.path.wifi',
  thread: 'network.connections.path.thread',
  zigbee: 'network.connections.path.zigbee',
  zwave: 'network.connections.path.zwave',
  bluetooth: 'network.connections.path.bluetooth',
  cloud: 'network.connections.path.cloud',
  unknown: 'network.connections.path.unknown',
};

/** The links in the order a sentence lists them. */
const SENTENCE_LINKS: readonly Link[] = [
  'ethernet',
  'wifi',
  'thread',
  'zigbee',
  'zwave',
  'bluetooth',
  'cloud',
  'network',
];
const SENTENCE_WORDS: Record<Link, MessageKey> = {
  ethernet: 'network.connections.sentence.ethernet',
  wifi: 'network.connections.sentence.wifi',
  thread: 'network.connections.sentence.thread',
  zigbee: 'network.connections.sentence.zigbee',
  zwave: 'network.connections.sentence.zwave',
  bluetooth: 'network.connections.sentence.bluetooth',
  cloud: 'network.connections.sentence.cloud',
  network: 'network.connections.sentence.network',
};

/** What the node says: its title and the line under it. */
export interface NodeWords {
  title: string;
  sub: string;
}

/** The word of a link: "Ethernet", "Wi-Fi", "Local network". */
export const linkWord = (link: Link, t: Translate): string => t(LINK_WORDS[link]);

const groupTitle = (branch: Branch, t: Translate): string =>
  branch === 'thread' ? t('network.connections.group.thread') : linkWord(branch, t);

/** The caption under a column of the drawing: "Equipment and clients", or the radio's name ("Thread"). Drawn in capitals by the stylesheet, never written so. */
export const captionWord = (caption: 'equipment' | Branch, t: Translate): string =>
  caption === 'equipment' ? t('network.connections.caption.equipment') : linkWord(caption, t);

/** What a device is to the network: a border router or a coordinator, else the word of its link. */
export function roleWord(node: ConnectionNode, t: Translate): string {
  const link = node.link as Link;
  return node.coordinator
    ? t(link === 'thread' ? 'network.connections.role.borderRouter' : 'network.connections.role.coordinator')
    : linkWord(link, t);
}

/** The words of a node: a device's name and its link (or "Offline", or what it is: a border router, a coordinator); a group's name and its count; a count node's "11 devices" and how they connect. */
export function nodeWords(node: ConnectionNode, t: Translate): NodeWords {
  switch (node.role) {
    case 'home':
      return {title: t('network.connections.home'), sub: t('network.connections.home.sub')};
    case 'group': {
      const branch = node.branch as Branch;
      const sub =
        branch === 'thread'
          ? t('network.connections.pathUnknown')
          : t(branch === 'cloud' ? 'network.connections.services' : 'network.connections.devices', {n: node.devices});
      return {title: groupTitle(branch, t), sub};
    }
    case 'count': {
      const how =
        node.link === 'ethernet'
          ? t('network.connections.count.ethernet')
          : node.link === 'wifi'
            ? t('network.connections.count.wifi')
            : node.link
              ? linkWord(node.link, t)
              : '';
      return {title: t('network.connections.devices', {n: node.devices}), sub: how};
    }
    default:
      return {
        title: node.name as string,
        // a Thread device that hears its parent weakly says so where it is read (spec 56): the line is drawn in the critical colour too, but colour is never the only word
        sub:
          node.state === 'offline'
            ? t('network.connections.offline')
            : node.signal === 'weak'
              ? signalWord('weak', t)
              : roleWord(node, t),
      };
  }
}

/**
 * A device's path in a sentence: "Kitchen bulb, over Thread, through Den speaker, to Home Assistant". Each hop says its link but the local network, which says nothing; a path the house does not know says so;
 * a group is no hop to name, and its line is said only when it differs from the one before. '' for Home Assistant alone or no path.
 */
export function pathWords(path: readonly PathStep[], byId: ReadonlyMap<string, ConnectionNode>, t: Translate): string {
  if (path.length < 2) return '';
  const parts = [byId.get(path[0].id)?.name as string];
  let said = '';
  path.slice(0, -1).forEach(({via}, index) => {
    const hop = via === 'network' ? '' : t(PATH_WORDS[via as Exclude<EdgeKind, 'network'>]);
    // a group's line repeats the line of the device under it, and a device's the line of the one it goes through when they are the same (Thread through two routers): said once, until another line is
    if (hop && hop !== said) parts.push(hop);
    said = hop || said;
    const next = byId.get(path[index + 1].id) as ConnectionNode;
    if (next.role === 'device' || next.role === 'equipment')
      parts.push(t('network.connections.path.through', {name: next.name as string}));
  });
  parts.push(t('network.connections.path.home'));
  return parts.join(', ');
}

/** What a screen reader hears for the drawing: "42 devices: 6 by cable, 14 on Wi-Fi, 9 over Thread, 7 Zigbee, 3 Bluetooth, 4 through the cloud; 2 are offline". */
export function connectionSentence(counts: ConnectionCounts, t: Translate): string {
  if (!counts.total) return t('network.connections.sentence.none');
  const parts = SENTENCE_LINKS.filter(link => counts.byLink[link] > 0).map(link =>
    t(SENTENCE_WORDS[link], {n: counts.byLink[link]}),
  );
  return t('network.connections.sentence', {
    total: counts.total,
    parts: parts.join(', '),
    offline: counts.offline ? t('network.connections.sentence.offline', {n: counts.offline}) : '',
  });
}
