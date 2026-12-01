// The Devices pane's list (spec 31, B16): the groups by room, then by kind, with a last one for the devices with no area; and the three tiles it draws one entity at a time.
import {describe, expect, test} from 'vitest';
import type {BatteryInputs} from '../../../src/devices/batteries.ts';
import type {CalendarInputs} from '../../../src/devices/calendars.ts';
import {batteryEntry, calendarEntry, only, overview, todoEntry} from '../../../src/devices/overview.ts';
import type {TodoInputs} from '../../../src/devices/todos.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entityKinds} from '../../../src/providers/entity-kinds.ts';
import {registriesOf} from '../../../src/core/registry.ts';
import {fakeHass} from '../fake-hass.ts';
import * as full from '../../houses/full.mjs';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');
const held = <T>(_key: string, current: T): T => current;
const compare = new Intl.Collator('en').compare;
const name = (id: string) => ({office: 'Office', kitchen: 'Kitchen', attic: 'attic', garage: 'Garage'})[id] ?? id;

describe('the groups', () => {
  test('the rooms by name, the kinds in the order of the spec’s table, and the devices with no room last', () => {
    const counted = [
      {id: 'timer.t', kind: 'timer', areaId: 'office'},
      {id: 'switch.plug', kind: 'switch', areaId: null},
      {id: 'lock.door', kind: 'lock', areaId: 'kitchen'},
      {id: 'vacuum.v', kind: 'vacuum', areaId: 'office'},
      {id: 'switch.lamp', kind: 'switch', areaId: 'office'},
      {id: 'switch.lamp2', kind: 'switch', areaId: 'office'},
      {id: 'todo.list', kind: 'todo', areaId: null},
      {id: 'fan.attic', kind: 'fan', areaId: 'attic'},
    ] as const;
    expect(overview(counted, name, 'No room', compare)).toEqual([
      {areaId: 'attic', name: 'attic', kinds: [{kind: 'fan', ids: ['fan.attic']}]},
      {areaId: 'kitchen', name: 'Kitchen', kinds: [{kind: 'lock', ids: ['lock.door']}]},
      {
        areaId: 'office',
        name: 'Office',
        kinds: [
          {kind: 'switch', ids: ['switch.lamp', 'switch.lamp2']},
          {kind: 'vacuum', ids: ['vacuum.v']},
          {kind: 'timer', ids: ['timer.t']},
        ],
      },
      {
        areaId: null,
        name: 'No room',
        kinds: [
          {kind: 'switch', ids: ['switch.plug']},
          {kind: 'todo', ids: ['todo.list']},
        ],
      },
    ]);
  });

  test('two rooms of one name keep the order of their ids; a house with no device with no room has no such group', () => {
    const same = () => 'Garage';
    const counted = [
      {id: 'fan.b', kind: 'fan', areaId: 'b'},
      {id: 'fan.a', kind: 'fan', areaId: 'a'},
    ] as const;
    expect(overview(counted, same, 'No room', compare).map(group => group.areaId)).toEqual(['a', 'b']);
  });

  test('a house that counts nothing has no group', () => {
    expect(overview([], name, 'No room', compare)).toEqual([]);
  });

  test('the test house: every counted entity is in a group, and a hidden one is in none', () => {
    const house = fakeHass.fromHouse(full);
    const store = storeOf(house, FULL_CFG);
    const counted = Object.values(entityKinds(house.states, registriesOf(house), store.config)).flat();
    const ids = (config: typeof store.config) =>
      overview(
        Object.values(entityKinds(house.states, registriesOf(house), config)).flat(),
        id => store.names.name(id),
        'No room',
        compare,
      )
        .flatMap(group => group.kinds.flatMap(kind => kind.ids))
        .sort();
    expect(ids(store.config)).toEqual(counted.map(entity => entity.id).sort());
    const hidden = storeOf(house, {...FULL_CFG, devices: {hide: ['fan.*']}});
    expect(ids(hidden.config)).not.toContain('fan.bedroom_ceiling_fan');
    expect(ids(hidden.config)).toContain('vacuum.kitchen_vacuum');
  });
});

describe('only', () => {
  test('keeps the entries the group names, in the order they were read', () => {
    const list = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
    expect(only(list, ['c', 'a'])).toEqual([{id: 'a'}, {id: 'c'}]);
    expect(only(list, [])).toEqual([]);
  });
});

describe('the tiles drawn one entity at a time', () => {
  const calendar: CalendarInputs = {id: 'calendar.family', name: 'Family', available: true};
  const todo: TodoInputs = {
    id: 'todo.shopping',
    name: 'Shopping',
    areaId: null,
    available: true,
    count: 3,
    canAdd: true,
    canCheck: true,
  };
  const battery = (more: Partial<BatteryInputs> = {}): BatteryInputs => ({
    id: 'sensor.b',
    name: 'Door sensor',
    areaId: null,
    level: 54,
    low: false,
    available: true,
    ...more,
  });

  test('a calendar says its name and opens the agenda, in English and French', () => {
    expect(calendarEntry(calendar, en)).toEqual({
      kind: 'Calendar',
      name: 'Family',
      state: 'Agenda',
      tone: 'neutral',
      icon: 'cal',
      unavailable: false,
      acts: true,
      hint: 'Opens the agenda',
    });
    expect(calendarEntry(calendar, fr)).toMatchObject({kind: 'Calendrier', state: 'Agenda', hint: "Ouvre l'agenda"});
    expect(calendarEntry({...calendar, available: false}, en)).toMatchObject({unavailable: true, acts: false});
  });

  test('a list says how many items are left, as the entity counts them', () => {
    expect(todoEntry(todo, held, en)).toMatchObject({kind: 'To-do', name: 'Shopping', state: '3 left', acts: true});
    expect(todoEntry({...todo, count: 0}, held, en).state).toBe('Nothing left');
    expect(todoEntry(todo, held, fr).kind).toBe('À faire');
    expect(todoEntry({...todo, available: false}, held, en)).toMatchObject({unavailable: true, acts: false});
  });

  test.each([
    ['a battery that is fine', {}, '54%', 'neutral', false],
    ['a low battery', {level: 12, low: true}, '12%', 'warn', true],
    ['a battery that says only low', {level: null, low: true}, 'Low', 'warn', true],
    ['a battery that says only normal', {level: null}, 'Normal', 'neutral', false],
  ])('%s', (_name, more, state, tone, attention) => {
    const model = batteryEntry(battery(more), en);
    expect([model.kind, model.name, model.state, model.tone, model.active, model.attention, model.acts]).toEqual([
      'Battery',
      'Door sensor',
      state,
      tone,
      attention,
      attention,
      true,
    ]);
  });

  test('a battery that cannot be read says so, and a tap still opens the list; French says Pile', () => {
    expect(batteryEntry(battery({available: false}), en)).toMatchObject({state: 'Unavailable', unavailable: true});
    expect(batteryEntry(battery({level: 12, low: true}), fr)).toMatchObject({kind: 'Pile', state: '12 %'});
  });
});
