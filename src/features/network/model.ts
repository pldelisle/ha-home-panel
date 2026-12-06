// networkModel: the UniFi network in, the strings, figures and tones the Network bar, its Wi-Fi tiles, its access point tiles, its equipment cards and its map place out; switchSheetModel: the same for one switch's or gateway's sheet of ports.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler): it reads no clock (`deps.now` is the instant), no `hass` and no store, words every message through `deps.t` and every number through `deps.fmt`.
// The blocks that later tickets fill (the Internet and the devices) are null here, so the element never meets a block the model does not word.
// Must not: import the DOM, Lit or the shell, read the clock, or hold text the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {percent, temperature, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {UnifiInputs, UnifiState} from '../../providers/unifi-network.ts';
import type {IconName} from '../../ui/icons.ts';
import type {NetworkInputs} from './inputs.ts';
import {mapLayout, type MapGeometry} from './map.ts';
import {PORT_COLORS, portLayout, type PortCell, type PortSpeed} from './ports.ts';
import {adminHints, firmwareCount, uptimeSpan} from './rules.ts';

/** What the model's words are made with, and the instant the uptimes are counted to (the model reads no clock). */
export interface NetworkModelDeps {
  t: Translate;
  fmt: Formatters;
  now: number;
  /** The person is an admin: a card opens its sheet for the hint on a device with no port sensors, and the sheet says it. */
  isAdmin: boolean;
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

/** A ring of an equipment card: how far along (0 to 1, whatever the value: no threshold colours it), its figure ("43%") and the word under it. */
export interface GaugeView {
  value: number;
  text: string;
  label: string;
}

/** One card of the page: the gateway or a switch. */
export interface EquipmentTile {
  /** The device registry id. */
  id: string;
  kind: 'gateway' | 'switch';
  name: string;
  /** The device's state in words: "Online". */
  state: string;
  /** `bad` for a device that is not online, which the card draws in the warning colour. */
  tone: 'ok' | 'bad';
  /** "Up 12 days"; null when the device has no uptime sensor. */
  uptime: string | null;
  /** The CPU and memory rings; null for a device with no such sensor, which draws no ring. */
  cpu: GaugeView | null;
  memory: GaugeView | null;
  /** The hottest temperature sensor's reading, "52.0°"; null when it has none. */
  temperature: string | null;
  /** The card opens the device's sheet of ports: the device has ports to show, or the person is an admin and the sheet has a hint to give. */
  opens: boolean;
}

export interface EquipmentView {
  /** The gateway, then the switches, each by name. */
  devices: EquipmentTile[];
  /** The firmware updates waiting, the access points' included (the bar's chip says it). */
  firmware: number;
  /** How the equipment connects; null for a house with no gateway. */
  map: MapGeometry | null;
}

export interface NetworkViewModel {
  /** The bar's sub-line ("9 devices"), and the More word; empty when the house cannot say how many devices are on the network. */
  line: string;
  /** The Wi-Fi networks and the access points; null for a house with no UniFi. */
  wifi: WifiView | null;
  /** The gateway's and the switches' cards and the firmware count; null for a house with no UniFi. */
  equipment: EquipmentView | null;
  // the blocks of the tickets that follow, which the page does not draw yet
  internet: null;
  devices: null;
}

/** The count of devices on the network in words, or '' when the house has no tracker to count: "nothing known" is not "0 devices". */
function lineOf(unifi: UnifiInputs | null, t: Translate): string {
  return unifi && unifi.clients.total > 0 ? t('network.devices', {n: unifi.clients.connected}) : '';
}

/** The More sheet's word for the subject: the bar's line, or null when the house has none. */
export const networkBrief = (inputs: NetworkInputs, t: Translate): string | null => lineOf(inputs.unifi, t) || null;

/** The Network page's view, from the inputs, in the language `deps.t` words. */
export function networkModel(inputs: NetworkInputs, deps: NetworkModelDeps): NetworkViewModel {
  const {t, fmt, now, isAdmin} = deps;
  const {unifi} = inputs;
  // a ring's figure and word, for a device that has the sensor; the ring is the reading over a hundred
  const gauge = (reading: number | null, label: MessageKey): GaugeView | null =>
    reading === null
      ? null
      : {value: reading / 100, text: t('network.percent', {n: percent(fmt, reading)}), label: t(label)};
  const map = mapLayout(unifi?.devices ?? []);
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
    equipment: unifi && {
      devices: unifi.devices.flatMap(({id, kind, name, state, upSince, cpu, memory, temperature: hottest, ports}) => {
        if (kind === 'ap') return [];
        const span = uptimeSpan(upSince, now);
        return {
          id,
          kind,
          name,
          state: t(STATE_WORDS[state]),
          tone: state === 'online' ? 'ok' : 'bad',
          uptime: span && t('network.up', {unit: span.unit, n: span.n}),
          cpu: gauge(cpu, 'network.cpu'),
          memory: gauge(memory, 'network.memory'),
          temperature: hottest === null ? null : temperature(fmt, hottest),
          opens: ports.length > 0 || isAdmin,
        };
      }),
      firmware: firmwareCount(unifi),
      map: map.nodes.length ? map : null,
    },
    internet: null,
    devices: null,
  };
}

/** One port of the sheet's panel, as `<hp-port-panel>` draws it: where, in what colour, and the words. */
export interface PortView {
  /** The provider's key, which the sheet keeps the chosen port by. */
  key: string;
  row: 0 | 1;
  col: number;
  sfp: boolean;
  color: string;
  /** An outline, not filled: no link or no reading. */
  down: boolean;
  /** What the port reads on the panel: its number ("3", and "1" for the first SFP port, which the group on the right tells from port 1), and nothing for a named port (its name is below the panel when it is chosen). The name a screen reader says holds it. */
  text: string;
  /** "Port 3", "SFP 1" or the name the household gave it. */
  label: string;
  /** "1 Gb/s", "No link" or "No reading". */
  speed: string;
  /** What a screen reader says: "Port 3, 1 Gb/s". */
  aria: string;
}

export interface PortPanelView {
  cols: number;
  sfpCols: number;
  ports: PortView[];
}

/** One colour of the legend. */
export interface LegendEntry {
  speed: PortSpeed;
  color: string;
  label: string;
}

/** The sheet of a gateway or a switch: its ports as on the front of the device, the legend and, for an admin, what to turn on when it has none. */
export interface SwitchSheetView {
  id: string;
  name: string;
  icon: IconName;
  /** "Online · 10 ports". */
  sub: string;
  /** The ports; null for a device whose sensors for them Home Assistant does not list. */
  panel: PortPanelView | null;
  legend: LegendEntry[];
  /** "Turn on the port sensors in Home Assistant to see the ports": for an admin, on a device with no ports; null otherwise. */
  hint: string | null;
}

const SPEED_LEGEND: Record<PortSpeed, MessageKey> = {
  down: 'network.port.down',
  slow: 'network.legend.slow',
  full: 'network.legend.full',
  fast: 'network.legend.fast',
};

/** The sheet of the gateway or the switch the device registry id names; null for an access point, a device the house does not have and a house with no UniFi. */
export function switchSheetModel(inputs: NetworkInputs, id: string, deps: NetworkModelDeps): SwitchSheetView | null {
  const {t, fmt} = deps;
  const {unifi} = inputs;
  const device = unifi?.devices.find(candidate => candidate.id === id);
  if (!unifi || !device || device.kind === 'ap') return null;
  // below a gigabit whole megabits, from there gigabits with at most one decimal: 100 Mb/s, 1 Gb/s, 2.5 Gb/s
  const speedWord = (mbps: number | null): string => {
    if (mbps === null) return t('network.port.unknown');
    if (mbps <= 0) return t('network.port.down');
    return mbps < 1000
      ? t('network.speed.mbps', {n: fmt.integer(mbps)})
      : t('network.speed.gbps', {n: fmt.number(mbps / 1000, 1)});
  };
  const view = (cell: PortCell): PortView => {
    const label = cell.name ?? t(cell.sfp ? 'network.sfp' : 'network.port', {n: cell.number ?? 0});
    const speed = speedWord(cell.mbps);
    return {
      key: cell.key,
      row: cell.row,
      col: cell.col,
      sfp: cell.sfp,
      color: cell.color,
      down: cell.down,
      text: cell.number === null ? '' : String(cell.number),
      label,
      speed,
      aria: t('network.port.aria', {label, speed}),
    };
  };
  const geometry = portLayout(device);
  const hint = adminHints(unifi, {isAdmin: deps.isAdmin}).some(
    entry => entry.hint === 'ports' && entry.device === device.id,
  );
  const state = t(STATE_WORDS[device.state]);
  return {
    id: device.id,
    name: device.name,
    icon: device.kind === 'gateway' ? 'router' : 'switch',
    sub: device.ports.length ? `${state} · ${t('network.ports.count', {n: device.ports.length})}` : state,
    panel: device.ports.length
      ? {cols: geometry.cols, sfpCols: geometry.sfpCols, ports: geometry.ports.map(view)}
      : null,
    legend: (Object.keys(SPEED_LEGEND) as PortSpeed[]).map(speed => ({
      speed,
      color: PORT_COLORS[speed],
      label: t(SPEED_LEGEND[speed]),
    })),
    hint: hint ? t('network.hint.ports') : null,
  };
}
