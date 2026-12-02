// metricTileModel, pollenTileModel and outsideCardModel: what the Air dashboard's reading tiles, pollen tiles and outside card say to the kit's `<hp-device-tile>` and `<hp-chart-card>`.
// Pattern: pure view-model functions per kind of item (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box), after `purifierTileModel`: the words are the room detail's and the outside block's own (`airModel`
// worded them), so a tile says nothing the detail does not; the tone and the wash are the tile's, never the card's.
// Must not: import Lit or the DOM, word a string `airModel` did not (the two it adds come through `t`), read state or the clock, or style a tile.
import {joined} from '../../core/figures.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {TileModel, Tone} from '../../ui/device-tile-view.ts';
import type {AirInputs} from './inputs.ts';
import type {OutsideDetail, RoomDetail, Tile} from './model.ts';

/** A tile's tone by the air's level: the air tone while it is good, then the warning's and the alarm's, so a worse reading is never quieter. */
const TONE_OF_LEVEL: readonly Tone[] = ['air', 'warn', 'bad'];

/** A figure and its unit as one line on a tile: the unit follows a space, but for the percent sign, which does not. */
const written = ({value, unit, missing}: Pick<Tile, 'value' | 'unit' | 'missing'>): string =>
  missing || unit === '' ? value : unit === '%' ? `${value}%` : `${value} ${unit}`;

/**
 * One reading of a purifier's room as a small tile: the reading's name over the figure, the room's name as the kind line, the air tone while it is good and the warning's, or the alarm's when the room is poor, lit while
 * the reading is above good. A tap opens the reading's history (the tile is a button).
 */
export function metricTileModel(tile: Tile, room: Pick<RoomDetail, 'name' | 'tone'>): TileModel {
  return {
    kind: room.name,
    name: tile.label,
    state: written(tile),
    tone: tile.high ? TONE_OF_LEVEL[room.tone === 2 ? 2 : 1] : 'air',
    active: tile.high,
    icon: tile.metric === 'humidity' ? 'hum' : 'aq',
    acts: true,
    hint: tile.opens,
  };
}

/** The tone of a pollen report: none and low are the air's, moderate the warning's, high and very high the alarm's; a report the station does not make, or one in words the panel does not know, has the air's. */
export function pollenTone(status: string | null): Tone {
  switch (status?.replace(/_/g, ' ')) {
    case 'moderate':
      return 'warn';
    case 'high':
    case 'very high':
      return 'bad';
    default:
      return 'air';
  }
}

/** One of the station's four pollen reports as a small tile: the report's name over its level, "Outside" as the kind line, lit from moderate. A tap opens the outside air's sheet, where the station's history is. */
export function pollenTileModel(
  tile: NonNullable<OutsideDetail['pollen']>[number],
  status: string | null,
  {t}: {t: Translate},
): TileModel {
  const tone = pollenTone(status);
  return {
    kind: t('air.outside'),
    name: tile.label,
    state: tile.value,
    tone,
    active: tone !== 'air',
    icon: 'wind',
    acts: true,
    hint: t('air.tile.opens'),
  };
}

/** What the outside card says to `<hp-chart-card>`: its tone, the figure and its unit, the line under the name and what a tap does, said after it. */
export interface OutsideCard {
  tone: Tone;
  name: string;
  figure: string;
  unit: string;
  sub: string;
  hint: string;
}

/**
 * The outside card: the station's US AQI as the figure (its level and the AQHI, the station's PM2.5 and its distance as the line), in the air tone while it is good and the warning's or the alarm's above; a house with the AQHI
 * and no station has the AQHI as the figure and no line. The wording is the outside block's (`airModel`'s `detail.outside`).
 */
export function outsideCardModel(
  inputs: Pick<AirInputs, 'aqhi'>,
  outside: OutsideDetail | null,
  {t}: {t: Translate},
): OutsideCard {
  const hint = t('air.tile.opens');
  if (!outside)
    return {
      tone: 'air',
      name: t('air.outside'),
      figure: inputs.aqhi === null ? t('common.noReading') : String(inputs.aqhi),
      unit: inputs.aqhi === null ? '' : t('air.axis.aqhi'),
      sub: '',
      hint,
    };
  return {
    tone: TONE_OF_LEVEL[outside.tone],
    name: outside.title,
    figure: outside.reading.value,
    unit: outside.reading.missing ? '' : outside.reading.label,
    sub: joined(outside.state, outside.more),
    hint,
  };
}
