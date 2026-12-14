// networkModel: the network in (the UniFi integration's and the health bridge's), the strings, figures and tones the Network bar, its health tiles, its Wi-Fi tiles, its access point tiles, its equipment cards, its map, its Internet card, its DNS card and its Devices card place out; switchSheetModel: the same for one switch's or gateway's sheet of ports.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler): it reads no clock (`deps.now` is the instant), no `hass` and no store, words every message through `deps.t` and every number through `deps.fmt`.
// The Internet card's block is null for a house with no sign of the internet (no bridge sensor and no line latency), and each line of it is absent when its input is, so the element never meets a block the model does not word.
// An access point's tile carries an airtime ring when the bridge has a row for the access point (joined by MAC, else by the controller's name: `apLoad`) and the access point is online; the Devices card says how many devices have a weak signal and how many people are on the VPN, and, for a DHCP pool at 80 percent or more, which network is running out of addresses.
// The DNS card's block is null for a house with neither of the bridge's DNS sensors; with one, the other's line is absent, and with both unreadable the card says it can't check.
// Must not: import the DOM, Lit or the shell, read the clock, or hold text the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {percent, temperature, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {apLoad, internetState, type InternetStatus} from '../../providers/home-health.ts';
import type {UnifiInputs, UnifiState} from '../../providers/unifi-network.ts';
import type {IconName} from '../../ui/icons.ts';
import type {NetworkInputs} from './inputs.ts';
import {mapLayout, type MapGeometry} from './map.ts';
import {PORT_COLORS, portLayout, type PortCell, type PortSpeed} from './ports.ts';
import {
  adminHints,
  cannotCheck,
  dhcpPressure,
  downFor,
  firmwareCount,
  healthTiles,
  lineInUse,
  responseTime,
  uptimeSpan,
  weakSignal,
  type HealthTileView,
  type WatchState,
} from './rules.ts';

/** What the model's words are made with, and the instant the uptimes are counted to (the model reads no clock). */
export interface NetworkModelDeps {
  t: Translate;
  fmt: Formatters;
  /** The clock the page reads, in milliseconds: how long an issue has stood and how long a device has been up are told against it. */
  now: number;
  /** The person is an admin: a card opens its sheet for the hint on a device with no port sensors, and the sheet says it. */
  isAdmin: boolean;
}

/** The words of an access point's four states. */
export const STATE_WORDS: Record<UnifiState, MessageKey> = {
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
  /** An online access point's airtime as the ring draws it, 0 to 1, whatever the value (no threshold colours it); null for a Wi-Fi network, an access point that is not online and one the bridge has no airtime for. The sub-line says the figure. */
  airtime: number | null;
}

/** One watched device of the Devices card: its name, whether it is online in words, the tone of the dot and its wired link speed in words when known. */
export interface DeviceRow {
  /** The entity id the config names. */
  id: string;
  name: string;
  state: WatchState;
  /** "Online", "Offline" or "Unknown". */
  word: string;
  /** `ok` for a device that is online, `bad` for one that is not, `neutral` for one the house cannot say. */
  tone: 'ok' | 'bad' | 'neutral';
  /** "1 Gb/s", "100 Mb/s"; undefined when the device is not online, is not wired or has no reading. */
  speed: string | undefined;
}

/** One of the Devices card's counts of the bridge: "4 with a weak signal", "1 on the VPN". */
export interface DeviceCount {
  id: 'weak' | 'vpn';
  text: string;
}

/** A DHCP pool at 80 percent or more, worded: "Guests is running out of addresses (85% used)". */
export interface DhcpLine {
  network: string;
  text: string;
}

/** The Devices card: its title, how many devices are connected (undefined when the house tracks none), the bridge's counts, the pools running out of addresses and the watched devices. */
export interface DevicesView {
  title: string;
  /** The count, "38". */
  figure: string | undefined;
  /** What follows it, "connected". */
  unit: string | undefined;
  /** The devices with a weak signal, then the people on the VPN: each absent when the bridge has no reading for it. */
  counts: DeviceCount[];
  /** The DHCP pools at 80 percent or more, the fullest first; empty while every pool has room. */
  dhcp: DhcpLine[];
  rows: DeviceRow[];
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

/** One line of the Internet card: its label and its value, each worded. */
export interface InternetRow {
  id: 'line' | 'download' | 'upload' | 'speedTest' | 'drops';
  label: string;
  value: string;
}

/** The Internet card: the headline in its colour, the response time now, and the lines the house has a reading for. */
export interface InternetView {
  title: string;
  state: InternetStatus;
  /** "Online", "Slow", "On the backup line", "Down for 4 min" or "Can't check right now". */
  headline: string;
  /** The headline's dot, the kit's status tones: `ok`, `warn` (slow, on the backup line, can't check) or `bad` (down). */
  tone: 'ok' | 'warn' | 'bad';
  /** How fast the internet answers now, the figure and its unit ("12", "ms"); null when nothing reads a number. */
  response: {figure: string; unit: string; label: string} | null;
  /** The lines of the card with a reading, in order: the line in use, the download and the upload now, the last speed test against the plan, the drops this month. */
  rows: InternetRow[];
  /** What a screen reader says of the card's name: "Internet: Online". */
  aria: string;
}

/** One line of the DNS card: its label and its value, each worded. */
export interface DnsRow {
  id: 'blocked' | 'response';
  label: string;
  value: string;
}

/** The DNS card: the share of lookups blocked in the last 24 hours and how fast DNS answers, each absent when its sensor is or reads no number. */
export interface DnsView {
  title: string;
  /** The lines of the card with a reading, in order: the share blocked, then the response time. */
  rows: DnsRow[];
  /** "Can't check right now" when the house has a DNS sensor and none reads a number, else null. */
  note: string | null;
}

export interface NetworkViewModel {
  /** The bar's sub-line ("Online · 9 devices · 12 ms"), which says "Can't check the network right now" when every area of the bridge is unknown, and holds only what the house can say (the devices alone for a house with no sign of the internet, empty when it has none either). */
  line: string;
  /** The four health tiles (Internet, DNS, Network, Ad blocking), each for an area the house's rules have; empty for a house with no bridge. */
  health: HealthTileView[];
  /** The Wi-Fi networks and the access points; null for a house with no UniFi. */
  wifi: WifiView | null;
  /** The gateway's and the switches' cards and the firmware count; null for a house with no UniFi. */
  equipment: EquipmentView | null;
  /** The Internet card; null for a house with no sign of the internet (`hasInternet`). */
  internet: InternetView | null;
  /** The DNS card; null for a house with neither of the bridge's DNS sensors (`hasDns`). */
  dns: DnsView | null;
  /** The Devices card; null for a house with no UniFi, or with no tracker and nothing watched (`hasDevices`). */
  devices: DevicesView | null;
}

const WATCH_WORDS: Record<WatchState, MessageKey> = {
  online: 'network.state.online',
  offline: 'network.state.offline',
  unknown: 'network.state.unknown',
};
const WATCH_TONES: Record<WatchState, DeviceRow['tone']> = {online: 'ok', offline: 'bad', unknown: 'neutral'};

/** Whether the house has a Devices card: it counts trackers, or names devices to watch. A house with neither has nothing to say ("nothing known" is not "0 connected"). */
export const hasDevices = ({unifi, watch, health}: NetworkInputs): boolean =>
  (!!unifi && (unifi.clients.total > 0 || watch.length > 0)) ||
  weakSignal(health) !== null ||
  health?.vpnUsers != null ||
  dhcpPressure(health).length > 0;

/** Whether the house has a DNS card: the bridge has either of its DNS sensors, even one that reads nothing right now (the card then says it can't check). */
export const hasDns = ({health}: NetworkInputs): boolean => !!health?.dns;

/** What the line and the Internet card's words are made with: the instant too, since "down for 4 min" and "2 h ago" are told against it. */
type LineDeps = Pick<NetworkModelDeps, 't' | 'fmt' | 'now'>;

/** Whether the house has any sign of the internet: a bridge sensor of it (a web check, a speed, the Internet scope) or the integration's line latency. Without one the card is not drawn and the bar says nothing of it. */
export const hasInternet = ({unifi, health}: NetworkInputs): boolean =>
  !!health?.internet || !!health?.scopes.internet || (unifi?.latency.length ?? 0) > 0;

/** Whether the house has the Thread signal (spec 56): the Thread RSSI integration has a device's status sensor. Without it there is no Thread tile, no card and no sheet. */
export const hasThread = ({thread}: NetworkInputs): boolean => thread !== null;

/** The count of devices on the network in words, or '' when the house has no tracker to count: "nothing known" is not "0 devices". */
function lineOf(unifi: UnifiInputs | null, t: Translate): string {
  return unifi && unifi.clients.total > 0 ? t('network.devices', {n: unifi.clients.connected}) : '';
}

/** The words of the four states that are one phrase whatever the surface. */
const STATE_PHRASES: Partial<Record<InternetStatus, MessageKey>> = {
  online: 'network.internet.online',
  degraded: 'network.internet.slow',
  backup: 'network.internet.backup',
};
/** The headline's tone, `ok` for good, `bad` for down and `warn` for what needs a look: slow, on the backup line and what cannot be checked. */
const INTERNET_TONES: Record<InternetStatus, InternetView['tone']> = {
  online: 'ok',
  degraded: 'warn',
  backup: 'warn',
  down: 'bad',
  unknown: 'warn',
};

/** The internet's state, how long it has been down, and its response time now: what the card, the bar and the More word all say, read once. */
function internetFacts({unifi, health}: NetworkInputs, now: number) {
  const latency = unifi?.latency ?? [];
  const state = internetState(health, latency, now);
  const inUse = lineInUse(health?.internet?.lines ?? []);
  return {state, down: downFor(state, now), inUse, ms: responseTime(health, latency, inUse)};
}

/** A response time in words ("12 ms"), the one figure the bar and the More word add to the state. */
const milliseconds = ({t, fmt}: Pick<NetworkModelDeps, 't' | 'fmt'>, ms: number): string =>
  t('network.internet.ms', {n: fmt.integer(ms)});

/**
 * The bar's sub-line: that the house can't check when every area of the bridge is unknown, else the internet's state with the devices on the network and the response time ("Online · 9 devices · 12 ms"; the state alone when
 * the internet is down, on the backup line or can't be checked: the household reads the fault, not the figures); the devices alone for a house with no sign of the internet; '' when it can say none of it.
 * `brief` is the More word, the same without the devices ("Online · 12 ms").
 */
function lineWith(inputs: NetworkInputs, deps: LineDeps, brief: boolean): string {
  const {t, now} = deps;
  if (cannotCheck(inputs.health)) return t('network.cantCheck');
  const devices = lineOf(inputs.unifi, t);
  if (!hasInternet(inputs)) return devices;
  const {state, down, ms} = internetFacts(inputs, now);
  if (state.state === 'unknown') return t('network.internet.barUnknown');
  if (state.state === 'down')
    return down === null
      ? t('network.internet.barDown')
      : t('network.internet.barDownFor', {span: deps.fmt.durationShort(down)});
  const phrase = t(STATE_PHRASES[state.state]!);
  if (state.state === 'backup') return phrase;
  return [phrase, brief ? '' : devices, ms === null ? '' : milliseconds(deps, ms)].filter(Boolean).join(' · ');
}

/** The bar's sub-line (see `lineWith`). */
export const networkLine = (inputs: NetworkInputs, deps: LineDeps): string => lineWith(inputs, deps, false);

/** The More page's word for the subject: the bar's line without the devices, or null when the house has none. */
export const networkBrief = (inputs: NetworkInputs, deps: LineDeps): string | null =>
  lineWith(inputs, deps, true) || null;

/** A link speed in words, for a port and a watched device alike: whole megabits below a gigabit, gigabits with at most one decimal from there ("940 Mb/s", "2.5 Gb/s", "10 Gb/s"). */
const linkSpeed = (mbps: number, {t, fmt}: Pick<NetworkModelDeps, 't' | 'fmt'>): string =>
  mbps < 1000
    ? t('network.speed.mbps', {n: fmt.integer(mbps)})
    : t('network.speed.gbps', {n: fmt.number(mbps / 1000, 1)});

/** The Devices card: the number of devices connected, then the watched devices in the config's order. */
function devicesOf({unifi, watch, health}: NetworkInputs, deps: NetworkModelDeps): DevicesView {
  const {t, fmt} = deps;
  const counted = !!unifi && unifi.clients.total > 0;
  const weak = weakSignal(health);
  const vpn = health?.vpnUsers ?? null;
  return {
    title: t('network.devicesTitle'),
    figure: counted ? whole(fmt, unifi.clients.connected) : undefined,
    unit: counted ? t('network.connected', {n: Math.round(unifi.clients.connected)}) : undefined,
    counts: [
      ...(weak === null ? [] : [{id: 'weak' as const, text: t('network.devices.weak', {n: weak})}]),
      ...(vpn === null ? [] : [{id: 'vpn' as const, text: t('network.devices.vpn', {n: vpn})}]),
    ],
    dhcp: dhcpPressure(health).map(({network, pct}) => ({
      network,
      text: t('network.devices.dhcp', {network, share: t('network.percent', {n: percent(fmt, pct)})}),
    })),
    rows: watch.map(({id, name, state, mbps}) => ({
      id,
      name,
      state,
      word: t(WATCH_WORDS[state]),
      tone: WATCH_TONES[state],
      speed: mbps === null ? undefined : linkSpeed(mbps, deps),
    })),
  };
}

/** The last speed test as "612 of 1,000 Mb/s · 2 h ago": the download against the plan's (the test's alone without a plan), and when it was run. */
function speedTestOf({speedtest, plan}: NonNullable<NonNullable<NetworkInputs['health']>['internet']>, deps: LineDeps) {
  if (!speedtest) return null;
  const {t, fmt, now} = deps;
  const down = fmt.integer(speedtest.downMbps);
  const result = plan
    ? t('network.internet.testOfPlan', {down, plan: fmt.integer(plan.downMbps)})
    : t('network.internet.testAlone', {down});
  return t('network.internet.testAt', {result, when: t('network.internet.ago', {...fmt.ago(speedtest.at, now)})});
}

/** The Internet card from the inputs; null when the house has no sign of the internet. Each line is absent when its sensor is: a house without the bridge has the headline and the latency it has, and nothing else. */
function internetOf(inputs: NetworkInputs, deps: NetworkModelDeps): InternetView | null {
  if (!hasInternet(inputs)) return null;
  const {t, fmt, now} = deps;
  const {state, down, inUse, ms} = internetFacts(inputs, now);
  const block = inputs.health?.internet ?? null;
  const headline =
    state.state === 'down'
      ? down === null
        ? t('network.internet.down')
        : t('network.internet.downFor', {span: fmt.durationShort(down)})
      : t(state.state === 'unknown' ? 'network.internet.unknown' : STATE_PHRASES[state.state]!);
  const row = (id: InternetRow['id'], label: MessageKey, value: string | null): InternetRow[] =>
    value === null ? [] : [{id, label: t(label), value}];
  const rate = (bps: number | null) => (bps === null ? null : fmt.bitRate(bps));
  const area = t('network.health.internet');
  return {
    title: area,
    state: state.state,
    headline,
    tone: INTERNET_TONES[state.state],
    response:
      ms === null
        ? null
        : {figure: fmt.integer(ms), unit: t('network.internet.msUnit'), label: t('network.internet.response')},
    rows: [
      ...row(
        'line',
        'network.internet.line',
        inUse && t(inUse === 'primary' ? 'network.internet.linePrimary' : 'network.internet.lineBackup'),
      ),
      ...row('download', 'network.internet.download', rate(block?.bps.down ?? null)),
      ...row('upload', 'network.internet.upload', rate(block?.bps.up ?? null)),
      ...row('speedTest', 'network.internet.speedTest', block && speedTestOf(block, deps)),
      ...row(
        'drops',
        'network.internet.drops',
        block?.dropsMonth == null ? null : t('network.internet.dropsMonth', {n: Math.round(block.dropsMonth)}),
      ),
    ],
    aria: t('network.health.aria', {area, state: headline}),
  };
}

/** The DNS card from the inputs; null when the house has neither DNS sensor. Each line is absent when its sensor is missing or reads no number. */
function dnsOf(inputs: NetworkInputs, deps: NetworkModelDeps): DnsView | null {
  const dns = inputs.health?.dns;
  if (!dns) return null;
  const {t, fmt} = deps;
  const row = (id: DnsRow['id'], label: MessageKey, value: string | null): DnsRow[] =>
    value === null ? [] : [{id, label: t(label), value}];
  const rows = [
    ...row(
      'blocked',
      'network.dns.blocked',
      dns.blockedShare === null ? null : t('network.percent', {n: percent(fmt, dns.blockedShare)}),
    ),
    ...row('response', 'network.dns.response', dns.responseMs === null ? null : milliseconds(deps, dns.responseMs)),
  ];
  return {title: t('network.item.dns'), rows, note: rows.length ? null : t('network.dns.unknown')};
}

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
    line: networkLine(inputs, deps),
    health: healthTiles(inputs.health, now, deps),
    wifi: unifi && {
      networks: unifi.wlans.map(({id, name, clients}) => ({
        id,
        name,
        sub: t('network.wifi.sub'),
        ...count(clients),
        tone: 'ok',
        airtime: null,
      })),
      accessPoints: unifi.devices
        .filter(device => device.kind === 'ap')
        .map(({id, name, controllerName, mac, state, clients}) => {
          // the ring and its words only for an online access point the bridge has an airtime for: an access point that is down has no airtime to speak of
          const airtimePct =
            state === 'online'
              ? (apLoad(inputs.health?.wifi ?? null, {mac, controllerName})?.airtimePct ?? null)
              : null;
          return {
            id,
            name,
            sub:
              airtimePct === null
                ? t(STATE_WORDS[state])
                : t('network.ap.airtime', {
                    state: t(STATE_WORDS[state]),
                    share: t('network.percent', {n: percent(fmt, airtimePct)}),
                  }),
            // an access point that is not online has no devices on it, whatever its last count was
            ...count(state === 'online' ? clients : null),
            tone: state === 'online' ? 'ok' : 'bad',
            airtime: airtimePct === null ? null : Math.max(0, Math.min(1, airtimePct / 100)),
          };
        }),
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
    internet: internetOf(inputs, deps),
    dns: dnsOf(inputs, deps),
    devices: hasDevices(inputs) ? devicesOf(inputs, deps) : null,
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
  const {t} = deps;
  const {unifi} = inputs;
  const device = unifi?.devices.find(candidate => candidate.id === id);
  if (!unifi || !device || device.kind === 'ap') return null;
  const speedWord = (mbps: number | null): string => {
    if (mbps === null) return t('network.port.unknown');
    if (mbps <= 0) return t('network.port.down');
    return linkSpeed(mbps, deps);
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
