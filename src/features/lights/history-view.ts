// historyView: what the history sheet of a lamp or of Adaptive Lighting's day says, worded, from the inputs: the lamp's name, room, state and level, or the day's card and strip.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler), after `sheetModel`: every message is `deps.t`'s, the clock, the sun and the screen are `deps`, so the pane reads none of them and the sheet is a table test.
// Must not: import the DOM, Lit or the shell, read the clock or `hass`, hold text the household reads (a catalog key says it), or send a command.
import type {HassEntities} from '../../core/hass.ts';
import type {LightsInputs} from './inputs.ts';
import type {HistorySubject} from './sheets.ts';
import {lampOf, lampTile} from './lamp.ts';
import {alCardView, stripView, type AlCardView, type LightsDeps, type StripView} from './model.ts';
import {areaState} from './state.ts';
import type {CommandTile} from './commands.ts';

/** A lamp's sheet: its name over its room, the lights whose on-time the chart draws, and its two controls, the power and the level. */
export interface LampSheetView {
  kind: 'lamp';
  title: string;
  sub: string;
  /** The lights the chart is of. */
  ids: string[];
  power: {on: boolean; available: boolean; label: string; line: string; id: string};
  brightness: {value: number; label: string; text: string; disabled: boolean};
  /** What a command acts on: the room's switch and mode with the lamp's lights. */
  tile: CommandTile;
}

/** Adaptive Lighting's sheet: the day's curve first, then the strip with the sun's marks and the hours. */
export interface AlSheetView {
  kind: 'al';
  title: string;
  sub: string;
  card: AlCardView;
  strip: StripView | null;
}

export type HistorySheetView = LampSheetView | AlSheetView;

/** The sheet for what the history sheet was asked to show, or null when the house no longer has it (a lamp gone, no switch left): the pane then closes it. */
export function historyView(
  subject: HistorySubject,
  inputs: LightsInputs,
  states: HassEntities,
  deps: LightsDeps,
): HistorySheetView | null {
  const {t} = deps;
  if (subject.kind === 'al') {
    const card = alCardView(inputs, deps);
    return card ? {kind: 'al', title: card.name, sub: card.sub, card, strip: stripView(inputs, deps)} : null;
  }
  const found = lampOf(inputs.tiles, subject.unit, states);
  if (!found) return null;
  const {tile, lamp} = found;
  const state = areaState(lamp, states);
  const room = tile.name || t('lights.otherLights');
  const text = !state.avail
    ? t('lights.unavailable')
    : state.any
      ? t('lights.percent', {n: String(state.br)})
      : t('lights.off');
  return {
    kind: 'lamp',
    title: lamp.name,
    sub: room,
    ids: lamp.ids,
    power: {
      on: state.any,
      available: state.avail,
      label: t('lights.areaLights', {name: lamp.name}),
      line: text,
      id: lamp.id,
    },
    brightness: {value: state.any ? state.br : 0, label: t('lights.brightness'), text, disabled: !state.avail},
    tile: lampTile(tile, lamp, states),
  };
}
