// The house's covers (spec 31, ticket B5): garage doors, gates, blinds, shades, curtains, shutters and awnings, read from the entity-kinds provider,
// and what each tile, question and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The device class picks the
// object, the words (French agrees with the noun: une porte, un store) and the behaviour: a garage door or a gate asks before it opens and never
// slides; a blind, a shade, a curtain, a shutter or an awning slides to a position. A held command (ADR 0023) shows as Opening or Closing.
// Must not: send a command, read the clock or the DOM, or offer a control the cover's `supported_features` does not name.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable, numberAttributeOf, textAttributeOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {ObjectKey} from '../ui/object-keys.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** What the device class makes of a cover. */
export type CoverFamily = 'gated' | 'sliding' | 'plain';

/** One cover as the tiles and the sheet read it. */
export interface CoverInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** Home Assistant's `device_class`, or null. */
  deviceClass: string | null;
  /** `open`, `closed`, `opening`, `closing`, or another. */
  state: string;
  available: boolean;
  /** `current_position`, 0 (closed) to 100 (open), or null. */
  position: number | null;
  /** `current_tilt_position`, 0 to 100, or null. */
  tilt: number | null;
  /** The services it has, from `supported_features`. */
  can: {open: boolean; close: boolean; stop: boolean; position: boolean; tilt: boolean};
}

const GATED = new Set(['garage', 'gate']);
const SLIDING = new Set(['blind', 'shade', 'curtain', 'shutter', 'awning']);
/** The nouns French makes feminine: une porte (de garage), une barrière, une fenêtre. */
const FEMININE = new Set(['garage', 'gate', 'door', 'window']);

/** A garage door or a gate asks before it opens and never slides; a blind and its kin slide; the rest (a door, a window, no class) show state. */
export const familyOf = (deviceClass: string | null): CoverFamily =>
  deviceClass && GATED.has(deviceClass) ? 'gated' : deviceClass && SLIDING.has(deviceClass) ? 'sliding' : 'plain';

/** The covers that count (entity-kinds), with their names, their class and what they can do. */
export function readCovers(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): CoverInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).cover.map(({id, areaId, nameOwner}) => {
    const entity = states[id];
    return {
      id,
      name: names.name(nameOwner),
      areaId,
      deviceClass: textAttributeOf(states, id, 'device_class'),
      state: entity.state,
      available: isAvailable(entity),
      position: numberAttributeOf(states, id, 'current_position'),
      tilt: numberAttributeOf(states, id, 'current_tilt_position'),
      can: {
        open: supports.cover(entity, 'open'),
        close: supports.cover(entity, 'close'),
        stop: supports.cover(entity, 'stop'),
        position: supports.cover(entity, 'setPosition'),
        tilt: supports.cover(entity, 'setTiltPosition'),
      },
    };
  });
}

/** The covers of one area. */
export const coversInArea = (covers: readonly CoverInputs[], areaId: string): CoverInputs[] =>
  covers.filter(cover => cover.areaId === areaId);

/** The garage doors and gates: Security shows them too (spec 31, "Where a tile shows"). */
export const gatedCovers = (covers: readonly CoverInputs[]): CoverInputs[] =>
  covers.filter(cover => familyOf(cover.deviceClass) === 'gated');

/** The ids the covers read: each cover. */
export const coverIds = (covers: readonly CoverInputs[]): string[] => covers.map(cover => cover.id);

const ON_THE_WAY: Readonly<Record<string, string>> = {open: 'opening', closed: 'closing'};

/** The state to show: Home Assistant's, or Opening or Closing while a command it has not confirmed is held. */
export function shownState(cover: CoverInputs, overlay: Overlay): string {
  const held = overlay(deviceKeys.state(cover.id), cover.state);
  return held === cover.state ? cover.state : (ON_THE_WAY[held] ?? cover.state);
}

/** The position to show: the one a slide or the sheet asked for while it is held, else Home Assistant's. */
export const shownPosition = (cover: CoverInputs, overlay: Overlay): number | null =>
  cover.position === null ? null : overlay(deviceKeys.position(cover.id), cover.position);

/** The tilt to show, held as the position is. */
export const shownTilt = (cover: CoverInputs, overlay: Overlay): number | null =>
  cover.tilt === null ? null : overlay(deviceKeys.tilt(cover.id), cover.tilt);

const WORDS = ['open', 'closed', 'opening', 'closing'] as const;

/** A state in words, agreeing with the cover's noun in French; "40% open" for an open cover part way; another state sentence-cased. */
export function stateWord(cover: CoverInputs, state: string, position: number | null, t: Translate): string {
  const group = cover.deviceClass && FEMININE.has(cover.deviceClass) ? 'stateF' : 'state';
  if (state === 'open' && position !== null && position > 0 && position < 100)
    return t(`devices.cover.${group}.position`, {n: Math.round(position)});
  if ((WORDS as readonly string[]).includes(state)) return t(`devices.cover.${group}.${state}` as MessageKey);
  const words = state.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The drawn object: a garage door for a garage or a gate, a door for a door, a blind for the rest. */
const objectOf = (cover: CoverInputs): ObjectKey =>
  familyOf(cover.deviceClass) === 'gated' ? 'garage' : cover.deviceClass === 'door' ? 'door' : 'blind';

/** The kind line: the object's own word, or the class's when the object would say something else (a gate, a door, a window). */
function kindOf(cover: CoverInputs, t: Translate): string | undefined {
  if (cover.deviceClass === 'gate' || cover.deviceClass === 'door' || cover.deviceClass === 'window')
    return t(`devices.cover.kind.${cover.deviceClass}`);
  return undefined;
}

/** What acts on a cover. */
export type CoverAction = 'open' | 'close' | 'stop';

export interface CoverTile {
  id: string;
  model: TileModel;
  /** What a tap does, or null when it does nothing. */
  tap: CoverAction | null;
}

/** What a tap does: stop a moving cover, else open a closed one and close an open one, each only when the cover has the service. */
function tapOf(cover: CoverInputs, state: string): CoverAction | null {
  if (!cover.available) return null;
  if (state === 'opening' || state === 'closing') return cover.can.stop ? 'stop' : null;
  if (state === 'closed') return cover.can.open ? 'open' : null;
  if (state === 'open') return cover.can.close ? 'close' : null;
  return null;
}

/** A cover's tile: the state in words, the level its position gives, a slide for a blind and its kin, never for a garage door. */
export function coverTile(cover: CoverInputs, overlay: Overlay, t: Translate): CoverTile {
  const state = shownState(cover, overlay);
  const position = shownPosition(cover, overlay);
  const tap = tapOf(cover, state);
  const family = familyOf(cover.deviceClass);
  const slide = family === 'sliding' && cover.can.position && cover.available;
  return {
    id: cover.id,
    tap,
    model: {
      kind: kindOf(cover, t),
      name: cover.name,
      state: stateWord(cover, state, position, t),
      tone: family === 'gated' ? 'security' : 'neutral',
      active: state === 'open' || state === 'opening',
      level: position === null ? undefined : position / 100,
      object: objectOf(cover),
      unavailable: !cover.available,
      acts: tap !== null,
      slide,
    },
  };
}

/** Whether an action asks first: opening a garage door or a gate (spec 31, "A sensitive action asks"); closing and stopping never do. */
export const asks = (cover: CoverInputs, action: CoverAction): boolean =>
  action === 'open' && familyOf(cover.deviceClass) === 'gated';

/** Whether a slide to `position` asks first: it opens a garage door or a gate that shows closed (or at 0); a blind's slide never does. */
export const asksPosition = (cover: CoverInputs, overlay: Overlay, position: number): boolean =>
  familyOf(cover.deviceClass) === 'gated' &&
  position > 0 &&
  (shownState(cover, overlay) === 'closed' || shownPosition(cover, overlay) === 0);

export interface CoverQuestion {
  heading: string;
  line: string;
  confirm: string;
  cancel: string;
}

/** The question before opening, with the device's name and the action as the button. */
export const coverQuestion = (cover: CoverInputs, t: Translate): CoverQuestion => ({
  heading: t('devices.cover.ask.open', {name: cover.name}),
  line: t('devices.cover.ask.openLine'),
  confirm: t('devices.cover.action.open'),
  cancel: t('devices.cancel'),
});

export interface CoverSlider {
  label: string;
  /** 0 to 100. */
  value: number;
  enabled: boolean;
}

export interface CoverSheet {
  heading: string;
  state: string;
  /** Open, Stop and Close, each only when the cover has it, in that order; each disabled while it would do nothing. */
  actions: {action: CoverAction; label: string; enabled: boolean}[];
  /** The position slider, when the cover sets a position. */
  position: CoverSlider | null;
  /** The tilt slider, when the cover sets a tilt. */
  tilt: CoverSlider | null;
}

/** The sheet of a cover: its state, its buttons and its sliders. */
export function coverSheet(cover: CoverInputs, overlay: Overlay, t: Translate): CoverSheet {
  const state = shownState(cover, overlay);
  const position = shownPosition(cover, overlay);
  const tilt = shownTilt(cover, overlay);
  const ok = cover.available;
  const moving = state === 'opening' || state === 'closing';
  const actions: CoverSheet['actions'] = [];
  if (cover.can.open)
    actions.push({action: 'open', label: t('devices.cover.action.open'), enabled: ok && state !== 'open' && !moving});
  if (cover.can.stop) actions.push({action: 'stop', label: t('devices.cover.action.stop'), enabled: ok && moving});
  if (cover.can.close)
    actions.push({
      action: 'close',
      label: t('devices.cover.action.close'),
      enabled: ok && state !== 'closed' && !moving,
    });
  return {
    heading: cover.name,
    state: ok ? stateWord(cover, state, position, t) : t('ui.tile.unavailable'),
    actions,
    position: cover.can.position
      ? {label: t('devices.cover.position'), value: Math.round(position ?? (state === 'open' ? 100 : 0)), enabled: ok}
      : null,
    tilt: cover.can.tilt ? {label: t('devices.cover.tilt'), value: Math.round(tilt ?? 0), enabled: ok} : null,
  };
}
