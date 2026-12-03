// readLights: the house's lights read into what the Lights model takes: the tiles (each area with its Adaptive Lighting switch, mode and state,
// linked, and in the order of the page's layout), the page itself (what the layout shows) and the house's Adaptive Lighting.
// Pattern: a composition of readers (ADR 0025): the areas from the light-areas provider, the switch from Adaptive Lighting's, the pairs and the
// page from this feature's own rules (`order.ts`, `layout.ts`), so the feature names no integration. The system data is what the pane read; null before it has.
// Must not: word anything a person reads, read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {PanelSystemData} from '../../core/ha.ts';
import type {HassEntities, PanelHass, Registries} from '../../core/hass.ts';
import {lastOf} from '../../core/memo.ts';
import type {PanelStore} from '../../core/store.ts';
import type {Names} from '../../core/i18n/names.ts';
import {registriesOf} from '../../core/registry.ts';
import {attributeOf, isAvailable} from '../../core/states.ts';
import {adaptiveSwitch, alMode, type AlMode} from '../../providers/adaptive-lighting.ts';
import {lightAreas, type LightArea} from '../../providers/light-areas.ts';
import type {LayoutClass} from '../../core/layout.ts';
import type {RoomItem} from '../../ui/feature.ts';
import {parseSystemData} from '../../core/system-data.ts';
import {inLayoutOrder, lightsPage, type LightsPage} from './layout.ts';
import type {LightTypes} from './light-type.ts';
import {applyLinks, linkPairs, type TileLink} from './order.ts';
import {areaState, tintOf, type AreaState} from './state.ts';

/** A switch the sheet draws, or one of its bulbs: whether it is on and whether it has a state that means something. */
export interface SwitchReading {
  id: string;
  on: boolean;
  available: boolean;
}

/** One tile of the Lights tab: its area, its Adaptive Lighting switch (null when none runs it), its partner, and what its lights are doing. */
export interface LightTile extends LightArea {
  al: string | null;
  link: TileLink | null;
  state: AreaState;
  mode: AlMode;
  /**
   * The Adaptive Lighting switches as the sheet's Auto brightness, Auto colour and Night rows read them: the brightness and colour twins (the
   * main switch where the house has no twin) and the sleep-mode twin; null where the tile has none.
   */
  brightness: SwitchReading | null;
  colour: SwitchReading | null;
  night: SwitchReading | null;
  /** Its buttons as the sheet's chips read them, in `units`' order. */
  bulbs: SwitchReading[];
  /** The colour of a pair's lit lights, both tiles' (`tintOf`), on the pair's first tile; `''` on any other. */
  pairTint: string;
}

/** The house's Adaptive Lighting as the strip and the pane's sub-line read it; null when no tile has a switch. */
export interface AdaptiveReading {
  /** The tiles' switches, each once, and how many are on. */
  switches: number;
  on: number;
  /** The first lit switch's `color_temp_kelvin`, null when none reports one. */
  liveK: number | null;
  /** Each switch's `configuration` attribute, for the curve. */
  configurations: unknown[];
}

export interface LightsInputs {
  /** Every tile of the house in the page's order, a linked pair side by side; the tiles the layout hides come last (a room view still shows them). */
  tiles: LightTile[];
  /** What the Lights page shows of them for the screen's layout class, and what an edit of it starts from. */
  page: LightsPage;
  /** The linked pairs in force, as keys. */
  pairs: string[][];
  adaptive: AdaptiveReading | null;
  /** The type an admin chose for each tile, by its key (`light_types`); empty where none was chosen. */
  types?: LightTypes;
}

const reading = (states: HassEntities, id: string): SwitchReading => ({
  id,
  on: states[id]?.state === 'on',
  available: isAvailable(states[id]),
});

/** The inputs of the house at these states, with the system data the pane read (`{layouts, light_order, light_links}`, or null) and the layout class of the screen (a phone's, a tablet's or a wide one's). */
export function readLights(
  states: HassEntities,
  registries: Registries,
  names: Names,
  config: Pick<ResolvedConfig, 'splitLightAreas' | 'alAreas' | 'lightLinks'>,
  systemData: unknown,
  cls: LayoutClass,
): LightsInputs {
  const areas = lightAreas(states, registries, names, config).map(area => ({
    ...area,
    al: adaptiveSwitch(area, states, registries, config.alAreas),
  }));
  const pairs = linkPairs(systemData, config.lightLinks, states);
  const linked = applyLinks(areas, pairs);
  const page = lightsPage(linked, parseSystemData(systemData), cls);
  const arranged = inLayoutOrder(linked, page.items);
  const lit = (ids: string[]) => ids.filter(id => states[id]?.state === 'on');
  const tiles = arranged.map(tile => {
    const mode = alMode(tile, tile.al, states);
    const partner = tile.link?.first ? arranged.find(o => o.key === tile.link!.other) : undefined;
    return {
      ...tile,
      state: areaState(tile, states),
      mode,
      brightness: tile.al ? reading(states, mode.brightnessSwitch ?? tile.al) : null,
      colour: tile.al ? reading(states, mode.colourSwitch ?? tile.al) : null,
      night: mode.nightSwitch ? reading(states, mode.nightSwitch) : null,
      bulbs: tile.units.map(id => reading(states, id)),
      pairTint: partner ? tintOf(lit([...tile.ids, ...partner.ids]), states) : '',
    };
  });
  return {
    tiles,
    page,
    pairs,
    adaptive: adaptiveReading(tiles, states),
    types: parseSystemData(systemData).light_types ?? {},
  };
}

/** The house's Adaptive Lighting from its tiles' switches (each once): how many are on, the first lit one's kelvin and every one's configuration; null when no tile has a switch. */
export function adaptiveReading(tiles: readonly Pick<LightTile, 'al'>[], states: HassEntities): AdaptiveReading | null {
  const switches = [...new Set(tiles.map(t => t.al).filter((id): id is string => !!id))];
  if (!switches.length) return null;
  const switchesOn = switches.filter(id => states[id].state === 'on');
  const live = switchesOn.map(id => attributeOf(states, id, 'color_temp_kelvin')).find(v => v != null);
  return {
    switches: switches.length,
    on: switchesOn.length,
    liveK: live == null ? null : Number(live),
    configurations: switches.map(id => attributeOf(states, id, 'configuration')),
  };
}

// two answers held, one for each way of asking: a dashboard's items read with the page's system data and the registry's `keys` and `known` without it, in the same draw, and one memo of the last
// arguments alone would read the house again at each turn
const tilesOf = lastOf(
  (hass: PanelHass, names: Names, config: ResolvedConfig): readonly LightTile[] =>
    readLights(hass.states, registriesOf(hass), names, config, null, 'tablet').tiles,
);
const tilesWith = lastOf(
  (hass: PanelHass, names: Names, config: ResolvedConfig, data: PanelSystemData): readonly LightTile[] =>
    readLights(hass.states, registriesOf(hass), names, config, data, 'tablet').tiles,
);

/**
 * The tiles of the house as the library and a `light:` item read them: in the default order, a linked pair as the config links it, the same list for the same house, empty before the house has been heard.
 * Given the house's system data as the page that draws the item has read it (a dashboard does, `ItemContext.systemData`), the links saved in it are the ones in force, as the Lights page keeps them; Home and a room view read none, so a
 * pair picked in a sheet is told there only by the config.
 */
export const houseLightTiles = (
  {hass, names, config}: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  data?: PanelSystemData | null,
): readonly LightTile[] => (!hass ? [] : data ? tilesWith(hass, names, config, data) : tilesOf(hass, names, config));

/**
 * The tiles of the house as the Lights page keeps them for a screen: in the page's layout order, a linked pair as the system data or the config links it. A room view lists its tiles in this order, as its sections do,
 * so that the lamp used most does not jump when edit mode starts. Empty before the house has been heard.
 */
const pageTiles = (
  {hass, names, config}: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  systemData: unknown,
  cls: LayoutClass,
): readonly LightTile[] =>
  hass ? readLights(hass.states, registriesOf(hass), names, config, systemData, cls).tiles : [];

/**
 * The `light:` items of a room view (spec 40, C12; spec 44, Dashboards 13): the tiles of the area, each the room's lights as a group tile (`l`), in the order the Lights page keeps for the class (`systemData` is the house's,
 * as the page reads it); a linked pair is side by side. The Other tile has no area, so is none of them.
 */
export const lightRoomItems = (
  store: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  areaId: string,
  systemData: unknown,
  cls: LayoutClass,
): RoomItem[] =>
  pageTiles(store, systemData, cls)
    .filter(tile => tile.areaId === areaId && tile.key !== '')
    .map(tile => ({key: `light:${tile.key}`, size: 'l' as const, slot: 'lights' as const}));

/** The linked pairs of a room view, each as its two `light:` keys, the first tile's first: a pair is one block of the room's page. A pair with a tile in another room is no unit here (that tile stands alone). */
export const lightRoomUnits = (
  store: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  areaId: string,
  systemData: unknown,
  cls: LayoutClass,
): string[][] => {
  const inRoom = pageTiles(store, systemData, cls).filter(tile => tile.areaId === areaId && tile.key !== '');
  return inRoom.flatMap(tile =>
    tile.link?.first && inRoom.some(other => other.key === tile.link!.other)
      ? [[`light:${tile.key}`, `light:${tile.link.other}`]]
      : [],
  );
};

/** One tile by its key, or undefined; the Other tile (the lights with no area) has an empty key, which the `light:` kind has no item for and the Lights dashboard's own `lights:other` has. */
export const lightTileOf = (
  store: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  key: string,
  data?: PanelSystemData | null,
): LightTile | undefined => houseLightTiles(store, data).find(tile => tile.key === key);

/**
 * The ids the item of one tile listens to, so that it is told of nothing else: the tile's own lights and groups, the Adaptive Lighting switches it reads, the partner's of a linked pair (the bulb switches both),
 * and the switches of the config's links, which decide whether the pair is one. None for a tile the house does not have.
 */
export function lightItemIds(
  store: Pick<PanelStore, 'hass' | 'names' | 'config'>,
  key: string,
  data?: PanelSystemData | null,
): string[] {
  const tile = lightTileOf(store, key, data);
  if (!tile) return [];
  const partner = tile.link ? houseLightTiles(store, data).find(other => other.key === tile.link!.other) : undefined;
  const ofTile = (t: LightTile): (string | null)[] => [
    ...t.ids,
    ...t.units,
    t.al,
    t.mode.nightSwitch,
    t.mode.brightnessSwitch,
    t.mode.colourSwitch,
  ];
  return [
    ...new Set(
      [
        ...ofTile(tile),
        ...(partner ? ofTile(partner) : []),
        ...store.config.lightLinks.map(link => link.sw ?? null),
      ].filter((id): id is string => !!id),
    ),
  ];
}
