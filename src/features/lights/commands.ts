// The Lights commands as data: every intent of a tile or a room's sheet is a pure function returning the service calls to run, in order.
// Pattern: Command (Gamma et al.), the data half (ADR 0023): the kit's `CommandRunner.runAll` is the invoker. The rules are the legacy `lightCmd`
// and `linkTo`, one function per intent, whose copies go with the sheet (#262). The legacy commands hold no value while Home Assistant answers,
// so these carry no `holds` either: a tap still waits for the reply, and the timing stays the legacy panel's.
// Must not: send a call, read the clock, `hass` or the DOM (a tile carries its state and mode), write the system data (the pane's controller does),
// and Back on never sends a brightness, a colour, a transition, a `switch` or an `adaptive_lighting` call (ADR 0072).
import type {Command} from '../../core/commands.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Hs} from './colour.ts';
import type {LightTile} from './inputs.ts';
import type {KelvinLimits} from './state.ts';

/** What a command reads of a tile: its lights, its switch, its mode and its state. */
export type CommandTile = Pick<LightTile, 'key' | 'ids' | 'al' | 'mode' | 'state' | 'link'>;

/** Whether the house can take a room off Auto by `adaptive_lighting.set_manual_control` (`hasManualControlService`). */
export interface LightServices {
  manualControl: boolean;
}

const call = (domain: string, service: string, data: Record<string, unknown>): Command => ({domain, service, data});
/** The toast said after the last call of a list. */
const saying = (commands: Command[], key: MessageKey): Command[] =>
  commands.length ? [...commands.slice(0, -1), {...commands[commands.length - 1], done: {key}}] : commands;

/** A tile and its partner, which act as one room: the tile alone when it is not linked. */
export function pairOf<T extends CommandTile>(tile: T, tiles: readonly T[]): T[] {
  const partner = tile.link ? tiles.find(o => o.key === tile.link!.other) : undefined;
  return partner ? [tile, partner] : [tile];
}

const idsOf = (pair: CommandTile[]) => pair.flatMap(x => x.ids);
const litOf = (pair: readonly CommandTile[]) => pair.flatMap(x => x.state.on);

/** All off: one `light.turn_off` with every lit light of the house; nothing when none is lit. */
export function allOff(tiles: readonly CommandTile[]): Command[] {
  const lit = litOf(tiles);
  return lit.length ? [call('light', 'turn_off', {entity_id: lit})] : [];
}

/** What Back on is given (`BringBack` in `bring-back.ts`): the lights to turn on, and the time-of-day scene in force. */
export interface BackOn {
  lights: readonly string[];
  scene: {id: string; lights: readonly string[]} | null;
}

/**
 * Back on (spec 51, ADR 0072): the time-of-day scene where it may run, then one bare `light.turn_on` per Adaptive Lighting switch and one for the lights
 * with none; nothing else. A scene runs only when every light it names is in a tile with no switch and one of them is to come back; its lights then leave the rest.
 */
export function lightsOn(tiles: readonly CommandTile[], back: BackOn): Command[] {
  const switchOf = new Map(tiles.flatMap(t => t.ids.map(id => [id, t.al] as const)));
  const {scene} = back;
  const runs =
    !!scene?.lights.length &&
    scene.lights.every(id => switchOf.has(id) && switchOf.get(id) === null) &&
    scene.lights.some(id => back.lights.includes(id));
  const rest = back.lights.filter(id => switchOf.has(id) && !(runs && scene.lights.includes(id)));
  const groups = new Map<string | null, string[]>();
  for (const id of rest) groups.set(switchOf.get(id)!, [...(groups.get(switchOf.get(id)!) ?? []), id]);
  const switches = [...groups.keys()].filter((k): k is string => k !== null).sort();
  const lights = [...switches, ...(groups.has(null) ? [null] : [])].map(k =>
    call('light', 'turn_on', {entity_id: groups.get(k)!}),
  );
  const commands = [...(runs ? [call('scene', 'turn_on', {entity_id: scene.id})] : []), ...lights];
  const n = back.lights.filter(id => switchOf.has(id)).length;
  return commands.length
    ? [...commands.slice(0, -1), {...commands[commands.length - 1], done: {key: 'lights.key.backOn.done', values: {n}}}]
    : [];
}

/** A bulb's chip: `light.toggle`. */
export const toggleOne = (id: string): Command[] => [call('light', 'toggle', {entity_id: id})];

/** A tile's bulb or the sheet's power button: the pair off when the tile's own lights are on, else on. */
export function toggleArea(pair: CommandTile[]): Command[] {
  return [call('light', pair[0].state.any ? 'turn_off' : 'turn_on', {entity_id: idsOf(pair)})];
}

/** Back to the schedule: the switch on (when it is off) and, when the service exists, none of the room's lights held by hand. */
function resume(x: CommandTile, services: LightServices): Command[] {
  return [
    ...(x.mode.alOn ? [] : [call('switch', 'turn_on', {entity_id: x.al})]),
    ...(services.manualControl
      ? [call('adaptive_lighting', 'set_manual_control', {entity_id: x.al, lights: x.ids, manual_control: false})]
      : []),
  ];
}

/** The part of the light Adaptive Lighting changes, each with its own switch: brightness (`_adapt_brightness`) or colour (`_adapt_color`). */
export type AdaptPart = 'brightness' | 'colour';

const twinOf = (x: CommandTile, part: AdaptPart): string | null =>
  part === 'brightness' ? x.mode.brightnessSwitch : x.mode.colourSwitch;
const partOn = (x: CommandTile, part: AdaptPart): boolean =>
  part === 'brightness' ? x.mode.brightnessOn : x.mode.colourOn;

/**
 * Whether the pair's `part` follows the time of day: every tile with a switch has its switch on, none of its lights held by hand, and the
 * part's own switch on. The part's switch in the sheet shows it, and a tap turns it the other way.
 */
export const isAdapting = (pair: CommandTile[], part: AdaptPart): boolean =>
  pair.every(x => !x.al || (x.mode.auto && partOn(x, part)));

/**
 * Auto brightness or Auto colour on: everything that keeps the part from following the day is undone, so one tap always makes it work: the
 * switch on and the room's lights no longer held by hand (`resume`), then the part's own switch on. Off: only the part's own switch off (the
 * other part and Night stay as they are); a house without the twin turns the whole switch off, as the single Auto did.
 */
export function setAdapt(pair: CommandTile[], part: AdaptPart, on: boolean, services: LightServices): Command[] {
  const commands = pair
    .filter(x => x.al)
    .flatMap(x => {
      const twin = twinOf(x, part);
      if (on)
        return [
          ...resume(x, services),
          ...(twin && !partOn(x, part) ? [call('switch', 'turn_on', {entity_id: twin})] : []),
        ];
      if (twin) return partOn(x, part) ? [call('switch', 'turn_off', {entity_id: twin})] : [];
      return [
        call('switch', 'turn_off', {entity_id: x.al}),
        ...(x.mode.nightOn ? [call('switch', 'turn_off', {entity_id: x.mode.nightSwitch})] : []),
      ];
    });
  const key =
    part === 'brightness'
      ? on
        ? 'lights.autoBrightnessOn'
        : 'lights.autoBrightnessOff'
      : on
        ? 'lights.autoColourOn'
        : 'lights.autoColourOff';
  return saying(commands, key);
}

/** Whether the tile is in Night: its sleep mode and its switch on. */
export const isNight = (tile: CommandTile): boolean => tile.mode.nightOn && tile.mode.alOn;

/** Night on or off for each tile with a sleep mode; Night needs Adaptive Lighting, so turning it on also hands the room back to the schedule. */
export function setNight(pair: CommandTile[], on: boolean, services: LightServices): Command[] {
  const commands = pair
    .filter(x => x.mode.nightSwitch)
    .flatMap(x => [
      call('switch', on ? 'turn_on' : 'turn_off', {entity_id: x.mode.nightSwitch}),
      ...(on ? resume(x, services) : []),
    ]);
  return saying(commands, on ? 'lights.nightOn' : 'lights.nightOff');
}

/** By hand, a room leaves Auto and Night until Auto is turned on again: Night off, then its lights held by hand, or the switch off without the service. */
function leaveAuto(pair: CommandTile[], services: LightServices): Command[] {
  return pair
    .filter(x => x.al && (x.mode.auto || x.mode.nightOn))
    .flatMap(x => [
      ...(x.mode.nightOn ? [call('switch', 'turn_off', {entity_id: x.mode.nightSwitch})] : []),
      services.manualControl
        ? call('adaptive_lighting', 'set_manual_control', {entity_id: x.al, lights: x.ids, manual_control: true})
        : call('switch', 'turn_off', {entity_id: x.al}),
    ]);
}

/** The lights a level is sent to: the lit ones, else all of them. */
function targets(pair: CommandTile[]): string[] {
  const lit = litOf(pair);
  return lit.length ? lit : idsOf(pair);
}

/** A level set by hand: the leave-Auto calls, then the light's, with the toast when the room left Auto. */
const byHand = (leave: Command[], light: Command): Command[] =>
  leave.length ? saying([...leave, light], 'lights.setByHand') : [light];

/** The brightness slider's release: leave Auto, then off under one percent, else on at `pct` (the lit lights, else all). */
export function setBrightness(pair: CommandTile[], pct: number, services: LightServices): Command[] {
  const leave = leaveAuto(pair, services);
  const light =
    pct < 1
      ? call('light', 'turn_off', {entity_id: idsOf(pair)})
      : call('light', 'turn_on', {entity_id: targets(pair), brightness_pct: pct});
  return byHand(leave, light);
}

/** The colour slider's release: leave Auto, then the colour temperature to the lit (else all) lights that take one; no light call when none does. */
export function setColorTemp(pair: CommandTile[], kelvin: number, services: LightServices): Command[] {
  const leave = leaveAuto(pair, services);
  const tunable = new Set(pair.flatMap(x => x.state.tunable));
  const ids = targets(pair).filter(id => tunable.has(id));
  if (!ids.length) return leave;
  return byHand(leave, call('light', 'turn_on', {entity_id: ids, color_temp_kelvin: kelvin}));
}

/**
 * A colour picked on the colour row (a swatch, the wheel or its sliders): leave Auto, then the colour to the lit lights that show any colour or take
 * a colour temperature, else to all of them (so with only non-colour lights lit, such as a lamp that takes brightness alone, the unlit colour lights
 * are turned on); no light call when the room has none. The hue and saturation are whole numbers: a swatch's, or what the wheel's dot or a slider
 * rounds to. With a `kelvin` (the warm white) the lights that take a colour temperature get `color_temp_kelvin`, clamped to each light's own
 * range, so a white lamp and a colour lamp show the same white; only the colour lights without one get `hs_color`.
 */
export function setColour(
  pair: CommandTile[],
  [hue, saturation]: Hs,
  services: LightServices,
  kelvin?: number,
): Command[] {
  const leave = leaveAuto(pair, services);
  const tunable = new Set(pair.flatMap(x => x.state.tunable));
  const limits = Object.assign({}, ...pair.map(x => x.state.limits)) as Record<string, KelvinLimits>;
  const colourable = new Set(pair.flatMap(x => x.state.colourable));
  const takes = (id: string) => colourable.has(id) || (kelvin !== undefined && tunable.has(id));
  const lit = litOf(pair).filter(takes);
  const ids = lit.length ? lit : pair.flatMap(x => x.ids).filter(takes);
  const white = kelvin === undefined ? [] : ids.filter(id => tunable.has(id));
  const lights: Command[] = [];
  // one call per clamped value: lights of one range share a call
  const byValue = new Map<number, string[]>();
  for (const id of white) {
    const {min, max} = limits[id];
    const value = Math.max(min, Math.min(max, kelvin!));
    byValue.set(value, [...(byValue.get(value) ?? []), id]);
  }
  for (const [value, entity_id] of byValue)
    lights.push(call('light', 'turn_on', {entity_id, color_temp_kelvin: value}));
  const colours = ids.filter(id => !white.includes(id));
  if (colours.length) lights.push(call('light', 'turn_on', {entity_id: colours, hs_color: [hue, saturation]}));
  if (!lights.length) return leave;
  return leave.length ? saying([...leave, ...lights], 'lights.setByHand') : lights;
}

/** What picking a partner does: the pairs to save for every screen, the toast once they are saved, and the calls that copy the light. */
export interface LinkChange {
  pairs: string[][];
  toast: MessageKey;
  commands: Command[];
}

/**
 * Picks `partnerKey` as the tile's partner, or none with `''`: the two rooms' old pairs go, the new pair joins, and a new partner starts out
 * matching: dark when this room is, else at this room's brightness, with its colour temperature too when it was set by hand (under Auto the
 * colour follows on its own). Null when nothing changes: the partner is the current one, or no tile has its key.
 */
export function link(tile: CommandTile, partnerKey: string, tiles: CommandTile[]): LinkChange | null {
  const partner = partnerKey ? tiles.find(x => x.key === partnerKey) : undefined;
  if ((partnerKey && !partner) || (tile.link?.other ?? '') === partnerKey) return null;
  const current = tiles.filter(x => x.link?.first).map(x => [x.key, x.link!.other]);
  const pairs = current.filter(p => !p.includes(tile.key) && !(partnerKey && p.includes(partnerKey)));
  if (!partner) return {pairs, toast: 'lights.roomUnlinked', commands: []};
  pairs.push([tile.key, partner.key]);
  return {pairs, toast: 'lights.roomsLinked', commands: copyOnto(tile, partner)};
}

/** The partner takes this room's light. */
function copyOnto(tile: CommandTile, partner: CommandTile): Command[] {
  const {state, mode} = tile;
  if (!state.on.length) return partner.state.any ? [call('light', 'turn_off', {entity_id: partner.ids})] : [];
  const tunable = partner.ids.filter(id => partner.state.tunable.includes(id));
  if (!state.k || mode.auto || !tunable.length)
    return [call('light', 'turn_on', {entity_id: partner.ids, brightness_pct: state.br})];
  const rest = partner.ids.filter(id => !tunable.includes(id));
  return [
    call('light', 'turn_on', {entity_id: tunable, brightness_pct: state.br, color_temp_kelvin: state.k}),
    ...(rest.length ? [call('light', 'turn_on', {entity_id: rest, brightness_pct: state.br})] : []),
  ];
}
