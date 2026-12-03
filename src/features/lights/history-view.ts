// historyView: what the history sheet of a lamp says, worded, from the inputs: the lamp's name, room, state and level.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler), after `sheetModel`: every message is `deps.t`'s, the screen is `deps`, so the pane reads none of it and the sheet is a table test.
// Must not: import the DOM, Lit or the shell, read the clock or `hass`, hold text the household reads (a catalog key says it), or send a command.
import type {HassEntities} from '../../core/hass.ts';
import type {LightsInputs} from './inputs.ts';
import type {HistorySubject} from './sheets.ts';
import {lampOf, lampTile} from './lamp.ts';
import type {LightsDeps} from './model.ts';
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

export type HistorySheetView = LampSheetView;

/** The sheet for what the history sheet was asked to show, or null when the house no longer has it (a lamp gone, no switch left): the pane then closes it. */
export function historyView(
  subject: HistorySubject,
  inputs: LightsInputs,
  states: HassEntities,
  deps: Pick<LightsDeps, 't'>,
): HistorySheetView | null {
  const {t} = deps;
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
