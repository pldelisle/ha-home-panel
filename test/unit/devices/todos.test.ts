// The to-do lists' rules (spec 31, B13): which lists are read with what they can do, what each tile says (the number left and the first item),
// and the sheet's items, due dates and add field, in English and French; a held status strikes an item at once.
import {describe, expect, test} from 'vitest';
import type {TodoItem} from '../../../src/core/api.ts';
import {
  dueText,
  isDone,
  itemsLeft,
  readTodos,
  todoIds,
  todoSheet,
  todoTile,
  type TodoInputs,
} from '../../../src/devices/todos.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const listOf = (more: Partial<TodoInputs> = {}): TodoInputs => ({
  id: 'todo.x',
  name: 'Groceries',
  areaId: null,
  available: true,
  count: 3,
  canAdd: true,
  canCheck: true,
  ...more,
});
const item = (uid: string, summary: string, done = false, due: string | null = null): TodoItem => ({
  uid,
  summary,
  done,
  due,
});
const ITEMS = [item('a', 'Milk'), item('b', 'Bread', true), item('c', 'Eggs', false, '2026-12-02')];

const {t: en, fmt: fmtEn} = depsOf(fullHouse, 'en');
const {t: fr, fmt: fmtFr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the two lists, with no area, the number left from their state and what they can do', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const todos = readTodos(fullHouse, store.config, store.names);
    expect(todos.map(l => [l.id, l.name, l.areaId, l.available, l.count, l.canAdd, l.canCheck])).toEqual([
      ['todo.shopping_list', 'Shopping list', null, true, 3, true, true],
      ['todo.chores', 'Chores', null, true, 2, true, true],
    ]);
    expect(todoIds(todos)).toEqual(['todo.shopping_list', 'todo.chores']);
  });

  test('a list that is unavailable or unknown has no count; one without the feature bits can neither add nor check', () => {
    const hass = fakeHass({
      states: {
        'todo.a': entity('todo.a', 'unavailable', {friendly_name: 'A', supported_features: 1}),
        'todo.b': entity('todo.b', 'unknown', {friendly_name: 'B'}),
      },
    });
    const store = storeOf(hass, {});
    expect(
      readTodos(hass, store.config, store.names).map(l => [l.id, l.available, l.count, l.canAdd, l.canCheck]),
    ).toEqual([
      ['todo.a', false, null, true, false],
      ['todo.b', false, null, false, false],
    ]);
  });
});

describe('the items left', () => {
  test('those not done, in the list’s order', () => {
    expect(itemsLeft(listOf(), ITEMS, none).map(i => i.uid)).toEqual(['a', 'c']);
  });

  test('a held status moves an item at once, either way', () => {
    const list = listOf();
    const checked = holding(deviceKeys.item(list.id, 'a'), 'completed');
    expect(isDone(list, ITEMS[0], checked)).toBe(true);
    expect(itemsLeft(list, ITEMS, checked).map(i => i.uid)).toEqual(['c']);
    const unchecked = holding(deviceKeys.item(list.id, 'b'), 'needs_action');
    expect(isDone(list, ITEMS[1], unchecked)).toBe(false);
    expect(itemsLeft(list, ITEMS, unchecked).map(i => i.uid)).toEqual(['a', 'b', 'c']);
    // another list’s item with the same uid is not held
    expect(isDone(listOf({id: 'todo.other'}), ITEMS[0], checked)).toBe(false);
  });
});

describe('a tile', () => {
  test('the number left and the first item; a tap opens the list', () => {
    const model = todoTile(listOf(), ITEMS, none, en).model;
    expect([model.kind, model.name, model.state, model.line, model.acts, model.hint]).toEqual([
      'To-do',
      'Groceries',
      '2 left',
      'Milk',
      true,
      'Opens the list',
    ]);
    const french = todoTile(listOf(), ITEMS, none, fr).model;
    expect([french.kind, french.state, french.hint]).toEqual(['À faire', '2 à faire', 'Ouvre la liste']);
  });

  test('one item left: the same words in French; the first is the first still open, so a checked first item is passed over at once', () => {
    const list = listOf();
    const held = holding(deviceKeys.item(list.id, 'a'), 'completed');
    const model = todoTile(list, ITEMS, held, fr).model;
    expect([model.state, model.line]).toEqual(['1 à faire', 'Eggs']);
  });

  test('nothing left says so, with no first item', () => {
    const model = todoTile(listOf(), [item('a', 'Milk', true)], none, en).model;
    expect([model.state, model.line]).toEqual(['Nothing left', undefined]);
    expect(todoTile(listOf(), [], none, fr).model.state).toBe('Rien à faire');
  });

  test('before the items arrive, the entity’s own count and no first item; with no count, Unavailable', () => {
    const waiting = todoTile(listOf({count: 3}), undefined, none, en).model;
    expect([waiting.state, waiting.line]).toEqual(['3 left', undefined]);
    expect(todoTile(listOf({count: 0}), undefined, none, en).model.state).toBe('Nothing left');
    expect(todoTile(listOf({count: null}), undefined, none, en).model.state).toBe('Unavailable');
  });

  test('an unreachable list refuses the tap', () => {
    const model = todoTile(listOf({available: false, count: null}), undefined, none, en).model;
    expect([model.acts, model.unavailable]).toEqual([false, true]);
  });

  test('a tile is the list’s own: its id and a check icon', () => {
    const tile = todoTile(listOf(), ITEMS, none, en);
    expect([tile.id, tile.model.icon, tile.model.tone]).toEqual(['todo.x', 'check', 'neutral']);
  });
});

describe('a due date', () => {
  test.each([
    [null, null, null],
    ['', null, null],
    ['2026-12-02', 'Due Dec 2', 'Échéance : 2 déc.'],
    ['2026-12-02T15:00:00-05:00', 'Due Dec 2, 3:00 pm', 'Échéance : 2 déc., 15 h'],
    ['not a date', null, null],
  ])('%s', (due, english, french) => {
    expect(dueText(due, fmtEn, en)).toBe(english);
    expect(dueText(due, fmtFr, fr)).toBe(french);
  });
});

describe('the sheet', () => {
  test('the open items first, then the done ones, each with its due date; Add and a check are offered', () => {
    const sheet = todoSheet(listOf(), ITEMS, none, en, fmtEn);
    expect([sheet.heading, sheet.state, sheet.empty, sheet.canCheck]).toEqual(['Groceries', '2 left', null, true]);
    expect(sheet.items).toEqual([
      {uid: 'a', summary: 'Milk', done: false, due: null},
      {uid: 'c', summary: 'Eggs', done: false, due: 'Due Dec 2'},
      {uid: 'b', summary: 'Bread', done: true, due: null},
    ]);
    expect(sheet.add).toEqual({label: 'Add an item', button: 'Add'});
    expect(todoSheet(listOf(), ITEMS, none, fr, fmtFr).add).toEqual({label: 'Ajouter un élément', button: 'Ajouter'});
  });

  test('a checked item is struck at once and stays where it was until the list reports it; the count follows', () => {
    const list = listOf();
    const held = holding(deviceKeys.item(list.id, 'a'), 'completed');
    const sheet = todoSheet(list, ITEMS, held, en, fmtEn);
    expect(sheet.items.map(i => [i.uid, i.done])).toEqual([
      ['a', true],
      ['c', false],
      ['b', true],
    ]);
    expect(sheet.state).toBe('1 left');
  });

  test('every item done says Nothing left', () => {
    expect(todoSheet(listOf(), [item('a', 'Milk', true)], none, en, fmtEn).state).toBe('Nothing left');
  });

  test('a list with no item says so; before its items arrive it says it is loading', () => {
    expect(todoSheet(listOf({count: 0}), [], none, en, fmtEn).empty).toBe('Nothing on this list yet');
    expect(todoSheet(listOf({count: 0}), [], none, fr, fmtFr).empty).toBe('Rien dans cette liste pour l’instant');
    const loading = todoSheet(listOf({count: 2}), undefined, none, en, fmtEn);
    expect([loading.empty, loading.items, loading.state]).toEqual(['Loading the list…', [], '2 left']);
    expect(todoSheet(listOf({count: null}), undefined, none, en, fmtEn).state).toBe('Unavailable');
  });

  test('a list whose subscription failed says it could not load, in both languages; items that came win', () => {
    expect(todoSheet(listOf(), undefined, none, en, fmtEn, true).empty).toBe('Couldn’t load the list');
    expect(todoSheet(listOf(), undefined, none, fr, fmtFr, true).empty).toBe('Impossible de charger la liste');
    expect(todoSheet(listOf(), ITEMS, none, en, fmtEn, true).empty).toBeNull();
  });

  test('only what the list supports: no create, no field; no update, no check; unreachable, neither', () => {
    const readOnly = todoSheet(listOf({canAdd: false, canCheck: false}), ITEMS, none, en, fmtEn);
    expect([readOnly.add, readOnly.canCheck]).toEqual([null, false]);
    const gone = todoSheet(listOf({available: false}), ITEMS, none, en, fmtEn);
    expect([gone.state, gone.add, gone.canCheck]).toEqual(['Unavailable', null, false]);
  });
});
