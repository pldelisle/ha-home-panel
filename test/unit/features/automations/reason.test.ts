// Why a check was false (spec 35, "The reason"): a table per kind of check, each with the fields its result records, without
// them (`unstated`, never a guess), aliased, a `not`, and an `or` of failing parts; and the condition found by its trace path.
// Pattern: table tests at the pure function (ADR 0005; Meszaros, xUnit Test Patterns), traces written inline in Home
// Assistant's shape.
// Must not: read the clock, mount an element, or hold a real name.
import {describe, expect, test} from 'vitest';
import type {AutomationConfig, Trace} from '../../../../src/core/ha.ts';
import {checkReason, conditionAt, type Reason} from '../../../../src/features/automations/reason.ts';

/** A trace with these results at these paths. */
const traceOf = (results: Record<string, Record<string, unknown>>, at = '2026-11-07T12:00:00Z'): Trace => ({
  trace: Object.fromEntries(Object.entries(results).map(([p, result]) => [p, [{timestamp: at, result}]])),
});
const one = (condition: unknown): AutomationConfig => ({conditions: [condition]});
const reason = (condition: unknown, results: Record<string, Record<string, unknown>>, at?: string): Reason =>
  checkReason(traceOf(results, at), 'condition/0', one(condition));

const STATE = {condition: 'state', entity_id: 'input_boolean.heating_away', state: 'off'};
const VALUE = {condition: 'numeric_state', entity_id: 'sensor.water_heater_temperature', below: 45};

describe('a state check', () => {
  test('reads what it found one level down, and the state wanted as a list', () => {
    expect(
      reason(STATE, {
        'condition/0': {result: false},
        'condition/0/entity_id/0': {result: false, state: 'on', wanted_state: 'off'},
      }),
    ).toEqual({kind: 'state', entity: 'input_boolean.heating_away', was: 'on', wanted: ['off']});
  });
  test('the first of several entities that failed; a number read as text; the config’s state when none is recorded', () => {
    const c = {condition: 'state', entity_id: ['sensor.a', 'sensor.b'], state: ['1', '2']};
    expect(
      reason(c, {
        'condition/0': {result: false},
        'condition/0/entity_id/0': {result: true, state: 1},
        'condition/0/entity_id/1': {result: false, state: 3},
      }),
    ).toEqual({kind: 'state', entity: 'sensor.b', was: '3', wanted: ['1', '2']});
  });
  test('without its fields, or with a state that is no text, it is unstated', () => {
    expect(reason(STATE, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
    expect(reason(STATE, {'condition/0': {result: false, state: null}})).toEqual({kind: 'unstated'});
    expect(reason(STATE, {})).toEqual({kind: 'unstated'});
    expect(reason({condition: 'state', state: 'on'}, {'condition/0': {result: false, state: 'off'}})).toEqual({
      kind: 'unstated',
    });
  });
  test('a `duration` and no `wanted_state`: the state was right but not held for the `for` of the check', () => {
    const held = (f: unknown) => ({...STATE, state: 'on', for: f});
    const found = {
      'condition/0': {result: false},
      'condition/0/entity_id/0': {result: false, state: 'on', duration: '2026-11-07T12:00:00+00:00'},
    };
    expect(reason(held('00:15:00'), found)).toEqual({
      kind: 'not_for_long',
      entity: 'input_boolean.heating_away',
      state: 'on',
      seconds: 900,
    });
    // the other ways Home Assistant writes a duration
    expect(reason(held({minutes: 5, seconds: 30}), found)).toMatchObject({seconds: 330});
    expect(reason(held('00:10'), found)).toMatchObject({seconds: 600});
    expect(reason(held(45), found)).toMatchObject({seconds: 45});
    expect(reason(held('45'), found)).toMatchObject({seconds: 45});
  });
  test('a `duration` with a `for` that cannot be read, or none: unstated, never the wrong reason', () => {
    const found = {
      'condition/0/entity_id/0': {result: false, state: 'on', duration: '2026-11-07T12:00:00+00:00'},
    };
    for (const f of [undefined, '{{ states("input_number.x") }}', '', 0, 'soon', {minutes: 'x'}, [], null])
      expect(reason({...STATE, for: f}, found)).toEqual({kind: 'unstated'});
  });
  test('a `wanted_state` wins: a state that really was wrong stays a state reason, `duration` or not', () => {
    expect(
      reason(
        {...STATE, for: '00:15:00'},
        {'condition/0/entity_id/0': {result: false, state: 'on', wanted_state: 'off', duration: 'x'}},
      ),
    ).toMatchObject({kind: 'state', was: 'on', wanted: ['off']});
  });
  test('an alias, a `not`, a zone or an integration’s own: the check’s own words', () => {
    const found = {'condition/0': {result: false, state: 'on'}};
    expect(reason({...STATE, alias: 'Only on school days'}, found)).toEqual({kind: 'unstated'});
    expect(reason({condition: 'not', conditions: [STATE]}, found)).toEqual({kind: 'unstated'});
    expect(reason({condition: 'zone', entity_id: 'person.a', zone: 'zone.home'}, found)).toEqual({kind: 'unstated'});
    expect(reason(null, found)).toEqual({kind: 'unstated'});
    expect(reason([STATE], found)).toEqual({kind: 'unstated'});
    expect(checkReason(traceOf(found), 'condition/0', null)).toEqual({kind: 'unstated'});
  });
});

describe('a value', () => {
  test('the value and the limit it recorded, else the config’s number', () => {
    expect(reason(VALUE, {'condition/0/entity_id/0': {result: false, state: 52.4, wanted_state_below: 45}})).toEqual({
      kind: 'value',
      entity: 'sensor.water_heater_temperature',
      attribute: null,
      was: 52.4,
      above: null,
      below: 45,
    });
    expect(
      reason(
        {...VALUE, above: 'input_number.low', attribute: 'current_temperature'},
        {'condition/0': {result: false, state: 50}},
      ),
    ).toMatchObject({attribute: 'current_temperature', above: null, below: 45});
  });
  test('no number, or no limit: unstated', () => {
    expect(reason(VALUE, {'condition/0': {result: false, state: 'unknown'}})).toEqual({kind: 'unstated'});
    expect(
      reason({condition: 'numeric_state', entity_id: 'sensor.a', below: 'input_number.b'}, {'condition/0': {state: 3}}),
    ).toEqual({kind: 'unstated'});
  });
});

describe('a trigger id and an `and`', () => {
  test('a trigger-id check names the ids it wanted, though it records only its result', () => {
    expect(reason({condition: 'trigger', id: 'home'}, {'condition/0': {result: false}})).toEqual({
      kind: 'trigger',
      ids: ['home'],
    });
    expect(reason({condition: 'trigger', id: ['a', 'b']}, {})).toEqual({kind: 'trigger', ids: ['a', 'b']});
  });
  test('no id, or an alias: the check’s own words', () => {
    expect(reason({condition: 'trigger'}, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
    expect(reason({condition: 'trigger', id: 'home', alias: 'Came home'}, {})).toEqual({kind: 'unstated'});
  });
  test('an `and` is the reason of its first failing part, and an unexplained part is named by its own path', () => {
    const and = {condition: 'and', conditions: [{condition: 'trigger', id: 'x'}, STATE, {condition: 'zone'}]};
    expect(
      reason(and, {
        'condition/0': {result: false},
        'condition/0/conditions/0': {result: true},
        'condition/0/conditions/1': {result: false},
        'condition/0/conditions/1/entity_id/0': {result: false, state: 'on', wanted_state: 'off'},
      }),
    ).toEqual({kind: 'state', entity: 'input_boolean.heating_away', was: 'on', wanted: ['off']});
    expect(reason(and, {'condition/0/conditions/2': {result: false}})).toEqual({
      kind: 'unstated',
      at: 'condition/0/conditions/2',
    });
    expect(reason(and, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
  });
  test('an `or` holding an `and`: the part is the `and`’s failing leaf, in one `none_of`', () => {
    const or = {
      condition: 'or',
      conditions: [
        {condition: 'trigger', id: 'home'},
        {condition: 'and', conditions: [STATE, {condition: 'zone'}]},
      ],
    };
    expect(
      reason(or, {
        'condition/0': {result: false},
        'condition/0/conditions/0': {result: false},
        'condition/0/conditions/1': {result: false},
        'condition/0/conditions/1/conditions/0': {result: false},
        'condition/0/conditions/1/conditions/0/entity_id/0': {result: false, state: 'on', wanted_state: 'off'},
      }),
    ).toEqual({
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['home']},
        {kind: 'state', entity: 'input_boolean.heating_away', was: 'on', wanted: ['off']},
      ],
    });
  });
});

describe('a time window and a weekday', () => {
  const TIME = {condition: 'time', after: '07:00:00', before: '09:00:00', weekday: ['mon', 'fri']};
  test('the weekday first, the larger miss', () => {
    expect(reason(TIME, {'condition/0': {result: false, now_time: '06:00:00', now_weekday: 'sat'}})).toEqual({
      kind: 'weekday',
      was: 'sat',
    });
  });
  test('the bound that was missed, too early or too late', () => {
    expect(reason(TIME, {'condition/0': {result: false, now_time: '6:39:00.5', now_weekday: 'mon'}})).toEqual({
      kind: 'time',
      was: '6:39:00.5',
      after: '07:00:00',
      before: null,
    });
    expect(reason({condition: 'time', before: '09:00'}, {'condition/0': {now_time: '21:15:00'}})).toEqual({
      kind: 'time',
      was: '21:15:00',
      after: null,
      before: '09:00',
    });
  });
  test('no time, a time that is no clock, or a time inside the window: unstated', () => {
    expect(reason(TIME, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
    expect(reason(TIME, {'condition/0': {now_time: 'soon'}})).toEqual({kind: 'unstated'});
    expect(reason(TIME, {'condition/0': {now_time: '08:00:00', now_weekday: 'fri'}})).toEqual({kind: 'unstated'});
    expect(reason({condition: 'time', after: 'input_datetime.x'}, {'condition/0': {now_time: '08:00:00'}})).toEqual({
      kind: 'unstated',
    });
  });
});

describe('the sun', () => {
  test('one bound: the one it wanted', () => {
    expect(reason({condition: 'sun', after: 'sunset'}, {'condition/0': {result: false}})).toEqual({
      kind: 'sun',
      wantedAfter: 'sunset',
      wantedBefore: null,
    });
    expect(reason({condition: 'sun', before: 'sunrise'}, {'condition/0': {result: false}})).toEqual({
      kind: 'sun',
      wantedAfter: null,
      wantedBefore: 'sunrise',
    });
  });
  test('both bounds: the step’s time against the times it wanted', () => {
    const c = {condition: 'sun', after: 'sunrise', before: 'sunset'};
    const wanted = {wanted_time_after: '2026-11-07T11:50:00Z', wanted_time_before: '2026-11-07T21:50:00Z'};
    expect(reason(c, {'condition/0': {result: false, ...wanted}}, '2026-11-07T10:00:00Z')).toMatchObject({
      wantedAfter: 'sunrise',
      wantedBefore: null,
    });
    expect(reason(c, {'condition/0': {result: false, ...wanted}}, '2026-11-07T23:00:00Z')).toMatchObject({
      wantedAfter: null,
      wantedBefore: 'sunset',
    });
    expect(reason(c, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
    expect(reason({condition: 'sun', after: 'noon'}, {'condition/0': {result: false}})).toEqual({kind: 'unstated'});
  });
});

describe('a template and an “any of”', () => {
  test('a template, as a bare string or a condition', () => {
    expect(reason('{{ x }}', {'condition/0': {result: false}})).toEqual({kind: 'template'});
    expect(reason({condition: 'template', value_template: '{{ x }}'}, {})).toEqual({kind: 'template'});
  });
  test('an `or` whose every part failed names each, a part the trace does not explain by its path', () => {
    const c = {condition: 'or', conditions: [STATE, '{{ x }}', {condition: 'device'}]};
    expect(
      reason(c, {
        'condition/0/conditions/0/entity_id/0': {result: false, state: 'on'},
        'condition/0/conditions/0': {result: false},
        'condition/0/conditions/1': {result: false},
        'condition/0/conditions/2': {result: false},
      }),
    ).toEqual({
      kind: 'none_of',
      parts: [
        {kind: 'state', entity: 'input_boolean.heating_away', was: 'on', wanted: ['off']},
        {kind: 'template'},
        {kind: 'unstated', at: 'condition/0/conditions/2'},
      ],
    });
  });
  test('an `or` with a part that passed, or of one part: unstated', () => {
    const c = {condition: 'or', conditions: [STATE, '{{ x }}']};
    expect(
      reason(c, {'condition/0/conditions/0': {result: false}, 'condition/0/conditions/1': {result: true}}),
    ).toEqual({
      kind: 'unstated',
    });
    expect(reason({condition: 'or', conditions: [STATE]}, {})).toEqual({kind: 'unstated'});
  });
});

describe('a check found by its trace path', () => {
  const config: AutomationConfig = {
    condition: [{condition: 'and', conditions: ['{{ a }}', '{{ b }}']}],
    action: [
      {if: [], then: [{condition: 'state'}]},
      {repeat: {sequence: ['skip', {condition: 'time'}]}},
      {choose: [{sequence: [{condition: 'sun'}]}]},
    ],
  };
  test.each([
    ['condition/0/conditions/1', '{{ b }}'],
    ['action/0/then/0', {condition: 'state'}],
    ['action/1/repeat/sequence/1', {condition: 'time'}],
    ['action/2/choose/0/sequence/0', {condition: 'sun'}],
    ['action/1/repeat/sequence/0/x', undefined],
    ['action/9/then/0', undefined],
    ['trigger/0', undefined],
  ])('%s', (path, found) => expect(conditionAt(config, path)).toEqual(found));
});
