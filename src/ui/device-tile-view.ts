// What a device tile says and wears for a model: the words, the tone and the wash, whether it is a button or a slider, and its accessible name.
// Pattern: a pure view function over a view model (ADR 0044, "the model is computed by a pure function"; Feathers, The Humble Dialog Box):
// `<hp-device-tile>` draws what `tileView` returns and holds none of it, so the rules are a table test in Node (ADR 0005).
// Must not: read an element, the DOM or a locale (the caller hands `t`), or know a subject: what a lock or a light means is its provider's.
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {IconName} from './icons.ts';
import {kindMessage, type ObjectKey} from './object-keys.ts';

/** The colours a tile takes, by what it is: the subjects' own, and `ok`, `warn` and `bad` for a state. `neutral` has none. tokens.css draws each (`--tile-wash-<tone>`). */
export const TONES = [
  'neutral',
  'light',
  'heat',
  'cool',
  'energy',
  'security',
  'car',
  'air',
  'media',
  'ok',
  'warn',
  'bad',
] as const;
export type Tone = (typeof TONES)[number];

/** What a subject passes: its words already worded, and flags, never a style (ADR 0044). */
/** One small word of a tile's marks: "Warmest", "Battery 15%". A `warn` one is in the warning ink. */
export interface TileMark {
  text: string;
  tone?: 'warn';
}

export interface TileModel {
  /** The small line over the name ("Door", "Lights · 4 bulbs"); the object's own word when left out. */
  kind?: string;
  name: string;
  /** The state or the value, shown large and always: colour never carries a state alone. */
  state: string;
  tone?: Tone;
  /** The thing is on, open or running: the tile takes its tone's wash. */
  active?: boolean;
  /** It needs a look: the same wash, and `warn` when the tile has no tone of its own. */
  attention?: boolean;
  /** The tile wears its tone's wash without being on: a calm state that still has a colour (a closed door's green). It is not lit, so Material keeps it neutral. */
  washed?: boolean;
  /** 0 to 1: a light's brightness, a blind's position, a battery. The wash is then a fill from the left. */
  level?: number;
  object?: ObjectKey;
  unavailable?: boolean;
  /** The badge's icon; the object's when left out. */
  icon?: IconName;
  /** A tap acts (or opens a sheet): the tile is a button. */
  acts?: boolean;
  /** A sideways slide sets `level`: the tile is also a slider. */
  slide?: boolean;
  /** What the slider is called for a screen reader ("Kitchen volume"); the name when left out. */
  slideLabel?: string;
  /** What the slider's value says for a screen reader when it is not the large state (a thermostat's setpoint, while the large state is the room's reading); the state when left out. */
  slideText?: string;
  /** Said after the state in the tile's accessible name, before the line ("setpoint 21°, Heating · 1.2 kW": a thermostat's setpoint and status, while the kind line is the status alone). */
  spoken?: string;
  /** What a tap does, said after the kind line to a screen reader ("Opens the controls"); nothing when left out. */
  hint?: string;
  /** A summary tile (Home's status view): the name sits beside the badge in place of under it, and the figure is larger. Said by the owner of the tile, not guessed from its line. */
  summary?: boolean;
  /**
   * A summary tile's grey status line under the figure ("Salon 100% · Office 78%"). It is said after the name and the figure, so a screen reader hears all the tile's words.
   */
  line?: string;
  /**
   * An observation under the line, in the secondary text after a small marker (an anomaly note, spec 37: "Used 3.1 kWh more than usual yesterday."). Said last, after the line;
   * never an alert: no tone, no wash, no tap of its own.
   */
  note?: string;
  /** Small words at the top right that compare this tile with its neighbours (Climate's Warmest, spec 48); said after the state. A `warn` one is in the warning ink. */
  marks?: readonly TileMark[];
  /** A plain `›` at the top right: the tile leads somewhere (a summary's tab). */
  chevron?: boolean;
  /** The state is a count that changes by itself each second (a timer's): the tile swaps it with no fade. */
  counting?: boolean;
  /**
   * The level is a target the device is set to, between its own ends (a thermostat's setpoint), and not a level it is at: the fill is the tone's gradient, deeper at the top, the figure
   * wears the tone's ink while the tile is on, and Material, which draws no wash, draws no track for it (the state says it).
   */
  target?: boolean;
  /** The drawing is dimmed while the tile is not on and glows in the tone while it is lit (Liquid Glass only: the owner leaves it out under Material). */
  glow?: boolean;
  /** The level is on a grid: a slide and the keys move it by this fraction of the whole (a setpoint's step over its range), and the slide ticks at each one. */
  slideStep?: number;
  /** The lowest and highest level a slide and the keys may reach, 0 to 1: a setpoint drawn on a wider scale than the unit's own ends (the heat pump's 16° on Climate's 5 to 30). */
  slideMin?: number;
  slideMax?: number;
  /**
   * A hand is setting the level (a slide under way, or one that just ended, or a key): the large state is the value being set, the owner's `slideText` for a target (a setpoint),
   * else the level's percent, so the household sees what they are about to set before it is sent. The device tile sets it; an owner never does.
   */
  preview?: boolean;
}

/** The model a subject passes; spec 31 names it so. */
export type DeviceTileModel = TileModel;

export type Wash =
  | {shape: 'none'}
  /** A state of two: a gradient at 135 degrees. */
  | {shape: 'diagonal'}
  /** A level: a fill from the left, this much of the width. */
  | {shape: 'fill'; fraction: number};

export interface TileView {
  kind: string;
  name: string;
  state: string;
  /** What a screen reader calls the tile: the name and the state ("Front door, Locked"). */
  label: string;
  /** What a screen reader reads after the name of the tap: the kind line, then the hint. */
  description: string;
  /** The slider's name: the owner's `slideLabel`, else the name. */
  sliderLabel: string;
  /** What the slider's value says: the owner's `slideText`, else the state when it has a figure, else the percent. */
  sliderText: string;
  /** A summary tile: its name sits beside the badge and a status line follows the figure. */
  summary: boolean;
  /** The summary's status line; empty with none, and while the device cannot be reached. */
  line: string;
  /** The note under the line; empty with none, and while the device cannot be reached. */
  note: string;
  /** The marks at the top right; empty with none, and while the device cannot be reached. */
  marks: readonly TileMark[];
  /** A `›` at the top right. */
  chevron: boolean;
  tone: Tone;
  /** Active or in need of a look, and reachable: the wash shows. */
  lit: boolean;
  /** It needs a look and can be reached: Material turns the tile to its error container. */
  attention: boolean;
  /** Not lit, and the wash shows all the same (the model's `washed`, reachable). */
  washed: boolean;
  wash: Wash;
  /** The level kept in 0 to 1; undefined with no level (a slide starts from 0 then). */
  level: number | undefined;
  /** The level in whole percents, for the slider and the track; undefined with no level. */
  percent: number | undefined;
  /** A tap acts and the device can be reached: the tile is a `<button>`. */
  tappable: boolean;
  /** A slide may set the level: a focusable `slider`. */
  slidable: boolean;
  icon: IconName;
  object: ObjectKey | undefined;
  /** The level is a target (see `TileModel.target`). */
  target: boolean;
  /** The drawing dims and glows (see `TileModel.glow`). */
  glow: boolean;
  /** The fraction of the whole a step of the level is, or undefined for a level on no grid. */
  slideStep: number | undefined;
}

// the badge's icon for an object, among the icons the kit draws; a subject that knows better passes `icon`
const ICON_OF: Readonly<Record<ObjectKey, IconName>> = {
  door: 'door',
  lamp: 'bulb',
  ceilingLight: 'bulb',
  recessed: 'bulb',
  wallLamp: 'bulb',
  thermostat: 'therm',
  radiator: 'therm',
  baseboard: 'therm',
  convector: 'therm',
  heatPump: 'therm',
  blind: 'sun',
  garage: 'house',
  plug: 'bolt',
  fan: 'fan',
  purifier: 'aq',
  speaker: 'spk',
  homePodMini: 'homePodMini',
  homePod: 'homePod',
  appleTv: 'appleTv',
  television: 'tv',
  camera: 'cam',
  car: 'car',
  charger: 'bolt',
  waterHeater: 'drop',
  vacuum: 'house',
  alarm: 'shield',
};

/** The icon a tile of this object wears on its badge. */
export const iconFor = (object: ObjectKey | undefined): IconName => (object ? ICON_OF[object] : 'house');

const UNAVAILABLE: MessageKey = 'ui.tile.unavailable';

// a level kept in 0 to 1; a value that is not a number is no level
const levelOf = (level: number | undefined): number | undefined =>
  level === undefined || Number.isNaN(level) ? undefined : Math.min(1, Math.max(0, level));

/** What the tile draws for `model`, in the language `t` speaks. */
export function tileView(model: TileModel, t: Translate): TileView {
  const unavailable = model.unavailable === true;
  const level = levelOf(model.level);
  const lit = !unavailable && (model.active === true || model.attention === true);
  const given = unavailable ? 'neutral' : (model.tone ?? 'neutral');
  // a tile that needs a look but has no colour of its own takes the warning's, so the look is never lost
  const tone: Tone = lit && given === 'neutral' && model.attention === true ? 'warn' : given;
  // while a hand sets the level, the large state is the value it is setting (a setpoint's words, else its percent)
  const previewing = model.preview === true && model.slide === true && !unavailable && level !== undefined;
  const state = unavailable
    ? t(UNAVAILABLE)
    : previewing
      ? (model.target ? model.slideText : undefined) || t('ui.tile.percent', {n: String(Math.round(level * 100))})
      : model.state;
  const washed = !unavailable && model.washed === true;
  const wash: Wash =
    !(lit || washed) || tone === 'neutral'
      ? {shape: 'none'}
      : level === undefined
        ? {shape: 'diagonal'}
        : {shape: 'fill', fraction: level};
  const kind = model.kind || (model.object ? t(kindMessage(model.object)) : '');
  const line = unavailable ? '' : (model.line ?? '');
  const note = unavailable ? '' : (model.note ?? '');
  const marks = unavailable ? [] : (model.marks ?? []);
  return {
    kind,
    name: model.name,
    state,
    label: [model.name, state, unavailable ? '' : model.spoken, ...marks.map(mark => mark.text), line, note]
      .filter(Boolean)
      .join(', '),
    summary: model.summary === true,
    line,
    note,
    marks,
    chevron: model.chevron === true,
    description: [kind, model.hint].filter(Boolean).join('. '),
    sliderLabel: model.slideLabel || model.name,
    sliderText:
      model.slideText || (/\d/.test(state) ? state : `${level === undefined ? 0 : Math.round(level * 100)} %`),
    tone,
    lit,
    washed,
    attention: !unavailable && model.attention === true,
    wash,
    level,
    percent: level === undefined ? (model.slide ? 0 : undefined) : Math.round(level * 100),
    tappable: model.acts === true && !unavailable,
    slidable: model.slide === true && !unavailable,
    icon: model.icon ?? iconFor(model.object),
    object: model.object,
    target: model.target === true && level !== undefined,
    glow: model.glow === true,
    slideStep: model.slideStep !== undefined && model.slideStep > 0 ? model.slideStep : undefined,
  };
}
