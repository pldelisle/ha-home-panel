// networkModel: the UniFi network in, the strings, figures and tones the Network bar, its Wi-Fi tiles and its access point tiles place out.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler): it reads no clock, no `hass` and no store, words every message through `deps.t` and every number through `deps.fmt`. The blocks that later tickets
// fill (the Internet, the devices, the equipment) are null here, so the element never meets a block the model does not word.
// Must not: import the DOM, Lit or the shell, read the clock, or hold text the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {UnifiInputs, UnifiState} from '../../providers/unifi-network.ts';
import type {NetworkInputs} from './inputs.ts';

/** What the model's words are made with. */
export interface NetworkModelDeps {
  t: Translate;
  fmt: Formatters;
}

/** The words of an access point's four states. */
const STATE_WORDS: Record<UnifiState, MessageKey> = {
  online: 'network.state.online',
  offline: 'network.state.offline',
  upgrading: 'network.state.upgrading',
  unknown: 'network.state.unknown',
};

/** One tile of the page: a Wi-Fi network or an access point, as the kit's stat tile says it. */
export interface NetworkTile {
  /** The Wi-Fi network's entity id, or the access point's device id. */
  id: string;
  name: string;
  /** The line under the name: "Wi-Fi network", or the access point's state. */
  sub: string;
  /** The device count; undefined when the house has no reading for it (the integration's count sensors are off by default, and an access point that is not online has none). */
  value: string | undefined;
  /** What follows the count: "devices". */
  unit: string | undefined;
  /** `bad` for an access point that is not online, which the tile draws in the warning colour. */
  tone: 'ok' | 'bad';
}

export interface WifiView {
  networks: NetworkTile[];
  accessPoints: NetworkTile[];
}

export interface NetworkViewModel {
  /** The bar's sub-line ("9 devices"), and the More word; empty when the house cannot say how many devices are on the network. */
  line: string;
  /** The Wi-Fi networks and the access points; null for a house with no UniFi. */
  wifi: WifiView | null;
  // the blocks of the tickets that follow, which the page does not draw yet
  internet: null;
  devices: null;
  equipment: null;
}

/** The count of devices on the network in words, or '' when the house has no tracker to count: "nothing known" is not "0 devices". */
function lineOf(unifi: UnifiInputs | null, t: Translate): string {
  return unifi && unifi.clients.total > 0 ? t('network.devices', {n: unifi.clients.connected}) : '';
}

/** The More sheet's word for the subject: the bar's line, or null when the house has none. */
export const networkBrief = (inputs: NetworkInputs, t: Translate): string | null => lineOf(inputs.unifi, t) || null;

/** The Network page's view, from the inputs, in the language `deps.t` words. */
export function networkModel(inputs: NetworkInputs, deps: NetworkModelDeps): NetworkViewModel {
  const {t, fmt} = deps;
  const {unifi} = inputs;
  // the unit follows the figure on the tile with nothing between them: a no-break space is the gap
  const count = (clients: number | null) =>
    clients === null
      ? {value: undefined, unit: undefined}
      : {value: whole(fmt, clients), unit: `\u00a0${t('network.devicesUnit', {n: Math.round(clients)})}`};
  return {
    line: lineOf(unifi, t),
    wifi: unifi && {
      networks: unifi.wlans.map(({id, name, clients}) => ({
        id,
        name,
        sub: t('network.wifi.sub'),
        ...count(clients),
        tone: 'ok',
      })),
      accessPoints: unifi.devices
        .filter(device => device.kind === 'ap')
        .map(({id, name, state, clients}) => ({
          id,
          name,
          sub: t(STATE_WORDS[state]),
          // an access point that is not online has no devices on it, whatever its last count was
          ...count(state === 'online' ? clients : null),
          tone: state === 'online' ? 'ok' : 'bad',
        })),
    },
    internet: null,
    devices: null,
    equipment: null,
  };
}
