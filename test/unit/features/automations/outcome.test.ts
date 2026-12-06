// How a run ended, parsed once (spec 35, ADR 0061): every run of the trace fixtures to its outcome, a bare row for each
// `script_execution` Home Assistant writes, the failing check against the flow's nodes, the run a skipped one overlapped, and
// the guard that no fixture parses to `unknown` (a new recording the parser does not understand breaks CI).
// Pattern: example tests at the pure function over recorded shapes (ADR 0005; Meszaros, xUnit Test Patterns).
// Must not: read the clock, mount an element, or hold a real name (the made-up and the anonymised recorded traces only).
import {readdirSync, readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import type {AutomationConfig, Trace, TraceSummary} from '../../../../src/core/ha.ts';
import {
  actionSteps,
  conditionNodes,
  didNotRun,
  failingCheck,
  outcomeKind,
  runOutcome,
  type Outcome,
} from '../../../../src/features/automations/outcome.ts';

interface Fixture {
  config: AutomationConfig;
  list: TraceSummary[];
  traces: Record<string, Trace>;
}
const folder = new URL('../../fixtures/traces/', import.meta.url);
const FIXTURES = readdirSync(folder)
  .filter(f => f.endsWith('.json'))
  .map(f => [f, JSON.parse(readFileSync(new URL(f, folder), 'utf8')) as Fixture] as const);
const RUNS = FIXTURES.flatMap(([f, d]) => d.list.map(s => [`${f} ${s.run_id}`, d, s] as const));
const ms = (iso: string) => Date.parse(iso);

const EXPECTED: Record<string, Outcome> = {
  'away_end.json run_002': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['home']},
        {kind: 'state', entity: 'input_boolean.heating_away', was: 'off', wanted: ['on']},
      ],
    },
  },
  'away_end.json run_003': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['home']},
        {kind: 'state', entity: 'input_boolean.heating_away', was: 'off', wanted: ['on']},
      ],
    },
  },
  // the any-of above the `and` that holds the zone's check wins over that one leaf (#973)
  'away_start.json run_009': {
    kind: 'stopped',
    check: 'condition/1',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['scene']},
        {kind: 'state', entity: 'zone.home', was: '1', wanted: ['0']},
      ],
    },
  },
  'away_start.json run_001': {
    kind: 'stopped',
    check: 'condition/1',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['scene']},
        {kind: 'state', entity: 'zone.home', was: '1', wanted: ['0']},
      ],
    },
  },
  'away_start.json run_006': {
    kind: 'stopped',
    check: 'condition/1',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['scene']},
        {kind: 'state', entity: 'zone.home', was: '1', wanted: ['0']},
      ],
    },
  },
  // the zone held its wanted state, but not for the `for` of the check: Home Assistant recorded `duration`, not
  // `wanted_state`, so the reason is "not yet for 15 min" (#972)
  'away_start.json run_007': {
    kind: 'stopped',
    check: 'condition/1',
    reason: {
      kind: 'none_of',
      parts: [
        {kind: 'trigger', ids: ['scene']},
        {kind: 'not_for_long', entity: 'zone.home', state: '0', seconds: 900},
      ],
    },
  },
  // `steps` counts the steps the graph counts, "4 steps ran": the `if`s' own records and their checks' are not steps (#974)
  'away_start.json run_005': {kind: 'ran', steps: 4, seconds: 61.523},
  'away_start.json run_004': {kind: 'skipped', why: 'already_running', since: ms('2026-12-04T21:45:19.054685+00:00')},
  'door_light_halted.json run_109': {
    kind: 'halted',
    step: 'action/1',
    reason: {kind: 'state', entity: 'binary_sensor.front_door', was: 'off', wanted: ['on']},
    steps: 1,
  },
  'entrance_light_until_closed.json run_004': {
    kind: 'running',
    at: 'action/1',
    since: ms('2026-11-07T18:47:31.552190+00:00'),
  },
  'heating_evening.json run_002': {kind: 'ran', steps: 1, seconds: 0.209},
  'heating_evening.json run_003': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {kind: 'state', entity: 'input_boolean.heating_away', was: 'on', wanted: ['off']},
  },
  'heating_morning.json run_005': expect.objectContaining({kind: 'ran'}) as Outcome,
  'heating_office_fan_off.json run_008': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {kind: 'state', entity: 'input_boolean.heating_office_fan_active', was: 'off', wanted: ['on']},
  },
  'lights_night_hold_brightness.json run_010': {kind: 'stopped', check: 'condition/0', reason: {kind: 'template'}},
  'lights_off_at_sunrise.json run_001': expect.objectContaining({kind: 'ran', steps: 1}) as Outcome,
  'morning_blinds.json run_102': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {kind: 'time', was: '06:39:00.123456', after: '07:00:00', before: null},
  },
  'morning_blinds.json run_103': {kind: 'stopped', check: 'condition/0', reason: {kind: 'weekday', was: 'sat'}},
  'office_light_blink.json run_006': expect.objectContaining({kind: 'ran'}) as Outcome,
  'porch_light_after_dark.json run_104': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {kind: 'sun', wantedAfter: 'sunset', wantedBefore: null},
  },
  'purifier_night_speed.json run_007': {
    kind: 'failed',
    step: 'action/0',
    message: 'Entity fan.office_purifier is unavailable',
  },
  'water_heater_boost.json run_101': {
    kind: 'stopped',
    check: 'condition/0',
    reason: {
      kind: 'value',
      entity: 'sensor.water_heater_temperature',
      attribute: null,
      was: 52.4,
      above: null,
      below: 45,
    },
  },
};

describe('every run of the trace fixtures', () => {
  test('each run has its expected outcome', () => expect(RUNS.map(([n]) => n)).toEqual(Object.keys(EXPECTED)));
  test.each(RUNS)('%s', (name, d, summary) => {
    expect(runOutcome(summary, d.traces[summary.run_id], d.config, d.list)).toEqual(EXPECTED[name]);
  });
  // spec 35, user story 47: a recording the parser does not understand fails here, not silently on the wall
  test('no run parses to unknown, with or without its trace', () => {
    const unknown = RUNS.filter(
      ([, d, s]) =>
        runOutcome(s, d.traces[s.run_id] ?? null, d.config, d.list).kind === 'unknown' || outcomeKind(s) === 'unknown',
    ).map(([n]) => n);
    expect(unknown).toEqual([]);
  });
});

const row = (over: Partial<TraceSummary>): TraceSummary => ({
  item_id: 'item',
  run_id: 'run',
  state: 'stopped',
  timestamp: {start: '2026-11-07T12:00:00Z', finish: '2026-11-07T12:00:02Z'},
  ...over,
});

describe('a bare row, for each way Home Assistant writes the end of a run', () => {
  test.each([
    ['finished', {kind: 'ran', steps: 0, seconds: 2}],
    ['failed_conditions', {kind: 'stopped', check: 'condition/0', reason: {kind: 'unstated'}}],
    ['failed_single', {kind: 'skipped', why: 'already_running', since: null}],
    ['failed_max_runs', {kind: 'skipped', why: 'max_runs', since: null}],
    ['error', {kind: 'failed', step: 'condition/0', message: null}],
    ['aborted', {kind: 'ended', how: 'aborted', steps: 0}],
    ['cancelled', {kind: 'ended', how: 'cancelled', steps: 0}],
    ['something_new', {kind: 'unknown', execution: 'something_new'}],
    [undefined, {kind: 'unknown', execution: 'undefined'}],
  ])('%s', (execution, outcome) => {
    expect(runOutcome(row({script_execution: execution, last_step: 'condition/0'}), null, null)).toEqual(outcome);
  });
  test('a running row waits at its last step, since its start', () => {
    expect(runOutcome(row({state: 'running', script_execution: 'running'}), null, null)).toEqual({
      kind: 'running',
      at: null,
      since: ms('2026-11-07T12:00:00Z'),
    });
    expect(runOutcome(row({state: 'running'}), {last_step: 'action/2'}, null)).toMatchObject({at: 'action/2'});
  });
  test('a finished row with no finish has no duration; an error takes the trace’s message and step', () => {
    expect(runOutcome(row({script_execution: 'finished', timestamp: {start: 'x'}}), null, null)).toMatchObject({
      seconds: null,
    });
    expect(
      runOutcome(row({script_execution: 'error'}), {error: 'Lost', last_step: 'action/3', trace: {}}, null),
    ).toEqual({kind: 'failed', step: 'action/3', message: 'Lost'});
    expect(runOutcome(row({script_execution: 'error'}), null, null)).toEqual({
      kind: 'failed',
      step: null,
      message: null,
    });
  });
  test('a stopped row with a trace but no failed check keeps the row’s step, and the trace’s own config serves', () => {
    expect(runOutcome(row({script_execution: 'failed_conditions'}), {trace: {}}, null)).toEqual({
      kind: 'stopped',
      check: '',
      reason: {kind: 'unstated'},
    });
    const config = {conditions: [{condition: 'state', entity_id: 'light.a', state: 'on'}]};
    const trace: Trace = {
      config,
      trace: {'condition/0': [{result: {result: false, state: 'off', wanted_state: 'on'}}]},
    };
    expect(runOutcome(row({script_execution: 'failed_conditions'}), trace, null)).toMatchObject({
      reason: {kind: 'state', was: 'off'},
    });
  });
  test('a failing part of an `and` is the check itself; only an `or` whose every part failed is named whole', () => {
    const config = {
      conditions: [
        {condition: 'and', conditions: ['{{ a }}', '{{ b }}']},
        {condition: 'or', alias: 'Either', conditions: ['{{ c }}', '{{ d }}']},
      ],
    };
    const failing = (path: string): Trace => ({trace: {[path]: [{result: {result: false}}]}});
    expect(
      runOutcome(row({script_execution: 'failed_conditions'}), failing('condition/0/conditions/1'), config),
    ).toEqual({
      kind: 'stopped',
      check: 'condition/0/conditions/1',
      reason: {kind: 'template'},
    });
    // an aliased `or` is one node of the flow: the check is the block, quoted by its alias
    const aliased: Trace = {
      trace: {
        'condition/1': [{result: {result: false}}],
        'condition/1/conditions/0': [{result: {result: false}}],
        'condition/1/conditions/1': [{result: {result: false}}],
      },
    };
    expect(runOutcome(row({script_execution: 'failed_conditions'}), aliased, config)).toEqual({
      kind: 'stopped',
      check: 'condition/1',
      reason: {kind: 'unstated'},
    });
    expect(
      runOutcome(row({script_execution: 'failed_conditions'}), failing('condition/2/conditions/0'), null),
    ).toMatchObject({
      check: 'condition/2/conditions/0',
      reason: {kind: 'unstated'},
    });
  });
  test('any ancestor `or` that was false wins over a leaf below an `and`, the outermost of several', () => {
    const state = (n: string) => ({condition: 'state', entity_id: `input_boolean.${n}`, state: 'on'});
    const config: AutomationConfig = {
      conditions: [
        {
          condition: 'or',
          conditions: [
            {condition: 'trigger', id: 'door'},
            {condition: 'and', conditions: [state('a'), {condition: 'or', conditions: [state('b'), state('c')]}]},
          ],
        },
      ],
    };
    const lost = (n: number) => ({result: false, state: 'off', wanted_state: 'on', n});
    const trace: Trace = {
      trace: {
        'condition/0': [{timestamp: '2026-11-07T12:00:01Z', result: {result: false}}],
        'condition/0/conditions/0': [{timestamp: '2026-11-07T12:00:01Z', result: {result: false}}],
        'condition/0/conditions/1': [{timestamp: '2026-11-07T12:00:02Z', result: {result: false}}],
        'condition/0/conditions/1/conditions/0': [{timestamp: '2026-11-07T12:00:02Z', result: {result: false}}],
        'condition/0/conditions/1/conditions/0/entity_id/0': [{timestamp: '2026-11-07T12:00:02Z', result: lost(1)}],
      },
    };
    expect(runOutcome(row({script_execution: 'failed_conditions'}), trace, config)).toMatchObject({
      kind: 'stopped',
      check: 'condition/0',
      reason: {
        kind: 'none_of',
        parts: [
          {kind: 'trigger', ids: ['door']},
          {kind: 'state', entity: 'input_boolean.a', was: 'off', wanted: ['on']},
        ],
      },
    });
    // an `and` whose failing leaf is inside an `or` that was not false (it passed) keeps the leaf: here the `or` is true
    const passing: Trace = {
      trace: {
        'condition/0': [{result: {result: true}}],
        'condition/0/conditions/1': [{result: {result: false}}],
        'condition/0/conditions/1/conditions/0': [{result: {result: false}}],
      },
    };
    expect(runOutcome(row({script_execution: 'failed_conditions'}), passing, config)).toMatchObject({
      check: 'condition/0/conditions/1/conditions/0',
    });
    // an `or` recorded false with one part's record missing cannot name every part: the leaf keeps its own reason
    const partial: Trace = {
      trace: {
        'condition/0': [{result: {result: false}}],
        'condition/0/conditions/1': [{result: {result: false}}],
        'condition/0/conditions/1/conditions/0': [{result: {result: false}}],
        'condition/0/conditions/1/conditions/0/entity_id/0': [{result: lost(1)}],
      },
    };
    expect(runOutcome(row({script_execution: 'failed_conditions'}), partial, config)).toMatchObject({
      check: 'condition/0/conditions/1/conditions/0',
      reason: {kind: 'state', entity: 'input_boolean.a', was: 'off', wanted: ['on']},
    });
  });
  test('an aborted run whose last step is not a false check among the actions ended', () => {
    const trace: Trace = {last_step: 'action/0', trace: {'action/0': [{error: 'Lost'}]}};
    expect(runOutcome(row({script_execution: 'aborted'}), trace, null)).toEqual({
      kind: 'ended',
      how: 'aborted',
      steps: 1,
    });
  });
  test('the kinds a list of what did not run holds', () => {
    const kinds = (['ran', 'stopped', 'halted', 'skipped', 'failed', 'ended', 'running', 'unknown'] as const).filter(
      k => didNotRun({kind: k} as Outcome),
    );
    expect(kinds).toEqual(['stopped', 'halted', 'skipped', 'failed']);
  });
});

describe('the steps a run took', () => {
  const ok = {result: {params: {}}};
  test('a container, a check and an entity’s record under a check are no step; a repeat’s body steps are', () => {
    const config: AutomationConfig = {
      actions: [
        {if: [{condition: 'state', entity_id: 'light.a', state: 'on'}], then: [{delay: 1}]},
        {choose: [{conditions: '{{ x }}', sequence: [{delay: 1}]}]},
        {condition: 'state', entity_id: 'light.a', state: 'on'},
        {repeat: {while: [{condition: 'state', entity_id: 'light.a', state: 'on'}], sequence: [{delay: 1}]}},
      ],
    };
    const trace: Trace = {
      trace: {
        'action/0': [{result: {choice: 'then'}}],
        'action/0/if': [{result: {result: true}}],
        'action/0/if/condition/0': [{result: {result: true}}],
        'action/0/if/condition/0/entity_id/0': [{result: {result: true}}],
        'action/0/then/0': [ok],
        'action/1': [{}],
        'action/1/choose/0': [{result: {result: true}}],
        'action/1/choose/0/conditions/0': [{result: {result: true}}],
        'action/1/choose/0/sequence/0': [ok],
        'action/2': [{result: {result: true}}],
        'action/2/entity_id/0': [{result: {result: true}}],
        'action/3': [{}],
        'action/3/repeat/while/0': [{result: {result: true}}],
        'action/3/repeat/sequence/0': [ok, ok, ok],
      },
    };
    expect(actionSteps(trace, config)).toEqual([
      'action/0/then/0',
      'action/1/choose/0/sequence/0',
      'action/2',
      'action/3',
      'action/3/repeat/sequence/0',
    ]);
    // without the config, a container is known by its `choice` or by the paths under it
    expect(actionSteps(trace)).toEqual(actionSteps(trace, config));
    expect(actionSteps(null)).toEqual([]);
  });
  test('a `sequence` block and a `parallel` hold steps and are none themselves, as the flow draws them', () => {
    const config: AutomationConfig = {
      actions: [{sequence: [{delay: 1}, {delay: 2}]}, {parallel: [{sequence: [{delay: 1}]}, {delay: 2}]}],
    };
    const trace: Trace = {
      trace: {
        'action/0': [{}],
        'action/0/sequence/0': [ok],
        'action/0/sequence/1': [ok],
        'action/1': [{}],
        'action/1/parallel/0/sequence/0': [ok],
        'action/1/parallel/1/sequence/0': [ok],
      },
    };
    const steps = [
      'action/0/sequence/0',
      'action/0/sequence/1',
      'action/1/parallel/0/sequence/0',
      'action/1/parallel/1/sequence/0',
    ];
    expect(actionSteps(trace, config)).toEqual(steps);
    expect(actionSteps(trace)).toEqual(steps);
  });
  test('a run halted after an `if` counts the steps before its check, and not the `if`’s records', () => {
    const config: AutomationConfig = {
      actions: [
        {if: [{condition: 'state', entity_id: 'light.a', state: 'on'}], then: [{delay: 1}]},
        {condition: 'state', entity_id: 'light.b', state: 'on'},
      ],
    };
    const trace: Trace = {
      last_step: 'action/1',
      trace: {
        'action/0': [{result: {choice: 'then'}}],
        'action/0/if': [{result: {result: true}}],
        'action/0/if/condition/0': [{result: {result: true}}],
        'action/0/then/0': [ok],
        'action/1': [{result: {result: false, state: 'off', wanted_state: 'on'}}],
        'action/1/entity_id/0': [{result: {result: false, state: 'off', wanted_state: 'on'}}],
      },
    };
    expect(runOutcome(row({script_execution: 'aborted'}), trace, config)).toMatchObject({kind: 'halted', steps: 1});
    expect(runOutcome(row({script_execution: 'cancelled'}), trace, config)).toMatchObject({kind: 'ended', steps: 2});
  });
});

describe('the run a skipped one overlapped', () => {
  const at = (h: number, m: number) => `2026-11-07T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;
  const skipped = row({run_id: 's', script_execution: 'failed_single', timestamp: {start: at(18, 0)}});
  test('the latest of the same automation that started before and had not finished', () => {
    const list = [
      row({run_id: 'a', timestamp: {start: at(17, 0), finish: at(17, 5)}}),
      row({run_id: 'b', timestamp: {start: at(17, 50), finish: at(18, 2)}}),
      row({run_id: 'c', state: 'running', timestamp: {start: at(17, 58)}}),
      row({run_id: 'd', item_id: 'other', state: 'running', timestamp: {start: at(17, 59)}}),
      row({run_id: 'e', timestamp: {start: at(18, 1)}}),
      skipped,
    ];
    expect(runOutcome(skipped, null, null, list)).toMatchObject({since: ms(at(17, 58))});
  });
  test('none stored: null', () => {
    expect(runOutcome(skipped, null, null, [skipped])).toMatchObject({since: null});
  });
});

describe('the failing check', () => {
  const at = (s: number) => `2026-11-07T12:00:0${s}Z`;
  test('the flow’s nodes: an aliased or one-part block is one node, an `or` of several keeps its gate', () => {
    expect([
      ...conditionNodes({
        conditions: [
          {condition: 'or', conditions: [{condition: 'state'}, '{{ x }}']},
          {condition: 'and', alias: 'Both', conditions: [{condition: 'state'}, '{{ y }}']},
          {condition: 'and', conditions: [{condition: 'state'}, '{{ z }}']},
          {condition: 'and', conditions: [{condition: 'state'}]},
        ],
      }),
    ]).toEqual([
      'condition/0',
      'condition/0/conditions/0',
      'condition/0/conditions/1',
      'condition/1',
      'condition/2/conditions/0',
      'condition/2/conditions/1',
      'condition/3',
    ]);
    expect([...conditionNodes({condition: '{{ a }}'})]).toEqual(['condition/0']);
  });
  test('the latest to fail with none under it, then the deepest; an entity’s own record is not a check', () => {
    const trace: Trace = {
      trace: {
        'condition/0': [{timestamp: at(1), result: {result: false}}],
        'condition/0/entity_id/0': [{timestamp: at(2), result: {result: false}}],
        'condition/1': [{timestamp: at(3), result: {result: false}}],
        'condition/1/conditions/0': [{timestamp: at(3), result: {result: false}}],
        'condition/2': [{result: {result: true}}],
      },
    };
    expect(failingCheck(trace)).toBe('condition/1/conditions/0');
    // with the flow's nodes, an aliased block is the check
    expect(failingCheck(trace, new Set(['condition/0', 'condition/1', 'condition/2']))).toBe('condition/1');
    expect(failingCheck(null)).toBeNull();
    expect(failingCheck({trace: {'condition/0': [{timestamp: 'x', result: {result: false}}]}})).toBe('condition/0');
  });
});
