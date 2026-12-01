// The house's to-do lists (spec 31, ticket B13): which lists the entity-kinds provider counts, and what each tile and sheet says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them and over the items a list's subscription brings (ADR 0044),
// table-tested in Node. The tile says how many items are left and the first one; the sheet lists the items, open ones first, with their due
// dates (shown, never edited), a check on each and one field that adds. A checked item is struck at once: the overlay (ADR 0023) holds its
// status until the list reports it. Reordering, deleting and dating are out of scope (spec 31, "Out of scope").
// Must not: send a command, read the clock or the DOM, or offer a control the list's `supported_features` does not name.
import type {TodoItem} from '../core/api.ts';
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import {noonOf, type Formatters} from '../core/i18n/format.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable, numberOf} from '../core/states.ts';
import {deviceKeys} from '../providers/device-commands.ts';
import {supports} from '../providers/device-features.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';
import type {Overlay} from '../ui/overlay-store.ts';

/** One to-do list as its tile reads it. */
export interface TodoInputs {
  id: string;
  name: string;
  areaId: string | null;
  available: boolean;
  /** The entity's state read as a number: the items left, which Home Assistant counts; null when it says none. The items themselves come from the subscription. */
  count: number | null;
  /** The list takes new items (`CREATE_TODO_ITEM`). */
  canAdd: boolean;
  /** The list's items can be checked (`UPDATE_TODO_ITEM`). */
  canCheck: boolean;
}

/** The to-do lists that count (entity-kinds), with their names and what they can do. */
export function readTodos(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): TodoInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).todo.map(({id, areaId, nameOwner}) => ({
    id,
    name: names.name(nameOwner),
    areaId,
    available: isAvailable(states[id]),
    count: numberOf(states, id),
    canAdd: supports.todo(states[id], 'createItem'),
    canCheck: supports.todo(states[id], 'updateItem'),
  }));
}

/** The ids the lists read: each list's own entity (its items are a subscription's, not an entity's). */
export const todoIds = (todos: readonly TodoInputs[]): string[] => todos.map(todo => todo.id);

/** A list's items as the subscription gave them, or undefined until its first message. */
export type TodoItems = readonly TodoItem[] | undefined;

const STATUS = {done: 'completed', open: 'needs_action'} as const;

/** Whether an item is checked: Home Assistant's status, or the one a command asked for while it is held. */
export const isDone = (todo: Pick<TodoInputs, 'id'>, item: TodoItem, overlay: Overlay): boolean =>
  overlay(deviceKeys.item(todo.id, item.uid), item.done ? STATUS.done : STATUS.open) === STATUS.done;

/** The items still to do, in the list's order. */
export const itemsLeft = (todo: Pick<TodoInputs, 'id'>, items: readonly TodoItem[], overlay: Overlay): TodoItem[] =>
  items.filter(item => !isDone(todo, item, overlay));

/** How many items are left in words: `3 left`, `Nothing left`, or Unavailable when there is no figure. */
function leftWord(n: number | null, t: Translate): string {
  if (n === null) return t('ui.tile.unavailable');
  return n === 0 ? t('devices.todo.none') : t('devices.todo.left', {n});
}

export interface TodoTile {
  id: string;
  model: TileModel;
}

/** A list's tile: the number of items left and the first one. Until the items arrive it says the entity's own count. A tap opens the sheet. */
export function todoTile(todo: TodoInputs, items: TodoItems, overlay: Overlay, t: Translate): TodoTile {
  const left = items ? itemsLeft(todo, items, overlay) : null;
  return {
    id: todo.id,
    model: {
      kind: t('devices.todo.kind'),
      name: todo.name,
      state: leftWord(left ? left.length : todo.count, t),
      line: left?.[0]?.summary,
      tone: 'neutral',
      icon: 'check',
      unavailable: !todo.available,
      acts: todo.available,
      hint: t('devices.todo.hint'),
    },
  };
}

type DueFormat = Pick<Formatters, 'date' | 'time' | 'isoDay'>;

/** An item's due date or moment in words (`Due Dec 2`, `Due Dec 2, 3:00 pm`), or null for none or for text that is neither. */
export function dueText(due: string | null, fmt: DueFormat, t: Translate): string | null {
  if (!due) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(due)) return t('devices.todo.due', {date: fmt.date(noonOf(due, fmt))});
  const at = Date.parse(due);
  return Number.isNaN(at) ? null : t('devices.todo.dueAt', {date: fmt.date(at), time: fmt.time(at)});
}

export interface TodoSheetItem {
  uid: string;
  summary: string;
  /** Struck: checked in Home Assistant, or by a command still held. */
  done: boolean;
  /** `Due Dec 2`, or null. */
  due: string | null;
}

export interface TodoSheet {
  heading: string;
  /** `3 left`, or `Nothing left`. */
  state: string;
  /** The items: those open in Home Assistant first, then the checked ones, each group in the list's order. A checked item stays where it was until the list reports it. */
  items: TodoSheetItem[];
  /** The line for a list with no item, for one whose items have not come yet, or for one that could not be followed; null when there are items. */
  empty: string | null;
  /** Items can be checked. */
  canCheck: boolean;
  /** The add field's words, or null when the list takes no new item. */
  add: {label: string; button: string} | null;
}

/** The sheet of a list: its items with their due dates, a check on each, and one field that adds. */
export function todoSheet(
  todo: TodoInputs,
  items: TodoItems,
  overlay: Overlay,
  t: Translate,
  fmt: DueFormat,
  failed = false,
): TodoSheet {
  const ok = todo.available;
  const shown = items ?? [];
  const n = items ? itemsLeft(todo, items, overlay).length : todo.count;
  return {
    heading: todo.name,
    state: ok ? leftWord(n, t) : t('ui.tile.unavailable'),
    items: [...shown.filter(item => !item.done), ...shown.filter(item => item.done)].map(item => ({
      uid: item.uid,
      summary: item.summary,
      done: isDone(todo, item, overlay),
      due: dueText(item.due, fmt, t),
    })),
    empty: shown.length
      ? null
      : t(items ? 'devices.todo.empty' : failed ? 'devices.todo.failed' : 'devices.todo.loading'),
    canCheck: ok && todo.canCheck,
    add: ok && todo.canAdd ? {label: t('devices.todo.addLabel'), button: t('devices.todo.add')} : null,
  };
}
