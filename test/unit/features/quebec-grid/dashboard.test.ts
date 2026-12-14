// The Québec grid as a dashboard: the bar, the default layout, the keys, the item kinds and the descriptor the registry lists.
// Pattern: example-based tests over literal houses (Meszaros, xUnit Test Patterns): the bar in both languages with and without the feed, the seven items in the spec's order and sizes, a kind known only while the house has the package, the subject
// available only with the demand sensor (and shown before Home Assistant has answered), and the chart sheet's detail read to the chart it names.
import {describe, expect, test} from 'vitest';
import {PARTS, keyOf, partOf, quebecBar, quebecLayout} from '../../../../src/features/quebec-grid/dashboard.ts';
import {quebecFeature} from '../../../../src/features/quebec-grid/index.ts';
import {quebecKinds} from '../../../../src/features/quebec-grid/kinds.ts';
import {CHART_SHEET, chartOf} from '../../../../src/features/quebec-grid/sheets.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {entity} from '../../fake-hass.ts';
import {houseOf, storeOf} from '../media/support.ts';
import {bareGrid, depsOf, fullGrid} from './support.ts';

const DEMAND = entity('sensor.quebec_grid_demand', '21271', {unit_of_measurement: 'MW'});
const envOf = (...states: ReturnType<typeof entity>[]) =>
  ({
    store: storeOf(houseOf([], states)),
    sheetOpen: () => false,
    sheetDetail: () => undefined,
  }) as unknown as FeatureEnv;

describe('the bar', () => {
  test('says the name, who publishes the data and when, with the four range tabs and no chip', () => {
    const bar = quebecBar(fullGrid(), depsOf('en'));
    expect(bar).toMatchObject({icon: 'tower', heading: 'Québec grid', chips: []});
    expect(bar.sub).toMatch(/^Hydro-Québec · updated 11:15\spm$/);
    expect(bar.ranges).toEqual([
      {range: 'day', label: '2 days'},
      {range: 'week', label: 'Week'},
      {range: 'month', label: 'Month'},
      {range: 'year', label: 'Year'},
    ]);
    // the page holds the range: the bar names none
    expect(bar.range).toBeUndefined();
  });

  test('is in French, and says only who publishes the data when the feed is out', () => {
    const bar = quebecBar(fullGrid(), depsOf('fr'));
    expect(bar.heading).toBe('Réseau du Québec');
    expect(bar.ranges!.map(tab => tab.label)).toEqual(['2 jours', 'Semaine', 'Mois', 'Année']);
    expect(quebecBar(bareGrid(), depsOf('en')).sub).toBe('Hydro-Québec');
  });

  test('is the name alone before Home Assistant has answered', () => {
    const bar = quebecBar(null, depsOf('en'));
    expect(bar.sub).toBeUndefined();
    expect(bar.heading).toBe('Québec grid');
  });
});

describe('the layout', () => {
  test('is the seven items in the spec’s order, the mix across the page and the rest two columns wide', () => {
    expect(quebecLayout()).toEqual([
      {key: 'quebec:now', size: 'w'},
      {key: 'quebec:demand', size: 'w'},
      {key: 'quebec:mix', size: 'row'},
      {key: 'quebec:ties', size: 'w'},
      {key: 'quebec:exchanges', size: 'w'},
      {key: 'quebec:day', size: 'w'},
      {key: 'quebec:daily', size: 'w'},
    ]);
  });

  test('has the keys of its parts, and reads a key back to its part', () => {
    expect(PARTS.map(keyOf)).toEqual(quebecLayout().map(item => item.key));
    expect(partOf('quebec:ties')).toBe('ties');
    expect(partOf('quebec:other')).toBeUndefined();
    expect(partOf('energy:now')).toBeUndefined();
  });
});

describe('the kinds', () => {
  const has = envOf(DEMAND);
  const hasNot = envOf();

  test('are one for each part, each a card of its own key, in the library’s "cards" group', () => {
    expect(quebecKinds.map(kind => kind.prefix)).toEqual(quebecLayout().map(item => item.key));
    expect(quebecKinds.every(kind => kind.group === 'cards')).toBe(true);
    expect(quebecKinds.map(kind => kind.default)).toEqual(['w', 'w', 'row', 'w', 'w', 'w', 'w']);
    expect(quebecKinds.every(kind => kind.sizes.join() === 'w,l,row')).toBe(true);
  });

  test('are known while the house has the demand sensor, and only for their own key', () => {
    for (const kind of quebecKinds) {
      expect(kind.keys(has, 'tablet')).toEqual([kind.prefix]);
      expect(kind.known(kind.prefix, has, 'tablet')).toBe(true);
      expect(kind.known('quebec:nothing', has, 'tablet')).toBe(false);
      expect(kind.keys(hasNot, 'tablet')).toEqual([]);
      expect(kind.known(kind.prefix, hasNot, 'tablet')).toBe(false);
    }
  });

  test('are named in the household’s language, for the library', () => {
    expect(quebecKinds.map(kind => kind.name(kind.prefix, has))).toEqual([
      'Demand right now',
      'Demand',
      'Where it comes from',
      'Neighbours',
      'Exchanges',
      'Shape of the day',
      'Energy used each day',
    ]);
  });

  test('are drawn as the one element, told which part it is, as tall as its content', () => {
    const template = quebecKinds[2].template('quebec:mix', 'row', has, {active: true} as never);
    const values = template.values;
    expect(values).toEqual(['quebec:mix', 'row', 'mix', true]);
    expect(template.strings.join('|')).toContain('data-fit');
  });
});

describe('the descriptor', () => {
  test('is the 14th subject: a dashboard under More, with the chart sheet over the screen', () => {
    expect(quebecFeature).toMatchObject({
      key: 'quebec',
      title: 'quebec.title',
      icon: 'tower',
      phoneBar: false,
      overSheets: [CHART_SHEET],
    });
    expect(quebecFeature.items).toBe(quebecKinds);
  });

  test('is available only while the house has the demand sensor, and shown before Home Assistant has answered', () => {
    expect(quebecFeature.available!(envOf(DEMAND))).toBe(true);
    expect(quebecFeature.available!(envOf())).toBe(false);
    const silent = {...envOf(), store: {...envOf().store, hass: undefined}} as unknown as FeatureEnv;
    expect(quebecFeature.available!(silent)).toBe(true);
  });

  test('says the demand now under More, and nothing without a reading', () => {
    expect(quebecFeature.summary!(envOf(DEMAND))).toBe('21,271\u00a0MW');
    expect(quebecFeature.summary!(envOf(entity('sensor.quebec_grid_demand', 'unavailable')))).toBeNull();
  });

  test('draws the bar, the layout, the ids and the sheets of its dashboard', () => {
    const env = envOf(DEMAND, entity('weather.springfield_forecast', 'cloudy'));
    const dashboard = quebecFeature.dashboard!;
    expect(dashboard.header(env).heading).toBe('Québec grid');
    expect(dashboard.header(env).sub).toBe('Hydro-Québec');
    expect(dashboard.defaultLayout('tablet', env).map(item => item.key)).toEqual(quebecLayout().map(item => item.key));
    expect(dashboard.ids!(env.store)).toContain('weather.springfield_forecast');
    const open = {...env, sheetOpen: (id: string) => id === CHART_SHEET, sheetDetail: () => ({sel: 'mix'})};
    expect(dashboard.sheets!(open).values).toEqual([true, {sel: 'mix'}]);
    // the pane on the tabs' own list is the same sheets
    expect(quebecFeature.pane(open).values).toEqual([true, {sel: 'mix'}]);
  });
});

describe('the sheet’s detail', () => {
  test('names the chart a card asked for: the neighbours’ card opens the exchanges, and none the demand', () => {
    expect(chartOf({sel: 'mix'})).toBe('mix');
    expect(chartOf({sel: 'exchanges'})).toBe('exchanges');
    expect(chartOf({sel: 'ties'})).toBe('exchanges');
    expect(chartOf({sel: 'demand'})).toBe('demand');
    expect(chartOf({sel: 4})).toBe('demand');
    expect(chartOf(undefined)).toBe('demand');
    expect(chartOf(null)).toBe('demand');
  });
});
