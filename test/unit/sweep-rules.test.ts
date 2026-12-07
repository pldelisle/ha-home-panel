// The sweep's rules (test/e2e/sweep/rules.ts): each over literal collected data, one text it must report and its near-miss it must not; and `judge`, which sets the findings against the known ones.
// Pattern: example-based tests of pure functions (Meszaros, xUnit Test Patterns); each rule is a Specification (Evans and Fowler) with its own cases.
// Must not: open a page; the collector is a humble object proven by the sweep itself.
import {describe, expect, test} from 'vitest';
import {
  emptyCard,
  englishInFrench,
  judge,
  notAValue,
  rawKey,
  runRules,
  table,
  type Collected,
  type Finding,
  type Rule,
} from '../e2e/sweep/rules.ts';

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

describe('rawKey', () => {
  test.each(['automations.domain.climate', '  common.dismiss  ', 'home.title'])('reports "%s"', text => {
    expect(found(rawKey, text)).toEqual([text.trim()]);
  });

  test.each(['Turn on', 'Saved. Done.', 'common.dismissed', 'see common.dismiss', 'example.com', ''])(
    'does not report "%s"',
    text => {
      expect(found(rawKey, text)).toEqual([]);
    },
  );

  test('names itself, the text as it was read and the element it sits in', () => {
    expect(rawKey.check({texts: [{text: 'home.title', element: 'hp-tile'}], cards: []}, {language: 'en'})).toEqual([
      {rule: 'raw-key', text: 'home.title', element: 'hp-tile'},
    ]);
  });
});

describe('emptyCard', () => {
  const card = (over: Partial<Collected['cards'][number]> = {}): Collected => ({
    texts: [],
    cards: [{element: 'hp-water-card', width: 200, height: 120, hasText: false, hasDrawing: false, ...over}],
  });
  const reported = (c: Collected) => emptyCard.check(c, {language: 'en'});

  test('reports a 200 by 120 card with no text and no drawing, with no text and the card as its element', () => {
    expect(reported(card())).toEqual([{rule: 'empty-card', text: '', element: 'hp-water-card'}]);
  });

  test('does not report the same card with a drawing, or with a text', () => {
    expect(reported(card({hasDrawing: true}))).toEqual([]);
    expect(reported(card({hasText: true}))).toEqual([]);
  });

  test.each([
    {width: 20, height: 20},
    {width: 39, height: 120},
    {width: 200, height: 39},
  ])('does not report a card of %o: too small to be a box', size => {
    expect(reported(card(size))).toEqual([]);
  });

  test('reports a card of exactly 40 by 40', () => {
    expect(reported(card({width: 40, height: 40}))).toHaveLength(1);
  });
});

describe('englishInFrench', () => {
  const inFrench = (...texts: string[]) =>
    englishInFrench.check(collected(...texts), {language: 'fr'}).map(f => f.text);

  test('reports an English catalog entry the French catalog words otherwise', () => {
    expect(inFrench('Unavailable')).toEqual(['Unavailable']);
    expect(inFrench('  Dismiss ')).toEqual(['Dismiss']);
  });

  test('does not report the French word, a word identical in both catalogs, or a name', () => {
    expect(inFrench('Fermer', 'Auto', 'Cuisine', 'Salon')).toEqual([]);
  });

  test('does not report an entry with a parameter, one under three characters or one with no letter', () => {
    expect(inFrench("Didn't work: {reason}", '{n}° inside', '1', '°')).toEqual([]);
  });

  test('compares the text as it is: a case that is no entry is not reported', () => {
    expect(inFrench('DISMISS', 'dismiss')).toEqual([]);
  });

  test('reports nothing in English', () => {
    expect(englishInFrench.check(collected('Unavailable', 'Dismiss'), {language: 'en'})).toEqual([]);
  });

  test('names itself, the text and the element it sits in', () => {
    expect(
      englishInFrench.check({texts: [{text: 'Dismiss', element: 'hp-toast'}], cards: []}, {language: 'fr'}),
    ).toEqual([{rule: 'english-in-french', text: 'Dismiss', element: 'hp-toast'}]);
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
