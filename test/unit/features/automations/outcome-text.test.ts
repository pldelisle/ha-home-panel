// The words of an outcome (spec 35, "The wording"): every reason's clause and every outcome's clause in English and in Québec
// French, a "Didn't run" row's short reason, and Home Assistant's error text kept as the characters it was.
// Pattern: example tests at the pure functions over literal outcomes, no trace (ADR 0005; ADR 0061: a sentence is tested
// without a trace, a parse without a catalog).
// Must not: read the clock, mount an element, or hold a real name.
import {describe, expect, test} from 'vitest';
import type {AutomationConfig} from '../../../../src/core/ha.ts';
import type {HassEntities} from '../../../../src/core/hass.ts';
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {englishLocale} from '../../../../src/core/i18n/locale.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import type {Outcome, Reason} from '../../../../src/features/automations/outcome.ts';
import {outcomeClause, outcomeShort, reasonText, stepLabel} from '../../../../src/features/automations/outcome-text.ts';
import type {SentenceDeps} from '../../../../src/features/automations/sentences.ts';

const entity = (name: string, unit?: string) => ({
  state: '0',
  attributes: {friendly_name: name, ...(unit ? {unit_of_measurement: unit} : {})},
});
const STATES = {
  'input_boolean.away_mode': entity('Away mode'),
  'binary_sensor.front_door': {
    ...entity('Front Door'),
    attributes: {friendly_name: 'Front Door', device_class: 'door'},
  },
  'sensor.office_temperature': entity('Office', '°C'),
  'sensor.office_humidity': entity('Office humidity', '%'),
  'sensor.house_power': entity('House power', 'kW'),
  'sensor.count': entity('Count'),
} as unknown as HassEntities;

const depsOf = (language: 'en' | 'fr'): SentenceDeps => ({
  t: createMessages({language, tag: `${language}-CA`}).t,
  fmt: createFormatters({
    ...englishLocale('America/Toronto'),
    hour12: language === 'en' ? true : undefined,
    language,
    tag: `${language}-CA`,
    numberLocale: `${language}-CA`,
  }),
  states: STATES,
  names: {name: key => String(STATES[key]?.attributes.friendly_name ?? key)},
});
const EN = depsOf('en'),
  FR = depsOf('fr');
/** French with its narrow and plain no-break spaces as plain spaces, so a table reads as typed. */
const flat = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

const REASONS: [string, Reason, string, string][] = [
  [
    'a state',
    {kind: 'state', entity: 'input_boolean.away_mode', was: 'on', wanted: ['off']},
    'Away mode was on',
    'Away mode était on',
  ],
  [
    'a door',
    {kind: 'state', entity: 'binary_sensor.front_door', was: 'off', wanted: ['on']},
    'Front was closed',
    'Front était fermée',
  ],
  [
    'a state not held long enough',
    {kind: 'not_for_long', entity: 'input_boolean.away_mode', state: 'on', seconds: 600},
    'Away mode had not yet been on for 10 min',
    'Away mode n’était pas encore on depuis 10 min',
  ],
  [
    'a state held for seconds, not minutes',
    {kind: 'not_for_long', entity: 'binary_sensor.front_door', state: 'off', seconds: 30},
    'Front had not yet been closed for 30 s',
    'Front n’était pas encore fermée depuis 30 s',
  ],
  [
    'nobody home, not for long enough',
    {kind: 'not_for_long', entity: 'zone.home', state: '0', seconds: 900},
    'the house had not yet been empty for 15 min',
    'la maison n’était pas encore vide depuis 15 min',
  ],
  [
    'nobody home',
    {kind: 'state', entity: 'zone.home', was: '0', wanted: ['1']},
    'nobody was home',
    'personne n’était à la maison',
  ],
  [
    'two home',
    {kind: 'state', entity: 'zone.home', was: '2', wanted: ['0']},
    '2 people were home',
    '2 personnes étaient à la maison',
  ],
  [
    'one home, as a value',
    {kind: 'value', entity: 'zone.home', attribute: null, was: 1, above: null, below: 1},
    '1 person was home',
    '1 personne était à la maison',
  ],
  [
    'a temperature over its limit',
    {kind: 'value', entity: 'sensor.office_temperature', attribute: null, was: 21.4, above: null, below: 20},
    'Office was 21.4°, not below 20°',
    'Office était à 21,4°, pas sous 20°',
  ],
  [
    'a value under its floor',
    {kind: 'value', entity: 'sensor.office_humidity', attribute: null, was: 30, above: 40, below: null},
    'Office humidity was 30%, not above 40%',
    'Office humidity était à 30%, pas au-dessus de 40%',
  ],
  [
    'a value out of its range, an attribute',
    {kind: 'value', entity: 'sensor.house_power', attribute: 'peak_power', was: 5, above: 1, below: 3},
    'House power peak power was 5 kW, not between 1 kW and 3 kW',
    'House power peak power était à 5 kW, pas entre 1 kW et 3 kW',
  ],
  [
    'a bare number',
    {kind: 'value', entity: 'sensor.count', attribute: null, was: 7, above: null, below: 5},
    'Count was 7, not below 5',
    'Count était à 7, pas sous 5',
  ],
  [
    'too early',
    {kind: 'time', was: '06:39:12.5', after: '07:00:00', before: null},
    'it was 6:39 am, before 7:00 am',
    'il était 6 h 39, avant 7 h',
  ],
  [
    'too late',
    {kind: 'time', was: '21:15', after: null, before: '21:00'},
    'it was 9:15 pm, after 9:00 pm',
    'il était 21 h 15, après 21 h',
  ],
  ['a weekday', {kind: 'weekday', was: 'sat'}, 'it was Saturday', 'c’était samedi'],
  ['a day it cannot read', {kind: 'weekday', was: 'xyz'}, 'it was xyz', 'c’était xyz'],
  [
    'before sunset',
    {kind: 'sun', wantedAfter: 'sunset', wantedBefore: null},
    'it was before sunset',
    'c’était avant le coucher du soleil',
  ],
  [
    'after sunrise',
    {kind: 'sun', wantedAfter: null, wantedBefore: 'sunrise'},
    'it was after sunrise',
    'c’était après le lever du soleil',
  ],
  [
    'a trigger id',
    {kind: 'trigger', ids: ['home']},
    'it was not started by the “home” trigger',
    'elle n’a pas été lancée par le déclencheur « home »',
  ],
  [
    'two trigger ids',
    {kind: 'trigger', ids: ['home', 'door']},
    'it was not started by the “home” or “door” trigger',
    'elle n’a pas été lancée par le déclencheur « home » ou « door »',
  ],
  ['a template', {kind: 'template'}, 'its template was false', 'son gabarit était faux'],
  ['unstated', {kind: 'unstated'}, '“Only on school days” was not true', '« Only on school days » n’était pas vrai'],
  [
    'none of three',
    {
      kind: 'none_of',
      parts: [
        {kind: 'state', entity: 'input_boolean.away_mode', was: 'on', wanted: ['off']},
        {kind: 'unstated', at: 'condition/0/conditions/1'},
        {kind: 'template'},
      ],
    },
    'none of its 3 checks passed (Away mode was on and “Front is open” was not true and 1 more)',
    'aucune de ses 3 vérifications n’a réussi (Away mode était on et « Front est ouverte » n’était pas vrai et 1 de plus)',
  ],
  [
    'none of two',
    {kind: 'none_of', parts: [{kind: 'template'}, {kind: 'template'}]},
    'none of its 2 checks passed (its template was false and its template was false)',
    'aucune de ses 2 vérifications n’a réussi (son gabarit était faux et son gabarit était faux)',
  ],
];

const CONFIG: AutomationConfig = {
  conditions: [
    {
      condition: 'or',
      conditions: [
        {condition: 'state', entity_id: 'input_boolean.away_mode', state: 'off'},
        {condition: 'state', entity_id: 'binary_sensor.front_door', state: 'on'},
      ],
    },
  ],
  actions: [
    {action: 'light.turn_on', target: {entity_id: 'light.a'}, alias: 'Set Living room to 21°'},
    {condition: 'state', entity_id: 'binary_sensor.front_door', state: 'on'},
  ],
};
// French writes an apostrophe as the catalog does: straight here, so the table compares it the same way
const apos = (s: string) => s.replace(/’/g, "'");

describe('a reason’s clause', () => {
  test.each(REASONS)('%s', (_name, reason, en, fr) => {
    const label = (path: string) => stepLabel(CONFIG, path, EN);
    const labelFr = (path: string) => stepLabel(CONFIG, path, FR);
    expect(reasonText(reason, 'Only on school days', EN, label)).toBe(en);
    expect(apos(flat(reasonText(reason, 'Only on school days', FR, labelFr)))).toBe(apos(fr));
  });
  test('an unstated part with no words for its path quotes the check', () => {
    expect(reasonText({kind: 'unstated', at: 'condition/5'}, 'Any of', EN)).toBe('“Any of” was not true');
  });
});

const SINCE = Date.parse('2026-11-07T22:58:00Z');
const OUTCOMES: [string, Outcome, string | null, string | null][] = [
  [
    'stopped',
    {
      kind: 'stopped',
      check: 'condition/0/conditions/0',
      reason: {kind: 'state', entity: 'input_boolean.away_mode', was: 'on', wanted: ['off']},
    },
    'didn’t run because Away mode was on',
    'ne s’est pas exécutée parce qu’Away mode était on',
  ],
  [
    'stopped, a reason that starts with a vowel',
    {kind: 'stopped', check: 'condition/0', reason: {kind: 'time', was: '06:39', after: '07:00', before: null}},
    'didn’t run because it was 6:39 am, before 7:00 am',
    'ne s’est pas exécutée parce qu’il était 6 h 39, avant 7 h',
  ],
  [
    'stopped, unstated, quoting the check',
    {kind: 'stopped', check: 'condition/0/conditions/1', reason: {kind: 'unstated'}},
    'didn’t run because “Front is open” was not true',
    'ne s’est pas exécutée parce que « Front est ouverte » n’était pas vrai',
  ],
  [
    'halted after one step',
    {
      kind: 'halted',
      step: 'action/1',
      steps: 1,
      reason: {kind: 'state', entity: 'binary_sensor.front_door', was: 'off', wanted: ['on']},
    },
    'stopped after 1 step because Front was closed',
    'arrêtée après 1 étape parce que Front était fermée',
  ],
  [
    'halted at once',
    {kind: 'halted', step: 'action/1', steps: 0, reason: {kind: 'unstated'}},
    'stopped after its first step because “Front is open” was not true',
    'arrêtée après sa première étape parce que « Front est ouverte » n’était pas vrai',
  ],
  [
    'skipped, its earlier run found',
    {kind: 'skipped', why: 'already_running', since: SINCE},
    'skipped, its earlier run from 5:58 pm was still going',
    'ignorée, son exécution de 17 h 58 était encore en cours',
  ],
  [
    'skipped, none found',
    {kind: 'skipped', why: 'already_running', since: null},
    'skipped, it was already running',
    'ignorée, elle était déjà en cours',
  ],
  [
    'too many runs',
    {kind: 'skipped', why: 'max_runs', since: null},
    'skipped, too many runs of it were going',
    'ignorée, trop de ses exécutions étaient en cours',
  ],
  [
    'failed at a step, with a message',
    {kind: 'failed', step: 'action/0', message: 'Entity fan.office is unavailable'},
    'failed at “Set Living room to 21°”: Entity fan.office is unavailable',
    'a échoué à « Set Living room to 21° » : Entity fan.office is unavailable',
  ],
  [
    'failed at a step, no message',
    {kind: 'failed', step: 'action/0', message: null},
    'failed at “Set Living room to 21°”',
    'a échoué à « Set Living room to 21° »',
  ],
  ['failed, no step: the graph keeps its words', {kind: 'failed', step: null, message: 'x'}, null, null],
  ['failed at a step the config has not', {kind: 'failed', step: 'action/9', message: 'x'}, null, null],
  ['ran', {kind: 'ran', steps: 1, seconds: 1}, null, null],
  ['running', {kind: 'running', at: null, since: 0}, null, null],
  ['ended', {kind: 'ended', how: 'aborted', steps: 1}, null, null],
  ['unknown', {kind: 'unknown', execution: 'new'}, null, null],
];

describe('an outcome’s clause', () => {
  test.each(OUTCOMES)('%s', (_name, outcome, en, fr) => {
    const said = (s: string | null) => (s === null ? null : apos(flat(s)));
    expect(said(outcomeClause(outcome, CONFIG, EN))).toBe(said(en));
    expect(said(outcomeClause(outcome, CONFIG, FR))).toBe(said(fr));
  });
  // spec 35, user story 36: Home Assistant's error text is a value, never markup
  test('Home Assistant’s message comes back as the same characters, inside the quotes', () => {
    const message = '<img src=x onerror=alert(1)>';
    expect(outcomeClause({kind: 'failed', step: 'action/0', message}, CONFIG, EN)).toBe(
      `failed at “Set Living room to 21°”: ${message}`,
    );
  });
});

describe('a “Didn’t run” row’s reason', () => {
  test.each([
    [
      {
        kind: 'stopped',
        check: 'condition/0/conditions/0',
        reason: {kind: 'state', entity: 'input_boolean.away_mode', was: 'on', wanted: []},
      },
      'Away mode was on',
    ],
    [{kind: 'stopped', check: '', reason: {kind: 'unstated'}}, 'Checked, did nothing'],
    [{kind: 'halted', step: 'action/1', steps: 1, reason: {kind: 'template'}}, 'Its template was false'],
    [{kind: 'skipped', why: 'already_running', since: null}, 'Already running'],
    [{kind: 'skipped', why: 'max_runs', since: null}, 'Too many runs were going'],
    [{kind: 'failed', step: 'action/0', message: null}, 'Failed at “Set Living room to 21°”'],
    [{kind: 'failed', step: null, message: null}, 'Failed'],
    [{kind: 'ran', steps: 1, seconds: null}, ''],
    [{kind: 'running', at: null, since: 0}, ''],
    [{kind: 'ended', how: 'cancelled', steps: 0}, ''],
    [{kind: 'unknown', execution: 'x'}, ''],
  ] as [Outcome, string][])('%j', (outcome, text) => expect(outcomeShort(outcome, CONFIG, EN)).toBe(text));
});

describe('the words of a step', () => {
  test('a check, a check among the actions, an action, a template, and nothing', () => {
    expect(stepLabel(CONFIG, 'condition/0/conditions/1', EN)).toBe('Front is open');
    expect(stepLabel(CONFIG, 'action/1', EN)).toBe('Front is open');
    expect(stepLabel(CONFIG, 'action/0', EN)).toBe('Set Living room to 21°');
    expect(stepLabel({conditions: ['{{ x }}']}, 'condition/0', EN)).toBe('x');
    expect(stepLabel(CONFIG, 'condition/0/conditions', EN)).toBe('');
    expect(stepLabel(null, 'condition/0', EN)).toBe('');
  });
});
