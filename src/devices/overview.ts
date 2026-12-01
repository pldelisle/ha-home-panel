// The Devices pane's list (spec 31, "Where a tile shows"): every counted entity grouped by room, then by kind, with a last group for the devices with no area, and the three
// kinds whose tile the pane draws one entity at a time (a calendar, a to-do list, a battery), since Home draws theirs as one tile for the house.
// Pattern: a pure view over what entity-kinds counts (ADR 0044), table-tested in Node: the groups say which ids go where, and the pane's element reads each kind and draws its tiles.
// Must not: read an entity, a clock or the DOM, send a command, or word a device that has no tile of its own here (the kinds' own models do).
import type {Translate} from '../core/i18n/messages.ts';
import {figure, type BatteryInputs} from './batteries.ts';
import type {CalendarInputs} from './calendars.ts';
import {todoTile, type TodoInputs} from './todos.ts';
import {DEVICE_KINDS, type CountedEntity, type DeviceKind} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** The entities of one kind in one group, in the order the states come in. */
export interface OverviewKind {
  kind: DeviceKind;
  ids: string[];
}

/** One room's devices, or those of no room (`areaId` null). */
export interface OverviewGroup {
  areaId: string | null;
  /** The room's name, or "No room". */
  name: string;
  kinds: OverviewKind[];
}

/**
 * The groups of the pane: the rooms by name (then by area id, when two share one) and last the devices with no area; in each, the kinds in the order of spec 31's table.
 * A room with nothing counted is not a group.
 */
export function overview(
  counted: readonly Pick<CountedEntity, 'id' | 'kind' | 'areaId'>[],
  areaName: (areaId: string) => string,
  noRoom: string,
  compare: (a: string, b: string) => number,
): OverviewGroup[] {
  const byArea = new Map<string | null, Map<DeviceKind, string[]>>();
  for (const {id, kind, areaId} of counted) {
    const kinds = byArea.get(areaId) ?? new Map<DeviceKind, string[]>();
    kinds.set(kind, [...(kinds.get(kind) ?? []), id]);
    byArea.set(areaId, kinds);
  }
  const groupOf = (areaId: string | null, name: string): OverviewGroup => ({
    areaId,
    name,
    kinds: DEVICE_KINDS.flatMap(kind => {
      const ids = byArea.get(areaId)?.get(kind);
      return ids ? [{kind, ids}] : [];
    }),
  });
  const rooms = [...byArea.keys()]
    .filter((areaId): areaId is string => areaId !== null)
    .map(areaId => ({areaId, name: areaName(areaId)}))
    .sort((a, b) => compare(a.name, b.name) || compare(a.areaId, b.areaId))
    .map(({areaId, name}) => groupOf(areaId, name));
  return byArea.has(null) ? [...rooms, groupOf(null, noRoom)] : rooms;
}

/** The entries of `list` the group names: the pane reads each kind once and cuts it to a group's ids. */
export const only = <T extends {id: string}>(list: readonly T[], ids: readonly string[]): T[] =>
  list.filter(item => ids.includes(item.id));

/** A calendar's tile in the pane: its name, under its kind, and the agenda a tap opens (the events are the agenda's, not the pane's). */
export function calendarEntry(calendar: CalendarInputs, t: Translate): TileModel {
  return {
    kind: t('devices.calendar.kind'),
    name: calendar.name,
    state: t('devices.calendar.agenda'),
    tone: 'neutral',
    icon: 'cal',
    unavailable: !calendar.available,
    acts: calendar.available,
    hint: t('devices.calendar.hint'),
  };
}

/** A to-do list's tile in the pane: the items left, as the entity counts them (the first item is the sheet's, which asks the list). */
export const todoEntry = (todo: TodoInputs, overlay: Overlay, t: Translate): TileModel =>
  todoTile(todo, undefined, overlay, t).model;

/** A battery's tile in the pane: its figure, in the warning's tone while it is low. A tap opens the list of every battery. */
export function batteryEntry(battery: BatteryInputs, t: Translate): TileModel {
  return {
    kind: t('devices.battery.kindOne'),
    name: battery.name,
    state: figure(battery, t),
    tone: battery.low ? 'warn' : 'neutral',
    active: battery.low,
    attention: battery.low,
    icon: 'bolt',
    unavailable: !battery.available,
    acts: true,
    hint: t('devices.battery.hint'),
  };
}
