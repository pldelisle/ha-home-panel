// climateTileModel: what a Climate item says to `<hp-device-tile>`: the house's, a room thermostat's or the heat pump's tile, in the heating tone (blue while the heat pump or a central thermostat is in `cool` mode or cools).
// Pattern: a pure view-model function per kind of device (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box): the words are
// `climateItems`'s own (the status line, the reading), so a tile and a list row never word an item twice, and the tile's look (wash, badge, object, size) is the kit's, which no feature styles.
// Under Liquid Glass (spec 43, Controls 13) a thermostat's or the heat pump's tile shows the room first (HIG Layout: the most important value is the most prominent, once; #1024): the large state is the
// current temperature ("20.8°"), the small line keeps the status alone ("Heating · 1.2 kW", "Holding 21°"), and the setpoint is said once, in the stepper ("21°", or "Off"). The fill is the setpoint
// on the Climate scale (5 to 30 degrees, `TILE_SCALE`, so a degree is the same share of every tile) in its tone, a sideways slide sets it on the unit's step, a tile big enough has a stepper and, for a unit with more than one mode, a choice of them, and the drawing glows while it runs. The held setpoint or mode the element's overlay has comes in as `options`; the words (`t`, `fmt`) come in with it.
// Must not: import Lit or the DOM, read state or the clock, word a string but through `options.t`, or style the tile.
import type {HeaterPicture} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {NO_TARGET_MODES} from '../../providers/heat-pump.ts';
import {OFF_AT_OR_BELOW} from '../../providers/power.ts';
import type {TileModel} from '../../ui/device-tile-view.ts';
import type {ObjectKey} from '../../ui/object-keys.ts';
import type {ClimateItem} from './items.ts';
import {climateTone, type ClimateTone} from './tone.ts';

/** The pictures the house chose, by the item's key (`PanelSystemData.pictures`, as `parseSystemData` reads it). */
export type HeaterPictures = Readonly<Record<string, HeaterPicture>>;

/** The picture the house chose for a room's heater, else a baseboard: what its tile draws and what the gear's Picture menu shows checked. */
export const roomPicture = (pictures: HeaterPictures | undefined, key: string): HeaterPicture =>
  (pictures && Object.hasOwn(pictures, key) ? pictures[key] : undefined) ?? 'baseboard';

/**
 * The heater a tile draws: the heat pump's indoor unit for the heat pump; the thermostat for central heating (the whole house, and a room whose thermostat
 * offers `cool` or `heat_cool`); any other room's, an electric heater in the room, the picture the house chose for it, else a baseboard.
 */
export function heaterObject({id, central, heatPump}: ClimateItem, pictures: HeaterPictures | undefined): ObjectKey {
  if (heatPump) return 'heatPump';
  if (id === 'house' || central === true) return 'thermostat';
  return roomPicture(pictures, id);
}

/** What the tile's element knows that the item does not: the words, whether this is Liquid Glass, and the setpoint and mode the overlay holds while a command is out (`undefined` for none held). */
export interface ClimateTileOptions {
  t: Translate;
  fmt: Pick<Formatters, 'number'>;
  /** Liquid Glass: the tile is the setpoint. Material keeps the tile it had (its controls and its words), so this is false there. */
  glass: boolean;
  setpoint?: number | null;
  mode?: string;
}

/** A stepper on the tile: the setpoint, its ends and step, and what it says in place of the figure. */
export interface TileStepper {
  value: number;
  min: number;
  max: number;
  step: number;
  /** What the stepper's bold line says: the figure, or "Off". */
  text: string;
  /** The setpoint's name for a screen reader, and the buttons'. */
  label: string;
}

/** The mode choice of a unit with more than one (the heat pump), in the tone of what it does. */
export interface TileModes {
  options: {value: string; label: string}[];
  value: string;
  label: string;
  tone: ClimateTone;
}

/** What the tile's `controls` slot draws when the tile is big enough to show it; a small tile shows none of it. */
export interface TileControls {
  stepper?: TileStepper;
  modes?: TileModes;
}

export type ClimateTile = TileModel & {controls?: TileControls};

/** The level a setpoint is at between the unit's ends, 0 to 1; undefined for a range with no width. */
export function setpointLevel(value: number, min: number, max: number): number | undefined {
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : undefined;
}

/** The setpoint a level stands for, on the unit's grid (`min`, `min + step`...), kept between its ends. */
export function levelSetpoint(level: number, min: number, max: number, step: number): number {
  const steps = step > 0 ? Math.round((level * (max - min)) / step) : 0;
  const value = step > 0 ? min + steps * step : min + level * (max - min);
  return Math.min(max, Math.max(min, Math.round(value * 1e6) / 1e6));
}

/**
 * The scale every Climate tile's fill is drawn on: 5 to 30 degrees, so a setpoint is the same share of the width on every tile, whatever its size and whatever
 * the unit's own ends (the heat pump's are 16 to 30, a Hilo thermostat's 5 to 30). A unit whose ends reach past it widens it.
 */
export const TILE_SCALE = {min: 5, max: 30} as const;

/** The scale a unit's tile is drawn on: `TILE_SCALE`, widened to the unit's own ends when they reach past it. */
export const tileScale = (unit: {min: number; max: number}): {min: number; max: number} => ({
  min: Math.min(TILE_SCALE.min, unit.min),
  max: Math.max(TILE_SCALE.max, unit.max),
});

/** The setpoint a level on the tile's scale stands for: on the unit's own grid (`min`, `min + step`...) and kept between the unit's ends. */
export function scaleSetpoint(level: number, unit: {min: number; max: number; step: number}): number {
  const scale = tileScale(unit);
  const raw = scale.min + level * (scale.max - scale.min);
  const value = unit.step > 0 ? unit.min + Math.round((raw - unit.min) / unit.step) * unit.step : raw;
  return Math.min(unit.max, Math.max(unit.min, Math.round(value * 1e6) / 1e6));
}

/** The setpoint as the tile writes it: its figure to the half degree the catalog's own words use (`21°`, `21.5°`). */
const figure = (fmt: Pick<Formatters, 'number'>, n: number): string => `${fmt.number(n, 2)}°`;

/**
 * The tile of one item: lit while the thing heats (the item's `on` tone) or cools, at rest otherwise, and in need of a look when it cannot be reached. Its
 * tone is `cool` (blue) while the heat pump or a central thermostat is on the cooling side, a `cool` mode that idles included, and `heat` otherwise.
 * An unreachable thermostat is `attention`, not `unavailable`, so the tile can still be tapped: its detail says what is wrong.
 * With `options` under Liquid Glass, a unit that has a setpoint is the setpoint (see the header); without them, or under Material, the tile is the reading and its status line as it was.
 */
export function climateTileModel(
  item: ClimateItem,
  pictures?: HeaterPictures,
  options?: ClimateTileOptions,
): ClimateTile {
  const {icon, name, sub, value, tone, cool, cooling, target} = item;
  const lost = tone === 'bad';
  const lit = !lost && (tone === 'on' || cooling === true);
  const base: TileModel = {
    kind: sub,
    name,
    state: value,
    tone: lost ? 'bad' : cool || cooling ? 'cool' : 'heat',
    active: lit,
    attention: lost,
    object: heaterObject(item, pictures),
    icon,
    acts: true,
    ...(item.note ? {note: item.note} : {}),
    ...(item.marks ? {marks: item.marks} : {}),
    ...(item.line ? {line: item.line} : {}),
  };
  if (!options?.glass || !target || lost) return base;
  const {t, fmt} = options;
  const mode = options.mode ?? target.mode;
  const held = options.setpoint === undefined ? target.value : options.setpoint;
  // a room is off at or below the frost guard, the heat pump in its `off` mode; a mode that sets no target (fan, dry) has no figure to show or to slide
  const hp = target.kind === 'hp';
  const off = hp ? mode === 'off' : held !== null && held <= OFF_AT_OR_BELOW;
  const set = !off && held !== null && !(hp && mode !== undefined && NO_TARGET_MODES.has(mode));
  // a slide that reaches a room's frost guard says Off but stays a slide, so the hand can come back up: only a thermostat Home Assistant says is off takes none
  const roomOn = !hp && target.value !== null && target.value > OFF_AT_OR_BELOW;
  // the fill is on the Climate scale, not the unit's own ends, so 18° fills the same share of every tile; a slide stays between the unit's ends
  const scale = tileScale(target);
  const level = held !== null && (set || roomOn) ? setpointLevel(held, scale.min, scale.max) : undefined;
  const sliding = level !== undefined;
  const modeTone = climateTone(mode ?? null, cooling ? 'cooling' : tone === 'on' ? 'heating' : null);
  // the setpoint in words: the stepper's own text, "Off" for a unit that is off, and none for a mode that sets none (fan, dry)
  const setpointText = off ? t('climate.off') : set ? figure(fmt, held) : undefined;
  const stepperShown = set || (off && !hp);
  return {
    ...base,
    // the reading stays the large state (`base`); the line is the status alone, and a screen reader hears the reading, then the setpoint and the status
    spoken: setpointText === undefined ? sub : t('climate.tile.spoken', {setpoint: setpointText, status: sub}),
    slideText: setpointText,
    // the unit is on without running: the fill shows the setpoint, the drawing is at its normal brightness, and the tile is not lit (Material keeps it neutral)
    washed: !lit && set && sliding,
    level,
    slide: sliding,
    slideStep: sliding ? target.step / (scale.max - scale.min) : undefined,
    slideMin: sliding ? setpointLevel(target.min, scale.min, scale.max) : undefined,
    slideMax: sliding ? setpointLevel(target.max, scale.min, scale.max) : undefined,
    slideLabel: t('climate.tile.setpointOf', {name}),
    target: true,
    glow: true,
    controls: {
      stepper: stepperShown
        ? {
            value: held ?? target.min,
            min: target.min,
            max: target.max,
            step: target.step,
            text: setpointText as string,
            label: t('climate.dial.setpoint'),
          }
        : undefined,
      modes:
        target.modes && mode !== undefined
          ? {options: target.modes, value: mode, label: t('climate.hpModeLabel'), tone: modeTone}
          : undefined,
    },
  };
}
