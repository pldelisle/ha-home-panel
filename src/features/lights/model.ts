// lightsModel and sheetModel: the tiles, the strip, the pane's line and a room's sheet as the Lights elements place them, from the inputs.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler): it words every message through `deps.t` and every time
// through `deps.fmt`, and takes the clock, the sun, the screen and who is looking as `deps`. Each rule is the legacy panel's (`renderLights`,
// `lightSub`, `renderAlBar`, `renderPaneSubs`' Lights line, `renderLightSheet`, `lightPicker`), whose copies went with #260 and #262.
// Must not: import the DOM, Lit or the shell, read the clock or `hass`, or hold text the household reads (a catalog key says it).
import {kelvinRGB} from '../../core/color.ts';
import {joined} from '../../core/figures.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {alCurve, curveKelvin, type AlCurve} from '../../providers/adaptive-lighting.ts';
import type {ObjectKey} from '../../ui/object-keys.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import {alDayPoints} from './al-curve.ts';
import {alStripLayout} from './al-strip-layout.ts';
import {sameColour, SWATCHES, WARM_WHITE_SPREAD_K, type Hs, type SwatchKey} from './colour.ts';
import {lightKey} from './layout.ts';
import type {AdaptiveReading, LightsInputs, LightTile, SwitchReading} from './inputs.ts';

export interface LightsDeps {
  t: Translate;
  fmt: Pick<Formatters, 'hourNow' | 'time' | 'hour' | 'integer'>;
  now: number;
  /** Today's sun at the house, for the strip. */
  sun: AlCurve['sun'];
  /** The phone's layout: a tile's line leaves out the colour temperature, and the strip's marks their names. */
  compact: boolean;
  /** Only an admin may arrange the tiles or link rooms (Home Assistant refuses anyone else's system-data write). */
  isAdmin: boolean;
}

export interface TileView {
  key: string;
  name: string;
  /**
   * The line over the name, which the device tile reads as the tile's description too: Lights, how many bulbs (or how many are on), the mode or the
   * colour temperature (not on a phone) and the partner. The level is not in it: that is `state`.
   */
  kind: string;
  /** The large figure: Off, the brightness, or Unavailable. */
  state: string;
  /** The brightness, 0 to 1: the wash's fill, which a slide sets. 0 while the room is off. */
  level: number;
  /** The drawing: a ceiling light for a room of several bulbs, else a lamp. */
  object: ObjectKey;
  /** The bulb's accessible name. */
  bulbLabel: string;
  on: boolean;
  available: boolean;
  /** The colour of the lit lights, `''` when none is on. */
  tint: string;
  /** The partner's name, when the room is linked. */
  linkedWith: string | null;
  /** The pair block's place: the first tile opens the block, the second closes it; null outside a pair. */
  pair: 'first' | 'second' | null;
  /** The pair block's colour, from both tiles' lit lights; set on the first tile only. */
  pairTint: string;
}

export interface StripView {
  title: string;
  /**
   * The right-hand line in three pieces, because the kelvin is drawn bold between them (`Now **3800 K** · on everywhere`): `now` and `kelvin` are
   * null while every switch is off, and `state` is then `Off everywhere`.
   */
  right: {now: string | null; kelvin: string | null; state: string};
  stops: string[];
  now: string;
  marks: {at: string; text: string}[];
  hours: {at: string; label: string}[];
}

export interface LightsViewModel {
  /** The pane header's line. */
  summary: string;
  /** The card's title and its right-hand words; `empty` when the house has no light. */
  card: {title: string; right: string; empty: boolean};
  /** The phone's line where the tiles would be, when the house has no light. */
  emptyHint: string | null;
  allOff: {show: boolean; count: number; label: string};
  /** Every tile of the house (a room view and the commands read all of them), in the page's order. */
  tiles: TileView[];
  /** What the page draws: the blocks its layout keeps, in order, each with its size. */
  units: PlacedUnit[];
  strip: StripView | null;
}

/** How many of the house's Adaptive Lighting switches are on. */
type HowMany = 'all' | 'some' | 'none';
const howMany = ({on, switches}: AdaptiveReading): HowMany => (on === switches ? 'all' : on ? 'some' : 'none');
/** The words for each, in the pane's line and on the strip. */
const ON_WORDS: Record<'pane' | 'strip' | 'card', Record<HowMany, MessageKey>> = {
  card: {all: 'lights.card.onEverywhere', some: 'lights.card.onIn', none: 'lights.offEverywhere'},
  pane: {all: 'lights.alEverywhere', some: 'lights.alSome', none: 'lights.alNowhere'},
  strip: {all: 'lights.onEverywhere', some: 'lights.onIn', none: 'lights.offEverywhere'},
};

/** A tile's name: the Other tile's is the catalog's. */
const nameOf = (tile: LightTile, t: Translate) => tile.name || t('lights.otherLights');

/** The line under a room's name in its sheet and in the picker: Unavailable, Off, or how many are on, the brightness, then the mode, else the colour temperature. */
function tileSub(tile: LightTile, t: Translate): string {
  const {state, mode, ids} = tile;
  if (!state.avail) return t('lights.unavailable');
  if (!state.any) return t('lights.off');
  return joined(
    state.on.length < ids.length ? t('lights.someOn', {on: String(state.on.length), total: String(ids.length)}) : '',
    t('lights.percent', {n: String(state.br)}),
    mode.mode ? t('lights.mode', {mode: mode.mode}) : state.k ? t('lights.kelvin', {k: String(state.k)}) : '',
  );
}

/** The large figure of a tile: Unavailable, Off, or the brightness. */
function tileState(tile: LightTile, t: Translate): string {
  const {state} = tile;
  if (!state.avail) return t('lights.unavailable');
  return state.any ? t('lights.percent', {n: String(state.br)}) : t('lights.off');
}

/**
 * The line over a tile's name: Lights, how many bulbs (or how many are on), then the mode, else the colour temperature, then the partner. A phone's tile
 * is half as wide (`short`): it leaves out the colour temperature, and says who the room is linked with in place of the bulbs and the mode.
 */
function tileKind(tile: LightTile, t: Translate, short: boolean, partner: string | null): string {
  const {state, mode, ids} = tile;
  if (short && partner) return joined(t('ui.tile.kind.lights'), t('lights.linkedTo', {name: partner}));
  const count =
    state.any && state.on.length < ids.length
      ? t('lights.someOn', {on: String(state.on.length), total: String(ids.length)})
      : t('lights.bulbCount', {n: ids.length});
  return joined(
    t('ui.tile.kind.lights'),
    count,
    state.any
      ? mode.mode
        ? t('lights.mode', {mode: mode.mode})
        : state.k && !short
          ? t('lights.kelvin', {k: String(state.k)})
          : ''
      : '',
    partner ? t('lights.linkedTo', {name: partner}) : '',
  );
}

/** A linked tile's partner. */
const partnerOf = (tile: LightTile, tiles: readonly LightTile[]) =>
  tile.link ? (tiles.find(o => o.key === tile.link!.other) ?? null) : null;

export function tileView(
  tile: LightTile,
  tiles: readonly LightTile[],
  deps: Pick<LightsDeps, 't' | 'compact'>,
): TileView {
  const {t} = deps;
  const partner = partnerOf(tile, tiles);
  const name = nameOf(tile, t);
  const linkedWith = partner ? nameOf(partner, t) : null;
  return {
    key: tile.key,
    name,
    kind: tileKind(tile, t, deps.compact, linkedWith),
    state: tileState(tile, t),
    level: tile.state.any ? tile.state.br / 100 : 0,
    object: tile.ids.length > 1 ? 'ceilingLight' : 'lamp',
    bulbLabel: t('lights.areaLights', {name}),
    on: tile.state.any,
    available: tile.state.avail,
    tint: tile.state.tint,
    linkedWith,
    pair: tile.link ? (tile.link.first ? 'first' : 'second') : null,
    pairTint: tile.pairTint,
  };
}

/** One block of the rows: a room, or a linked pair, under its first tile's key; what edit mode moves, and what a room view draws. */
export interface Unit {
  key: string;
  tiles: TileView[];
}

/** A block on the Lights page: a pair is always wide (`w`, two small tiles side by side), any other tile has the size its layout gives it. */
export interface PlacedUnit extends Unit {
  size: Size;
}

/**
 * The blocks the page draws: `items` (what the layout keeps, a pair's second right after its first) over the tiles' views. A pair is one block of its two tiles while both are on the page
 * (`units` are the pairs whole); a tile whose partner the layout hides stands alone, drawn as a single (`pair: null`, no pair tint), as in a room view whose partner sits in another room.
 */
export function placedUnits(
  views: readonly TileView[],
  items: readonly Item[],
  units: readonly string[][],
): PlacedUnit[] {
  const byKey = new Map(views.map(view => [lightKey(view.key), view]));
  const out: PlacedUnit[] = [];
  const taken = new Set<string>();
  for (const {key, size} of items) {
    const view = byKey.get(key);
    if (!view || taken.has(key)) continue;
    const pair = units.find(unit => unit[0] === key);
    const partner = pair && byKey.get(pair[1]);
    if (pair && partner) {
      taken.add(pair[1]);
      out.push({key: view.key, size: 'w', tiles: [view, partner]});
    } else out.push({key: view.key, size, tiles: [{...view, pair: null, pairTint: ''}]});
  }
  return out;
}

/** The tiles as blocks: a linked pair is one block of its two tiles, any other tile its own. */
export const unitsOf = (tiles: TileView[]): Unit[] =>
  tiles.flatMap((tile, i): Unit[] =>
    tile.pair === 'second' ? [] : [{key: tile.key, tiles: tile.pair === 'first' ? [tile, tiles[i + 1]] : [tile]}],
  );

/**
 * The blocks of one room view (ADR 0039): the tiles whose area is the room, in the pane's order, a split area's several tiles each and a
 * linked pair side by side when both are in the room. A tile whose partner sits in another room is drawn alone, still saying who it is
 * linked with; the Other tile (no area) is never a room's.
 */
export function roomUnits(inputs: LightsInputs, areaId: string, deps: Pick<LightsDeps, 't' | 'compact'>): Unit[] {
  const inRoom = inputs.tiles.filter(tile => tile.areaId === areaId);
  const views = inRoom.map(tile => {
    const view = tileView(tile, inputs.tiles, deps);
    // a pair block needs both tiles here: otherwise the tile stands as any other
    return inRoom.some(o => o.key === tile.link?.other) ? view : {...view, pair: null, pairTint: ''};
  });
  return unitsOf(views);
}

/** The areas the lights have a tile in, by id, each once: what the Lights part lists for the shell's rooms. */
export const lightRoomAreas = (tiles: readonly Pick<LightTile, 'areaId'>[]): string[] => [
  ...new Set(tiles.map(tile => tile.areaId).filter((id): id is string => !!id)),
];

/** The pane: its line, the card's words, the tiles, the blocks the page draws and the strip. */
export function lightsModel(inputs: LightsInputs, deps: LightsDeps): LightsViewModel {
  const {t} = deps;
  const {tiles, adaptive} = inputs;
  const lit = tiles.reduce((n, tile) => n + tile.state.on.length, 0);
  const lightsOn = t('lights.lightsOn', {n: lit});
  const alLine = !adaptive
    ? ''
    : t(ON_WORDS.pane[howMany(adaptive)], {on: String(adaptive.on), total: String(adaptive.switches)});
  const views = tiles.map(tile => tileView(tile, tiles, deps));
  return {
    summary: joined(lit ? lightsOn : t('lights.allLightsOff'), alLine),
    card: {
      title: t('lights.title'),
      right: !tiles.length ? t('lights.noLights') : lit ? lightsOn : t('lights.allOff'),
      empty: !tiles.length,
    },
    emptyHint: tiles.length ? null : t('lights.noLightsHint'),
    allOff: {show: lit > 0, count: lit, label: t('lights.allOff')},
    tiles: views,
    units: placedUnits(views, inputs.page.items, inputs.page.units),
    strip: stripView(inputs, deps),
  };
}

/** The strip, while a tile has an Adaptive Lighting switch: today's curve, now, the sun and the hours, and how many switches are on. */
export function stripView({adaptive}: Pick<LightsInputs, 'adaptive'>, deps: LightsDeps): StripView | null {
  const curve = adaptive && alCurve(adaptive.configurations, deps.sun);
  if (!adaptive || !curve) return null;
  const {t} = deps;
  const layout = alStripLayout(curve, deps.now, deps.fmt);
  const nowK = Math.round(adaptive.liveK ?? curveKelvin(curve, deps.now));
  return {
    title: t('lights.adaptiveToday'),
    right: {
      now: adaptive.on ? t('lights.now') : null,
      kelvin: adaptive.on ? t('lights.kelvin', {k: String(nowK)}) : null,
      state: t(ON_WORDS.strip[howMany(adaptive)], {on: String(adaptive.on), total: String(adaptive.switches)}),
    },
    stops: layout.stops,
    now: layout.now,
    marks: layout.marks.map(m => ({
      at: m.at,
      text: deps.compact ? m.time : t('lights.sunMark', {kind: m.kind, time: m.time}),
    })),
    hours: layout.hours,
  };
}

/** The Adaptive Lighting card of the dashboard: today's colour temperature as the points of a curve, the kelvin now, and how many switches are on, worded. */
export interface AlCardView {
  name: string;
  /** The kelvin now, written ("3800"), or `''` while no switch is on. */
  figure: string;
  unit: string | undefined;
  /** "On everywhere", "On in 1 of 2" or "Off everywhere". */
  sub: string;
  points: CurvePoint[];
  curve: AlCurve;
  /** The kelvin now as a number, for the sheet's own line. */
  nowK: number;
  adaptive: AdaptiveReading;
}

/** The card's view while the house has an Adaptive Lighting switch, else null. `deps` carry the clock and the sun, so the model reads neither. */
export function alCardView(
  {adaptive}: Pick<LightsInputs, 'adaptive'>,
  deps: Pick<LightsDeps, 't' | 'fmt' | 'now' | 'sun'>,
): AlCardView | null {
  const curve = adaptive && alCurve(adaptive.configurations, deps.sun);
  if (!adaptive || !curve) return null;
  const {t} = deps;
  const nowK = Math.round(adaptive.liveK ?? curveKelvin(curve, deps.now));
  return {
    name: t('lights.adaptiveLighting'),
    figure: adaptive.on ? deps.fmt.integer(nowK) : '',
    unit: adaptive.on ? 'K' : undefined,
    sub: t(ON_WORDS.card[howMany(adaptive)], {on: String(adaptive.on), total: String(adaptive.switches)}),
    points: alDayPoints(curve, deps.now, deps.fmt),
    curve,
    nowK,
    adaptive,
  };
}

export interface SliderView {
  /** The slider's accessible name. */
  name: string;
  value: number;
  min: number;
  max: number;
  /** The big value under the pill. */
  text: string;
  /** The small word under it. */
  label: string;
  /** The slider's `aria-valuetext`. */
  valueText: string;
  disabled: boolean;
}

export interface SheetSwitchView extends SwitchReading {
  label: string;
  desc: string;
}

/** One of the colour row's eight swatches: what it is called, the colour it is painted in and sends, and whether the lights show it now. */
export interface SwatchView {
  key: SwatchKey;
  label: string;
  paint: string;
  hs: Hs;
  /** The colour temperature it sends to the lights that take one (the warm white's), else undefined. */
  kelvin?: number;
  checked: boolean;
}

/** One of the wheel's two sliders, the keyboard's way to the wheel: its name, its value and its words. */
export interface WheelSlider {
  label: string;
  value: number;
  max: number;
  text: string;
}

/**
 * The colour row of a room whose lights show any colour: while Adaptive Lighting adapts the colour it is only a line that says why, with the
 * switch that stops it (`adapted`); otherwise eight swatches and a wheel with its two sliders. The wheel's dot sits at `hs`, null while the
 * lights show no colour of their own (a white, or none lit).
 */
export type ColourRowView =
  | {kind: 'adapted'; title: string; line: string; stop: SwitchReading & {label: string}}
  | {
      kind: 'pick';
      title: string;
      disabled: boolean;
      pickLabel: string;
      swatches: SwatchView[];
      wheel: {label: string; hs: Hs | null; hue: WheelSlider; saturation: WheelSlider};
    };

export interface SheetView {
  key: string;
  title: string;
  sub: string;
  power: {on: boolean; available: boolean; label: string; tint: string};
  brightness: SliderView & {off: boolean};
  colour: (SliderView & {night: boolean; warm: string; mid: string; cool: string}) | null;
  /** Null when none of the room's lights shows a colour. */
  colourRow: ColourRowView | null;
  modes: {brightness: SheetSwitchView; colour: SheetSwitchView; night: SheetSwitchView | null} | null;
  bulbs: {label: string; chips: (SwitchReading & {label: string})[]} | null;
  link: {show: boolean; enabled: boolean; label: string; desc: string; value: string};
  picker: {
    title: string;
    back: string;
    options: {key: string; name: string; sub: string; nowWith: string; checked: boolean}[];
    foot: string;
  };
}

/** The colour pill's words for a colour temperature: warm to 3000 K, cool from 5000 K, neutral between. */
const tone = (k: number) => (k <= 3000 ? 'warm' : k >= 5000 ? 'cool' : 'neutral');

/** The colour row of a tile, null when none of its lights shows a colour. */
function colourRowView(tile: LightTile, t: Translate): ColourRowView | null {
  const {state, mode} = tile;
  if (!state.colourable.length) return null;
  const title = t('lights.colourRow');
  // Adaptive Lighting adapts the colour while its switch is on, none of the lights is held by hand and the colour twin (the switch itself where
  // the house has no twin) is on: the same test as the Auto colour row, which the line points to
  if (tile.colour && mode.auto && mode.colourOn)
    return {
      kind: 'adapted',
      title,
      line: t('lights.colourAdapted'),
      stop: {...tile.colour, on: true, label: t('lights.autoColour')},
    };
  const {hs} = state;
  // whole numbers: Home Assistant stores fractions, a range input and its spoken value take whole steps (a hue of 359.6 is 0°, not 360°)
  const hue = hs ? Math.round(hs[0]) % 360 : 0;
  const saturation = hs ? Math.round(hs[1]) : 0;
  return {
    kind: 'pick',
    title,
    disabled: !state.avail,
    pickLabel: t('lights.colourPick'),
    swatches: SWATCHES.map(swatch => ({
      key: swatch.key,
      label: t('lights.swatch', {colour: swatch.key}),
      paint: swatch.paint,
      hs: swatch.hs,
      kelvin: swatch.kelvin,
      // the warm white is shown by lights in the colour temperature mode at about its kelvin, or by a colour mode at its hue and saturation
      checked:
        (swatch.kelvin !== undefined &&
          state.white !== null &&
          Math.abs(state.white - swatch.kelvin) <= WARM_WHITE_SPREAD_K) ||
        (!!hs && sameColour(hs, swatch.hs)),
    })),
    wheel: {
      label: t('lights.colourWheel'),
      hs,
      hue: {
        label: t('lights.hue'),
        value: hue,
        max: 359,
        text: t('lights.hueValue', {n: String(hue)}),
      },
      saturation: {
        label: t('lights.saturation'),
        value: saturation,
        max: 100,
        text: t('lights.percent', {n: String(saturation)}),
      },
    },
  };
}

/** The room's sheet, for the tile `key`; null when the tile is gone (the sheet closes). */
export function sheetModel(
  key: string,
  inputs: LightsInputs,
  deps: Pick<LightsDeps, 't' | 'isAdmin'>,
): SheetView | null {
  const {t} = deps;
  const {tiles} = inputs;
  const tile = tiles.find(x => x.key === key);
  if (!tile) return null;
  const {state, mode} = tile;
  const name = nameOf(tile, t);
  const partner = partnerOf(tile, tiles);
  const brightness = state.any ? state.br : 0;
  const brightText = state.any ? t('lights.percent', {n: String(brightness)}) : t('lights.off');
  const ct = state.ct;
  const night = mode.nightOn && mode.alOn;
  const kelvinText = ct ? (night ? t('lights.night') : t('lights.kelvin', {k: String(ct.k)})) : '';
  return {
    key,
    title: name,
    sub: tileSub(tile, t),
    power: {on: state.any, available: state.avail, label: t('lights.areaLights', {name}), tint: state.tint},
    brightness: {
      name: t('lights.brightness'),
      value: brightness,
      min: 0,
      max: 100,
      off: !state.any,
      text: brightText,
      label: t('lights.brightness'),
      valueText: brightText,
      disabled: !state.avail,
    },
    colour: ct && {
      name: t('lights.colourTemperature'),
      value: ct.k,
      min: ct.min,
      max: ct.max,
      night,
      text: kelvinText,
      label: night ? t('lights.nightLook') : t('lights.white', {tone: tone(ct.k)}),
      valueText: kelvinText,
      disabled: !(state.any && state.avail),
      warm: kelvinRGB(ct.min),
      mid: kelvinRGB((ct.min + ct.max) / 2),
      cool: kelvinRGB(ct.max),
    },
    colourRow: colourRowView(tile, t),
    modes: tile.brightness &&
      tile.colour && {
        brightness: {
          ...tile.brightness,
          on: mode.auto && mode.brightnessOn,
          label: t('lights.autoBrightness'),
          desc: t('lights.autoBrightnessDesc'),
        },
        colour: {
          ...tile.colour,
          on: mode.auto && mode.colourOn,
          label: t('lights.autoColour'),
          desc: t('lights.autoColourDesc'),
        },
        night: tile.night && {...tile.night, on: night, label: t('lights.night'), desc: t('lights.nightDesc')},
      },
    bulbs:
      tile.units.length > 1
        ? {label: t('lights.bulbs'), chips: tile.bulbs.map((bulb, k) => ({...bulb, label: tile.labels[k]}))}
        : null,
    link: {
      show: tiles.length >= 2,
      enabled: deps.isAdmin,
      label: t('lights.linkedWith'),
      desc: deps.isAdmin ? t('lights.linkedDesc') : t('lights.adminOnly'),
      value: partner ? nameOf(partner, t) : t('lights.none'),
    },
    picker: {
      title: t('lights.linkWith'),
      back: name,
      options: [
        {key: '', name: t('lights.none'), sub: t('lights.noneDesc'), nowWith: '', checked: !partner},
        ...tiles
          .filter(other => other.key !== key)
          .map(other => {
            const elsewhere = other.link && other.link.other !== key ? partnerOf(other, tiles) : null;
            return {
              key: other.key,
              name: nameOf(other, t),
              sub: tileSub(other, t),
              nowWith: elsewhere ? t('lights.nowWith', {name: nameOf(elsewhere, t)}) : '',
              checked: partner?.key === other.key,
            };
          }),
      ],
      foot: t('lights.linkFoot'),
    },
  };
}
