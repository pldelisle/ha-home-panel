// apSheetModel: the inputs of the house in, the words and figures an access point's sheet places out: its state with its devices, the rings (airtime, CPU, memory), and the lines (devices, retries, uptime, firmware, model).
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler), after `switchSheetModel` in model.ts: it reads no clock (`deps.now` is the instant), no `hass` and no store, words every message through `deps.t` and every number through `deps.fmt`.
// The airtime and the retries are the bridge's, joined to the access point by `apLoad` (by MAC, else by the controller's name) exactly as its tile joins them; an access point that is not online has no reading to speak of (the tile leaves its airtime out
// for the same reason), so its rings, devices, retries and uptime are left out and a note says so, and its firmware and model stay. No ring and no figure is rated: the retries are a clue and the health rules own what is too busy.
// Must not: import the DOM, Lit or the shell, read the clock, rate a reading by a threshold of its own, or hold text the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {percent, whole} from '../../core/i18n/format.ts';
import {apLoad} from '../../providers/home-health.ts';
import type {UnifiInputs} from '../../providers/unifi-network.ts';
import type {NetworkInputs} from './inputs.ts';
import {STATE_WORDS, type NetworkModelDeps} from './model.ts';
import {uptimeSpan} from './rules.ts';

/** One ring of the sheet: how far along (0 to 1, whatever the value), its figure ("22%") and the word under it. */
export interface ApRing {
  id: 'airtime' | 'cpu' | 'memory';
  value: number;
  text: string;
  label: string;
}

/** One line of the sheet: a label and what it says. */
export interface ApFact {
  id: 'devices' | 'retries' | 'uptime' | 'firmware' | 'model';
  label: string;
  value: string;
}

/** The sheet of an access point. */
export interface ApSheetView {
  /** The device registry id. */
  id: string;
  name: string;
  /** "Online · 4 devices", or the state alone. */
  sub: string;
  /** `bad` for an access point that is not online, which the sheet draws in the warning colour. */
  tone: 'ok' | 'bad';
  rings: ApRing[];
  facts: ApFact[];
  /** "This access point is not online, so its readings are left out."; null while it is online. */
  note: string | null;
}

/** What an access point's firmware entities say: an update installing, one waiting, none waiting, or no entity at all. */
function firmwareWord(updates: UnifiInputs['updates'], device: string): MessageKey | null {
  const own = updates.filter(update => update.device === device);
  if (!own.length) return null;
  if (own.some(update => update.available && update.installing)) return 'network.ap.firmware.installing';
  return own.some(update => update.available) ? 'network.ap.firmware.waiting' : 'network.ap.firmware.current';
}

/** The sheet of the access point the device registry id names; null for a gateway, a switch, a device the house does not have and a house with no UniFi. */
export function apSheetModel(inputs: NetworkInputs, id: string, deps: NetworkModelDeps): ApSheetView | null {
  const {t, fmt, now} = deps;
  const device = inputs.unifi?.devices.find(candidate => candidate.id === id);
  if (!inputs.unifi || !device || device.kind !== 'ap') return null;
  const online = device.state === 'online';
  const load = online ? apLoad(inputs.health?.wifi ?? null, device) : null;
  const ring = (ringId: ApRing['id'], reading: number | null, label: MessageKey): ApRing[] =>
    reading === null
      ? []
      : [
          {
            id: ringId,
            value: Math.max(0, Math.min(1, reading / 100)),
            text: t('network.percent', {n: percent(fmt, reading)}),
            label: t(label),
          },
        ];
  const fact = (factId: ApFact['id'], label: MessageKey, value: string | null): ApFact[] =>
    value === null ? [] : [{id: factId, label: t(label), value}];
  const span = online ? uptimeSpan(device.upSince, now) : null;
  const firmware = firmwareWord(inputs.unifi.updates, device.id);
  const clients = online ? device.clients : null;
  const state = t(STATE_WORDS[device.state]);
  return {
    id: device.id,
    name: device.name,
    sub:
      clients === null ? state : t('network.ap.sub', {state, devices: t('network.devices', {n: Math.round(clients)})}),
    tone: online ? 'ok' : 'bad',
    rings: [
      ...ring('airtime', load?.airtimePct ?? null, 'network.ap.airtimeRing'),
      ...ring('cpu', online ? device.cpu : null, 'network.cpu'),
      ...ring('memory', online ? device.memory : null, 'network.memory'),
    ],
    facts: [
      ...fact('devices', 'network.ap.devices', clients === null ? null : whole(fmt, clients)),
      ...fact(
        'retries',
        'network.ap.retries',
        load?.retriesPer100 == null ? null : t('network.ap.retriesValue', {n: fmt.number(load.retriesPer100, 1)}),
      ),
      ...fact('uptime', 'network.ap.uptime', span && t('network.ap.upFor', {unit: span.unit, n: span.n})),
      ...fact('firmware', 'network.ap.firmware', firmware && t(firmware)),
      ...fact('model', 'network.ap.model', device.model),
    ],
    note: online ? null : t('network.ap.offline'),
  };
}
