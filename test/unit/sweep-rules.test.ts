// The sweep's rules (test/e2e/sweep/rules.ts): each over literal collected data, one text it must report and its near-miss it must not; and `judge`, which sets the findings against the known ones.
// Pattern: example-based tests of pure functions (Meszaros, xUnit Test Patterns); each rule is a Specification (Evans and Fowler) with its own cases.
// Must not: open a page; the collector is a humble object proven by the sweep itself.
import {describe, expect, test} from 'vitest';
import {judge, notAValue, runRules, table, type Collected, type Finding, type Rule} from '../e2e/sweep/rules.ts';

const collected = (...texts: string[]): Collected => ({
  texts: texts.map(text => ({text, element: 'hp-tile'})),
  cards: [],
});
const found = (rule: Rule, ...texts: string[]) => rule.check(collected(...texts), {language: 'en'}).map(f => f.text);

describe('notAValue', () => {
  test.each(['NaN°', '21.5 undefined', 'null', 'Infinity kWh', '[object Object]', 'Now: NaN', '(undefined)', '-NaN%'])(
    'reports "%s"',
    text => {
      expect(found(notAValue, text)).toEqual([text]);
    },
  );

  test('reports "Infinity Pool": it is the word, whatever the place is called', () => {
    expect(found(notAValue, 'Infinity Pool')).toEqual(['Infinity Pool']);
  });

  test.each([
    'Nano',
    'nullable',
    'annulé',
    'Nanny',
    'undefined_',
    'x_null',
    'unnull',
    'Infinitys',
    'NaNo',
    '21.5 °C',
    '',
  ])('does not report "%s"', text => {
    expect(found(notAValue, text)).toEqual([]);
  });

  test('names itself, the text and the element it sits in', () => {
    expect(notAValue.check({texts: [{text: 'NaN°', element: 'hp-climate-tile'}], cards: []}, {language: 'fr'})).toEqual(
      [{rule: 'not-a-value', text: 'NaN°', element: 'hp-climate-tile'}],
    );
  });
});

describe('runRules', () => {
  const where = {scenario: 'healthy', tab: 'home', language: 'en' as const};

  test('puts the scenario, the tab and the language on each finding, and reports a text of one element once', () => {
    const c: Collected = {
      texts: [
        {text: 'NaN°', element: 'hp-a'},
        {text: 'NaN°', element: 'hp-a'},
        {text: 'NaN°', element: 'hp-b'},
      ],
      cards: [],
    };
    expect(runRules(c, where, [notAValue], [])).toEqual([
      {...where, rule: 'not-a-value', text: 'NaN°', element: 'hp-a'},
      {...where, rule: 'not-a-value', text: 'NaN°', element: 'hp-b'},
    ]);
  });

  test('leaves out a text the allow-list names for that rule, and only for that rule', () => {
    const c = collected('Infinity Pool');
    const allowed = [{rule: 'not-a-value', text: 'Infinity Pool', reason: 'a made-up place'}];
    expect(runRules(c, where, [notAValue], allowed)).toEqual([]);
    expect(runRules(c, where, [notAValue], [{...allowed[0], rule: 'other'}])).toHaveLength(1);
  });
});

describe('judge', () => {
  const f = (over: Partial<Finding> = {}): Finding => ({
    scenario: 'healthy',
    tab: 'home',
    language: 'en',
    rule: 'not-a-value',
    text: 'NaN°',
    element: 'hp-a',
    ...over,
  });

  test('a finding that is not known is fresh; a known one is neither fresh nor stale', () => {
    expect(judge([f()], [])).toEqual({fresh: [f()], stale: []});
    expect(judge([f()], [{...f(), issue: 7}])).toEqual({fresh: [], stale: []});
  });

  test('a known finding that was not found is stale', () => {
    const known = {...f({text: 'undefined'}), issue: 7};
    expect(judge([f()], [known])).toEqual({fresh: [f()], stale: [known]});
  });

  test('two findings differ by any one of their fields', () => {
    for (const over of [
      {scenario: 'starting'},
      {tab: 'car'},
      {language: 'fr' as const},
      {rule: 'x'},
      {text: 'x'},
      {element: 'hp-b'},
    ])
      expect(judge([f(over)], [{...f(), issue: 7}]).fresh).toEqual([f(over)]);
  });

  test('a known finding of another project is not in play: it matches nothing and is not stale', () => {
    const known = {...f(), issue: 7, project: 'phone-webkit'};
    expect(judge([f()], [known], 'phone')).toEqual({fresh: [f()], stale: []});
    expect(judge([f()], [known], 'phone-webkit')).toEqual({fresh: [], stale: []});
    expect(judge([], [known], 'phone-webkit').stale).toEqual([known]);
  });
});

describe('table', () => {
  test('is a readable row per finding, and says so when there is none', () => {
    expect(table([], 'fresh')).toBe('');
    const out = table(
      [{scenario: 'starting', tab: 'car', language: 'en', rule: 'not-a-value', text: 'NaN°', element: 'hp-car-tile'}],
      'fresh',
    );
    expect(out).toContain('fresh');
    for (const part of ['starting', 'car', 'en', 'not-a-value', '"NaN°"', 'hp-car-tile']) expect(out).toContain(part);
  });
});
