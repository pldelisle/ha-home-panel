// energyModel: the summary, the detail, the water heater and Hilo cards and the phone's rows from the test house, from literal houses for each shape it does not show,
// from literal history, and from the recorded house when the owner has one; in English and in French, where the numbers are French's own.
import {describe, expect, test} from 'vitest';
import {HOUR_MS, MINUTE_MS} from '../../../../src/core/figures.ts';
import {PERIOD_WORDS} from '../../../../src/features/energy/dashboard.ts';
import {RANGES} from '../../../../src/ui/ranges.ts';
import type {DailyRow, EnergyHistoryData} from '../../../../src/features/energy/history.ts';
import type {RingReading} from '../../../../src/features/energy/rings.ts';
import type {SankeyGeometry, SankeyLabel} from '../../../../src/features/energy/sankey-layout.ts';
import type {FlowRow} from '../../../../src/providers/power-history.ts';
import {readEnergy, type EnergyInputs} from '../../../../src/features/energy/inputs.ts';
import {
  ASK_RANGE,
  energyModel,
  noteOf,
  periodsOf,
  ringsView,
  type EnergyModelDeps,
  type EnergyViewModel,
} from '../../../../src/features/energy/model.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {entity, fakeHass} from '../../fake-hass.ts';
import {depsOf, fullHouse, houseOf, NOW, readingOf, recorded, storeOf, type Language} from '../media/support.ts';

type State = ReturnType<typeof entity>;

const ENTITIES = {
  hilo_rate: 'sensor.rate',
  hilo_rate_low: 'sensor.low',
  hilo_rate_medium: 'sensor.medium',
  hilo_rate_reward: 'sensor.reward',
  hilo_challenge: 'sensor.challenge',
  hilo_rewards: 'sensor.rewards',
  water_heater_temperature: 'sensor.tank_temperature',
  water_heater_power: 'sensor.tank_power',
  grid_power: 'sensor.grid',
};

const hiloStates = (rate: string, challenge: string | null = 'off'): State[] => [
  entity('sensor.rate', rate),
  entity('sensor.low', '0.0759'),
  entity('sensor.medium', '0.1'),
  entity('sensor.reward', '1.0'),
  ...(challenge === null ? [] : [entity('sensor.challenge', challenge)]),
  entity('sensor.rewards', '85'),
];

/** The inputs of a house of literal states: Hilo, a tank of 49.5 degrees heating at 1.2\u00a0kW, and a grid reading of 2.3\u00a0kW. */
const inputsOf = (states: State[] = hiloStates('0.0759')): EnergyInputs => {
  const hass = houseOf(
    [],
    [
      entity('sensor.grid', '2.3', {unit_of_measurement: 'kW'}),
      entity('sensor.tank_temperature', '49.5', {friendly_name: 'Tank Temperature'}),
      entity('sensor.tank_power', '1200', {unit_of_measurement: 'W'}),
      ...states,
    ],
  );
  const store = storeOf(hass, {entities: ENTITIES});
  return readEnergy(hass.states, store.config, store.names);
};

const testHouse = (): EnergyInputs => {
  const {states, names} = readingOf(fullHouse);
  return readEnergy(states, storeOf(fullHouse, FULL_CFG).config, names);
};

const modelOf = (
  inputs: EnergyInputs,
  history: EnergyHistoryData | null = null,
  language: Language = 'en',
  error: string | null = null,
  detail: Pick<EnergyModelDeps, 'range'> = {},
): EnergyViewModel => {
  const {t, fmt, names} = depsOf(fullHouse, language);
  return energyModel(inputs, history, {now: NOW, t, fmt, names, language, error, ...detail});
};

/** A loaded history: the meter's day, a month's split, five-minute power for the last three hours and two daily totals of the water heater. */
const history = (over: Partial<EnergyHistoryData> = {}): EnergyHistoryData => ({
  at: NOW,
  flow: [],
  daily: [],
  g30: [120.4, 55.5, 8.2, 300],
  room30: [],
  monthly: [],
  totals: {today: 12.34, yesterday: 20, d30: 400, month: 100},
  wh24: {
    t: [
      [NOW - 3 * HOUR_MS, 48],
      [NOW - HOUR_MS, 51],
    ],
    p: [
      [NOW - 3 * HOUR_MS - 10 * MINUTE_MS, 1.2],
      [NOW - 3 * HOUR_MS - 5 * MINUTE_MS, 1.2],
      [NOW - 3 * HOUR_MS, 0],
      [NOW - HOUR_MS, 1],
    ],
  },
  wh14: [
    ['2026-11-05', 4],
    ['2026-11-06', 5],
  ],
  notes: [],
  rings: [],
  ...over,
});

describe('the test house', () => {
  const vm = modelOf(testHouse());

  test('no Hilo: the summary says the tier is unknown, as the legacy panel did, and the detail is the one title and no error', () => {
    expect(vm.summary).toBe('Grid supplying 3.2\u00a0kW · room heating 2.4\u00a0kW · Hilo rate unknown');
    expect(vm.detail).toMatchObject({title: 'Home energy', sub: vm.summary, error: null});
  });

  test('the detail’s live flow is the layout of the same power, the charger’s own status included', () => {
    const {body} = vm.detail.sankey;
    if (body.kind !== 'flow') throw new Error('the Sankey of now is the live flow');
    expect(body.flow.label).toBe(
      'Grid supplies 3.2\u00a0kW to the home; room heating 2.4\u00a0kW; water heating 0\u00a0W; EV charging 7.1\u00a0kW',
    );
    expect(body.flow.labels.map(l => l.text)).toContain('Charging');
    expect(body.flow.nodes.find(n => n.key === 'water')!.texts[1].text).toBe('50.0°');
  });

  test('before the history, the water heater has no chart, legend or line', () => {
    expect(vm.water).toMatchObject({chart: null, legend: [], line: null});
  });

  test('an idle water heater: its figure, its state, no Hilo card and only its row on the phone', () => {
    expect(vm.water).toMatchObject({
      present: true,
      title: 'Water heater',
      name: '',
      temperature: {value: '50.0', unit: '°'},
      state: {heating: false, text: 'Idle · 0\u00a0W'},
    });
    expect(vm.hilo.present).toBe(false);
    expect(vm.tiles).toEqual([{key: 'water', label: 'Water heater', sub: 'Idle', value: '50.0', unit: '°', on: false}]);
  });
});

describe('Hilo', () => {
  test('the low tier: the summary, the top line, the hero and the rate’s tier word, in the "ok" colour', () => {
    const vm = modelOf(inputsOf());
    expect(vm.summary).toBe('Grid supplying 2.3\u00a0kW · room heating 0\u00a0W · Hilo low rate');
    expect(vm.hilo).toMatchObject({
      present: true,
      title: 'Hilo',
      challenge: 'No challenge scheduled',
      rate: {value: '7.59', unit: '¢/kWh'},
      tier: {text: 'Low tier', ok: true},
    });
  });

  test('no grid reading: a dash for the grid in the summary, and the heating still counted', () => {
    const hass = houseOf([], hiloStates('0.0759'));
    const store = storeOf(hass, {entities: ENTITIES});
    const vm = modelOf(readEnergy(hass.states, store.config, store.names));
    expect(vm.summary).toBe('Grid supplying – · room heating 0\u00a0W · Hilo low rate');
  });

  test('the three tiles: the medium and reward rates in cents, the rewards in dollars', () => {
    expect(modelOf(inputsOf()).hilo.tiles).toEqual([
      {label: 'Medium', value: '10.00', unit: '¢', sub: ''},
      {label: 'Reward', value: '100.00', unit: '¢', sub: ''},
      {label: 'Rewards', value: '85', unit: '$', sub: ''},
    ]);
  });

  test.each([
    ['0.1', 'Medium tier', 'medium rate'],
    ['1.0', 'Challenge rate', 'challenge rate'],
    ['0.5', 'Current rate', 'current rate'],
  ])('a rate of %s is the %s, which the summary calls the %s and the tier is not "ok"', (rate, tier, short) => {
    const vm = modelOf(inputsOf(hiloStates(rate)));
    expect(vm.hilo.tier).toEqual({text: tier, ok: false});
    expect(vm.summary).toBe(`Grid supplying 2.3\u00a0kW · room heating 0\u00a0W · Hilo ${short}`);
  });

  test('no reading at all: the words for it, no unit, the unknown tier, and a challenge sensor that is missing says so', () => {
    const vm = modelOf(inputsOf([entity('sensor.rate', 'unavailable')]));
    expect(vm.hilo).toMatchObject({
      present: true,
      challenge: 'Challenge status unknown',
      rate: {value: 'No reading', unit: '', missing: true},
      tier: {text: 'Rate unknown', ok: false},
    });
    expect(vm.hilo.tiles.map(tile => [tile.value, tile.unit])).toEqual(Array(3).fill(['No reading', '']));
  });

  test('a challenge is worded by its phase, and a phase the catalog does not know is shown as the sensor says it', () => {
    const challenge = (state: string) => modelOf(inputsOf(hiloStates('0.0759', state))).hilo.challenge;
    expect(challenge('off')).toBe('No challenge scheduled');
    expect(challenge('pre_heat')).toBe('Challenge: pre_heat');
    expect(challenge('appreciation')).toBe('Challenge: appreciation');
    expect(challenge('reduction')).toBe('Challenge: reduction');
    expect(challenge('recovery')).toBe('Challenge: recovery');
    expect(challenge('scheduled')).toBe('Challenge: scheduled');
  });

  test('a tile whose sensor reads nothing says "No reading", in French "Aucune mesure", flagged missing and with no unit', () => {
    const noTank = (rate: string): EnergyInputs => {
      const hass = houseOf(
        [],
        [
          entity('sensor.tank_temperature', 'unavailable'),
          entity('sensor.tank_power', '0', {unit_of_measurement: 'W'}),
          ...hiloStates(rate),
        ],
      );
      const store = storeOf(hass, {entities: ENTITIES});
      return readEnergy(hass.states, store.config, store.names);
    };
    expect(modelOf(noTank('unknown')).tiles).toEqual([
      {key: 'water', label: 'Water heater', sub: 'Idle', value: 'No reading', unit: '', missing: true, on: false},
      {
        key: 'hilo',
        label: 'Hilo',
        sub: 'Rate unknown · No challenge scheduled',
        value: 'No reading',
        unit: '',
        missing: true,
        on: false,
      },
    ]);
    expect(modelOf(noTank('unknown'), null, 'fr').tiles.map(tile => tile.value)).toEqual([
      'Aucune mesure',
      'Aucune mesure',
    ]);
  });

  test('the phone’s two rows: the tank heating, and Hilo with its tier and its challenge', () => {
    expect(modelOf(inputsOf(hiloStates('0.0759', 'pre_heat'))).tiles).toEqual([
      {key: 'water', label: 'Water heater', sub: 'Heating · 1.2\u00a0kW', value: '49.5', unit: '°', on: true},
      {key: 'hilo', label: 'Hilo', sub: 'Low tier · Challenge: pre_heat', value: '7.59', unit: '¢', on: false},
    ]);
  });
});

describe('the water heater', () => {
  test('heating: its power to a decimal, in the hero and under the flow’s ring', () => {
    const vm = modelOf(inputsOf());
    expect(vm.water.state).toEqual({heating: true, text: 'Heating · 1.2\u00a0kW'});
    expect(vm.water.name).toBe('Tank');
  });

  test('without a switch there is no On and Off', () => {
    expect(modelOf(inputsOf()).water.switch).toBeNull();
  });

  // a load controller's tank: its switch turns it on and off
  const switched = (on: boolean, available = true): EnergyInputs => {
    const inputs = inputsOf();
    return {...inputs, water: {...inputs.water, switch: {id: 'switch.tank', on, available}}};
  };

  test('switched on: the sheet’s row is on and says so; the state is the power’s', () => {
    const vm = modelOf(switched(true));
    expect(vm.water.switch).toEqual({
      id: 'switch.tank',
      on: true,
      enabled: true,
      heading: 'Tank',
      line: 'On. The tank keeps its water hot.',
      label: 'Water heater power',
    });
    expect(vm.water.state).toEqual({heating: true, text: 'Heating · 1.2\u00a0kW'});
  });

  test('switched off: Off on the card and the phone’s row, whatever the power sensor still says; in French too', () => {
    const vm = modelOf(switched(false));
    expect(vm.water.state).toEqual({heating: false, text: 'Off'});
    expect(vm.water.switch).toMatchObject({on: false, line: 'Off. The water cools until you turn it back on.'});
    expect(vm.tiles.find(tile => tile.key === 'water')).toMatchObject({sub: 'Off', on: false});
    const fr = modelOf(switched(false), null, 'fr');
    expect(fr.water.state.text).toBe('Éteint');
    expect(fr.water.switch).toMatchObject({line: 'Éteint. L’eau refroidit jusqu’à ce que vous le rallumiez.'});
  });

  test('a switch that does not answer is shown, off and disabled', () => {
    expect(modelOf(switched(false, false)).water.switch).toMatchObject({
      on: false,
      enabled: false,
      line: 'Not responding',
    });
  });

  test('the 24 hours: the chart, its legend and the line with the two sentences, once the history is there', () => {
    const vm = modelOf(inputsOf(), history());
    expect(vm.water.chart).not.toBeNull();
    expect(vm.water.legend).toEqual([
      {kind: 'line', label: 'Water temperature'},
      {kind: 'bars', label: 'Heating power'},
    ]);
    expect(vm.water.line).toBe('Last 24 hours: 0.3 kWh over 2 heating cycles. 2-day average: 4.5 kWh a day.');
  });

  test('one cycle is singular, none is plural, and no daily totals leave the second sentence out', () => {
    const one = history({wh24: {t: [], p: [[NOW - HOUR_MS, 1.2]]}, wh14: []});
    expect(modelOf(inputsOf(), one).water.line).toBe('Last 24 hours: 0.1 kWh over 1 heating cycle.');
    const none = history({wh24: {t: [], p: [[NOW - HOUR_MS, 0]]}, wh14: []});
    expect(modelOf(inputsOf(), none).water.line).toBe('Last 24 hours: 0.0 kWh over 0 heating cycles.');
  });

  test('a day with nothing to draw has the legend and the line and no chart', () => {
    const vm = modelOf(inputsOf(), history({wh24: {t: [], p: []}}));
    expect(vm.water).toMatchObject({
      chart: null,
      line: 'Last 24 hours: 0.0 kWh over 0 heating cycles. 2-day average: 4.5 kWh a day.',
    });
    expect(vm.water.legend).toHaveLength(2);
  });

  test('yesterday’s note: the difference to a decimal under 10 kWh and to the unit from 10 up, more or less; none on a usual day', () => {
    const noted = (difference: number) =>
      history({notes: [{series: 'water', difference, score: difference > 0 ? 9 : -9}]});
    expect(modelOf(inputsOf(), noted(3.14)).water.note).toBe('Used 3.1 kWh more than usual yesterday.');
    expect(modelOf(inputsOf(), noted(-12.6)).water.note).toBe('Used 13 kWh less than usual yesterday.');
    expect(modelOf(inputsOf(), history()).water.note).toBeNull();
    expect(modelOf(inputsOf(), null).water.note).toBeNull();
    expect(modelOf(inputsOf(), noted(3.14), 'fr').water.note).toBe('A consommé 3,1 kWh de plus que d’habitude hier.');
    expect(modelOf(inputsOf(), noted(-2), 'fr').water.note).toBe('A consommé 2,0 kWh de moins que d’habitude hier.');
  });

  test('the heating’s and the rest’s notes say their use, and the heating’s the weather it was judged against', () => {
    const notes = history({
      notes: [
        {series: 'heating', difference: 6.2, score: 5},
        {series: 'rest', difference: -3.04, score: -4},
      ],
    });
    const say = (language: Language) =>
      (['heating', 'rest'] as const).map(series => noteOf(notes, series, depsOf(fullHouse, language)));
    expect(say('en')).toEqual([
      'Heating used 6.2 kWh more than usual yesterday, for a day this cold.',
      'The rest of the home used 3.0 kWh less than usual yesterday.',
    ]);
    expect(say('fr')).toEqual([
      'Le chauffage a consommé 6,2 kWh de plus que d’habitude hier, pour une journée aussi froide.',
      'Le reste de la maison a consommé 3,0 kWh de moins que d’habitude hier.',
    ]);
  });

  test('without a water heater the card is not present, and neither is its row', () => {
    const hass = houseOf([], [entity('sensor.grid', '2.3')]);
    const store = storeOf(hass, {entities: ENTITIES});
    const vm = modelOf(readEnergy(hass.states, store.config, store.names));
    expect(vm.water).toMatchObject({present: false, temperature: {value: 'No reading', unit: ''}});
    expect(vm.tiles).toEqual([]);
  });
});

describe('the error line', () => {
  test('words the reason, and no error leaves none', () => {
    expect(modelOf(testHouse(), null, 'en', 'timeout').detail.error).toBe(
      "History didn't load: timeout. Live values still update.",
    );
    expect(modelOf(testHouse(), history()).detail.error).toBeNull();
  });
});

describe('in French', () => {
  test('the test house: the summary, the error line and the water heater', () => {
    const vm = modelOf(testHouse(), history(), 'fr', 'délai dépassé');
    expect(vm.summary).toBe('Réseau 3,2\u00a0kW · chauffage 2,4\u00a0kW · Hilo tarif inconnu');
    expect(vm.detail.error).toBe(
      "L'historique n'a pas pu être chargé : délai dépassé. Les valeurs en direct continuent de se mettre à jour.",
    );
    expect(vm.water).toMatchObject({title: 'Chauffe-eau', state: {text: 'Au repos · 0\u00a0W'}});
    expect(vm.water.line).toBe(
      '24 dernières heures : 0,3 kWh en 2 cycles de chauffe. Moyenne sur 2 jours : 4,5 kWh par jour.',
    );
  });

  test('Hilo: the tier, the challenge and the tiles, and the phone’s row', () => {
    const vm = modelOf(inputsOf(hiloStates('0.0759', 'pre_heat')), null, 'fr');
    expect(vm.hilo).toMatchObject({
      challenge: 'Défi : préchauffage',
      rate: {value: '7,59', unit: '¢/kWh'},
      tier: {text: 'Palier bas'},
    });
    expect(vm.hilo.tiles.map(t => [t.label, t.value])).toEqual([
      ['Moyen', '10,00'],
      ['Récompense', '100,00'],
      ['Récompenses', '85'],
    ]);
    expect(vm.tiles[1].sub).toBe('Palier bas · Défi : préchauffage');
    expect(vm.summary).toBe('Réseau 2,3\u00a0kW · chauffage 0\u00a0W · Hilo tarif bas');
  });
});

describe('the detail', () => {
  const NO_HISTORY = 'No history yet. It fills in as Home Assistant records the next hour.';
  const NO_HISTORY_FR =
    'Pas encore d’historique. Il se remplit à mesure que Home Assistant enregistre la prochaine heure.';
  const {fmt} = depsOf(fullHouse, 'en');
  const today = fmt.isoDay(NOW);
  const day = (key: string, over: Partial<DailyRow> = {}): DailyRow => ({
    day: key,
    heat: 10,
    wh: 4,
    ev: 0,
    rest: 6,
    total: 20,
    rooms: [4, 3, 2, 1],
    ...over,
  });
  // an hour of the Friday before the test house's Saturday, one at 5 am and one at 1 pm of the Saturday: [t, ev, wh, heat, rest, total]
  const flow: FlowRow[] = [
    [Date.parse('2026-11-06T15:00:00-05:00'), 0, 1, 5, 1, 8],
    [Date.parse('2026-11-07T05:00:00-05:00'), 0, 1, 2, 1, 4],
    [Date.parse('2026-11-07T13:00:00-05:00'), 0, 2, 6, 2.04, 10.04],
  ];
  const loaded = (over: Partial<EnergyHistoryData> = {}) =>
    history({
      flow,
      daily: [day('2026-11-06'), day(today)],
      g30: [300, 90, 40, 70],
      ...over,
    });
  const detail = (
    over: Partial<EnergyHistoryData> | null,
    deps: Pick<EnergyModelDeps, 'range'> = {},
    language: Language = 'en',
  ) => modelOf(testHouse(), over === null ? null : loaded(over), language, null, deps).detail;
  const labelsOf = (view: ReturnType<typeof detail>['sankey']) =>
    (view.body as {geometry: SankeyGeometry}).geometry.items.filter(
      (item): item is SankeyLabel => item.kind === 'label',
    );

  test("Ask about names the house's energy meter over the tab's range, none for Now, and nothing without a meter (spec 36)", () => {
    expect(ASK_RANGE).toEqual({now: undefined, today: 'day', week: 'week', month: 'month', year: 'year'});
    const metered = {...testHouse(), meter: 'sensor.house_energy'};
    expect(modelOf(metered, null, 'en', null, {range: 'month'}).detail.ask).toEqual({
      entity: 'sensor.house_energy',
      range: 'month',
    });
    expect(modelOf(metered).detail.ask).toEqual({entity: 'sensor.house_energy', range: undefined});
    expect(modelOf(testHouse()).detail.ask).toBeNull();
    expect(modelOf(testHouse()).water.ask).toEqual({entity: 'sensor.water_heater_power', kind: 'measure'});
  });

  test('the header: the title, the pane’s sentence under it, the five tabs from now to year', () => {
    const vm = modelOf(testHouse());
    expect(vm.detail).toMatchObject({title: 'Home energy', sub: vm.summary});
    expect(vm.detail.ranges.map(tab => [tab.range, tab.label])).toEqual([
      ['now', 'Day'],
      ['today', 'Today'],
      ['week', 'Week'],
      ['month', 'Month'],
      ['year', 'Year'],
    ]);
  });

  test('before the history: the loading word, no caption, the four uses in the legend, and no donut', () => {
    const view = detail(null);
    expect(view.main).toMatchObject({title: 'Loading history…', caption: ''});
    expect(view.main.legend).toEqual([
      {key: 'heat', name: 'Room heating'},
      {key: 'wh', name: 'Water heating'},
      {key: 'ev', name: 'EV charging'},
      {key: 'rest', name: 'Rest of home'},
    ]);
    expect(view.donut).toMatchObject({title: 'Where it went', parts: [], rows: []});
  });

  describe('the main chart’s words', () => {
    test('today: the busiest hour of the day’s hours, and the one empty-state sentence when there is no complete hour', () => {
      expect(detail({}).main).toMatchObject({
        notice: null,
        title: 'Today, hour by hour',
        caption: 'Busiest hour: 10.0 kWh, 1:00 pm.',
      });
      expect(detail({flow: []}).main).toMatchObject({caption: '', notice: NO_HISTORY});
    });

    test('the busiest hour is the tallest bar as drawn: the devices stacked, not the grid column the devices outrun', () => {
      // the bars stack [ev, wh, heat, rest] (columns 1 to 4): 7.1 + 0.8 + 2.4 + 0 = 10.3 kWh tall over a grid hour of 3.24
      const tall: FlowRow[] = [
        [Date.parse('2026-11-07T04:00:00-05:00'), 0, 1, 2, 0.5, 3.5],
        [Date.parse('2026-11-07T04:20:00-05:00'), 7.1, 0.8, 2.4, 0, 3.24],
      ];
      expect(detail({flow: tall}).main.caption).toBe('Busiest hour: 10.3 kWh, 4:20 am.');
    });

    test('the week: the same, with the day of the hour, over the last seven days', () => {
      expect(detail({}, {range: 'week'}).main).toMatchObject({
        title: 'Last 7 days, hour by hour',
        caption: 'Busiest hour: 10.0 kWh, Sat 1:00 pm.',
      });
      expect(detail({flow: [flow[0]]}, {range: 'week'}).main.caption).toContain('Fri 3:00 pm');
    });

    test('the month: the 30 days’ split in whole kWh', () => {
      expect(detail({}, {range: 'month'}).main).toMatchObject({
        title: 'Last 30 days, day by day',
        caption: '500 kWh in 30 days: room heating 300, water heating 90, EV charging 40, rest of home 70.',
      });
    });

    test('the year: the month the heating peaked in when it passed 50 kWh, else only the reminder', () => {
      const months = (heat: number): EnergyHistoryData['monthly'] => [
        ['2026-01', {heat: 300.4, wh: 0, ev: 0, rest: 0}],
        ['2026-02', {heat, wh: 0, ev: 0, rest: 0}],
      ];
      expect(detail({monthly: months(100)}, {range: 'year'}).main).toMatchObject({
        title: 'Month by month',
        caption: 'Last 12 months. Room heating peaked in January: 300 kWh. Months with missing data look shorter.',
      });
      const quiet = detail({monthly: [['2026-01', {heat: 50, wh: 0, ev: 0, rest: 0}]]}, {range: 'year'});
      expect(quiet.main.caption).toBe('Last 12 months. Months with missing data look shorter.');
      expect(detail({monthly: []}, {range: 'year'}).main).toMatchObject({caption: '', notice: NO_HISTORY});
    });

    test('in French the words and the figures are French’s own', () => {
      expect(detail({}, {}, 'fr').main.caption).toBe('Heure la plus chargée : 10,0 kWh, 13 h.');
      expect(detail({}, {}, 'fr').main.title).toBe("Aujourd'hui, heure par heure");
      const peak = detail({monthly: [['2026-01', {heat: 300, wh: 0, ev: 0, rest: 0}]]}, {range: 'year'}, 'fr');
      expect(peak.main.caption).toBe(
        '12 derniers mois. Le chauffage a culminé en janvier : 300 kWh. Les mois avec des données manquantes paraissent plus courts.',
      );
    });
  });

  describe('no history yet: each chart card says so once', () => {
    // what the bare house's recorder replies: no hour, no day, no month, a meter that read nothing
    const blank: Partial<EnergyHistoryData> = {
      flow: [],
      daily: [],
      monthly: [],
      g30: [0, 0, 0, 0],
      totals: {today: 0, yesterday: null, d30: 0, month: 0},
    };

    test.each(['now', 'today', 'week', 'month', 'year'] as const)(
      '%s: the main chart, the Sankey, and the donut are a title and the one sentence',
      range => {
        const view = detail(blank, {range});
        expect(view.main).toMatchObject({caption: '', legend: [], notice: NO_HISTORY});
        expect(view.donut).toMatchObject({parts: [], rows: [], hint: '', notice: NO_HISTORY});
        if (range !== 'now') expect(view.sankey).toMatchObject({note: '', body: {kind: 'empty', text: NO_HISTORY}});
      },
    );

    test('in French the sentence is French’s own', () => {
      const view = detail(blank, {}, 'fr');
      expect([view.main.notice, view.donut.notice]).toEqual([NO_HISTORY_FR, NO_HISTORY_FR]);
    });

    test('with history nothing changes: no card has a notice', () => {
      const view = detail({}, {range: 'week'});
      expect([view.main.notice, view.donut.notice]).toEqual([null, null]);
    });

    test('while the history loads the cards say loading, not that there is none', () => {
      const view = detail(null);
      expect([view.main.notice, view.donut.notice]).toEqual([null, null]);
    });
  });

  test('Now is the live flow alone; every other range draws the history’s cards besides', () => {
    expect(detail({}, {range: 'now'}).live).toBe(true);
    expect(detail({}).live).toBe(true); // the tab opens on Now
    for (const range of ['today', 'week', 'month', 'year'] as const) expect(detail({}, {range}).live).toBe(false);
  });

  describe('the periods of the tab’s range', () => {
    test('now is the live flow and today’s donut; each other range is one period for both cards', () => {
      expect(periodsOf('now')).toEqual({sankey: 'live', donut: 1});
      expect(periodsOf('today')).toEqual({sankey: 1, donut: 1});
      expect(periodsOf('week')).toEqual({sankey: 7, donut: 7});
      expect(periodsOf('month')).toEqual({sankey: 30, donut: 30});
      expect(periodsOf('year')).toEqual({sankey: 365, donut: 365});
    });
  });

  describe('the Sankey', () => {
    // nine days: the two oldest are heavy and outside a week, the seven newest are the test day
    const nine = [
      ...['2026-10-29', '2026-10-30'].map(key =>
        day(key, {heat: 100, wh: 40, ev: 10, rest: 50, rooms: [100, 0, 0, 0]}),
      ),
      ...['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', today].map(key =>
        day(key),
      ),
    ];

    test('the history sheet’s notes: the heating’s and the rest’s, the furthest from usual first, never the water heater’s', () => {
      const notes = [
        {series: 'water' as const, difference: 9, score: 12},
        {series: 'rest' as const, difference: 2.5, score: 4},
        {series: 'heating' as const, difference: -7, score: -6},
      ];
      expect(detail({notes}).notes).toEqual([
        'Heating used 7.0 kWh less than usual yesterday, for a day this cold.',
        'The rest of the home used 2.5 kWh more than usual yesterday.',
      ]);
      expect(detail({}).notes).toEqual([]);
      expect(detail(null).notes).toEqual([]);
    });

    test('the tab has no control of its own: the block is a title, a note and a body', () => {
      expect(Object.keys(detail({}).sankey).sort()).toEqual(['body', 'note', 'title']);
      expect(detail({}).sankey.title).toBe('Where the power goes');
    });

    test('now: the live flow, with the live note', () => {
      const {sankey} = modelOf(testHouse(), loaded(), 'en', null, {range: 'now'}).detail;
      expect(sankey.note).toBe("Live power: the Hilo meter on the left, each device's own sensor on the right.");
      expect(sankey.body.kind).toBe('flow');
    });

    test('now without a grid reading says there is no data', () => {
      const inputs = testHouse();
      const dead = {...inputs, power: {...inputs.power, grid: 0}};
      const {t, fmt: formats, names} = depsOf(fullHouse, 'en');
      const {sankey} = energyModel(dead, null, {now: NOW, t, fmt: formats, names, language: 'en'}).detail;
      expect(sankey).toMatchObject({note: '', body: {kind: 'empty', text: 'No reading'}});
    });

    test('today: the day’s uses and rooms as ribbons, the rooms named, and the note with the day’s total', () => {
      const {sankey} = detail({}, {range: 'today'});
      // the uses are the hours the chart draws (8 + 3 + 3.04 kWh); the rooms are the day's own
      expect(sankey.note).toBe('Energy since midnight, 14.0 kWh so far.');
      expect(labelsOf(sankey).map(label => [label.name, label.value])).toEqual([
        ['Grid', '14.0 kWh'],
        ['Room heating', '8.0 kWh'],
        ['Water heating', '3.0 kWh'],
        ['Rest of home', '3.0 kWh'],
        // the day's 4, 3, 2 and 1 kWh of rooms, scaled to the hours' 8 kWh of heating
        ['Bedroom', '3.2 kWh'],
        ['Garage', '2.4 kWh'],
        ['Living room', '1.6 kWh'],
        ['Office', '0.8 kWh'],
      ]);
    });

    test('today without a day that is today, or without the history, has nothing to draw', () => {
      // no meter day for today and no hour today either: the chart has nothing, so the Sankey has nothing
      const yesterday = detail({flow: [flow[0]], daily: [day('2026-11-06')]}, {range: 'today'}).sankey;
      expect(yesterday).toMatchObject({note: '', body: {kind: 'empty', text: NO_HISTORY}});
      expect(detail({flow: [], daily: []}, {range: 'today'}).sankey.body.kind).toBe('empty');
      expect(detail(null, {range: 'today'}).sankey.body).toEqual({kind: 'empty', text: 'Loading history…'});
      expect(detail(null, {range: 'month'}).sankey.body.kind).toBe('empty');
    });

    test('the week is the last seven days of the history, in whole kWh, and the note says so', () => {
      const {sankey} = detail({daily: nine}, {range: 'week'});
      expect(sankey.note).toBe('Last 7 days, 140 kWh in all.');
      expect(labelsOf(sankey).map(label => [label.name, label.value])).toEqual([
        ['Grid', '140 kWh'],
        ['Room heating', '70 kWh'],
        ['Water heating', '28 kWh'],
        ['Rest of home', '42 kWh'],
        ['Bedroom', '28 kWh'],
        ['Garage', '21 kWh'],
        ['Living room', '14 kWh'],
        ['Office', '7 kWh'],
      ]);
    });

    test('the month is the last 30 days and the year the last 365: here, every day there is', () => {
      const month = detail({daily: nine}, {range: 'month'}).sankey;
      expect(month.note).toBe('Last 30 days, 540 kWh in all.');
      expect(labelsOf(month)[0].value).toBe('540 kWh');
      const year = detail({daily: nine}, {range: 'year'}).sankey;
      expect(year.note).toBe('Last 365 days, 540 kWh in all.');
    });

    test('nothing in the days has nothing to draw', () => {
      const none = [day('2026-11-06', {heat: 0, wh: 0, ev: 0, rest: 0, rooms: [0, 0, 0, 0]})];
      expect(detail({daily: none}, {range: 'month'}).sankey.body.kind).toBe('empty');
    });

    test('a room with nothing over the period has no ribbon', () => {
      const {sankey} = detail({daily: [day(today, {rooms: [150, 0, 0, 0]})]}, {range: 'week'});
      expect(labelsOf(sankey).map(label => label.name)).toEqual([
        'Grid',
        'Room heating',
        'Water heating',
        'Rest of home',
        'Bedroom',
      ]);
    });

    test('in French the note and the title are French', () => {
      const {sankey} = detail({daily: nine}, {range: 'week'}, 'fr');
      expect(sankey.note).toBe('7 derniers jours, 140 kWh en tout.');
      expect(sankey.title).toBe('Où va l’électricité');
    });
  });

  describe('the donut', () => {
    test('today’s four slices with a tenth of a kWh and their share of the total; now draws today’s', () => {
      const daily = [day('2026-11-06'), day(today, {heat: 120.44, wh: 55.5, ev: 8.2, rest: 300})];
      for (const range of ['now', 'today'] as const) {
        const {donut} = detail({flow: [], daily}, {range});
        expect(donut.hint).toBe(
          'Today so far. Rest of home is everything without its own power sensor, including the heat pump.',
        );
        expect(donut.parts.map(part => [part.key, part.kwh])).toEqual([
          ['heat', 120.44],
          ['wh', 55.5],
          ['ev', 8.2],
          ['rest', 300],
        ]);
        expect(donut.rows).toEqual([
          {key: 'heat', name: 'Room heating', kwh: '120.4 kWh', share: '25%'},
          {key: 'wh', name: 'Water heating', kwh: '55.5 kWh', share: '11%'},
          {key: 'ev', name: 'EV charging', kwh: '8.2 kWh', share: '2%'},
          {key: 'rest', name: 'Rest of home', kwh: '300.0 kWh', share: '62%'},
        ]);
      }
    });

    test('today reads the hours the chart draws: the donut and the Sankey, rooms scaled to the same heating', () => {
      // `flow` has two hours today: heating 2 + 6, water 1 + 2, rest 1 + 2.04, and nothing for the charger
      const totals = {today: 12.3, yesterday: 20, d30: 400, month: 100};
      const view = detail({daily: [day('2026-11-06')], totals});
      const sankey = detail({daily: [day('2026-11-06')], totals}, {range: 'today'}).sankey;
      expect(view.donut.parts.map(part => [part.key, part.kwh])).toEqual([
        ['heat', 8],
        ['wh', 3],
        ['ev', 0],
        ['rest', 3.04],
      ]);
      expect(sankey.body.kind).toBe('ribbons');
      expect(sankey.note).toContain('14.0 kWh');
      // a day's own row that disagrees with the hours does not win: the chart's hours are the figure
      const own = detail({daily: [day(today, {heat: 99})], totals}).donut.parts[0];
      expect([own.key, own.kwh]).toEqual(['heat', 8]);
      // the day's rooms (4, 3, 2, 1 of its 10 kWh of heating) are scaled to the hours' 8 kWh, so the rooms add up to the heating
      const withRooms = detail({daily: [day('2026-11-06'), day(today)], totals}, {range: 'today'}).sankey;
      const rooms = labelsOf(withRooms)
        .filter(label => ['Bedroom', 'Garage', 'Living room', 'Office'].includes(label.name))
        .map(label => label.value);
      expect(rooms).toEqual(['3.2 kWh', '2.4 kWh', '1.6 kWh', '0.8 kWh']);
    });

    describe('devices over the meter today', () => {
      // the hours stack 14.04 kWh of devices; the meter's today is the history's `totals.today`
      const note = (meter: number, range: 'now' | 'today' | 'week' = 'today') =>
        detail({totals: {today: meter, yesterday: 20, d30: 400, month: 100}}, {range}).donut.note;
      const SAID = 'Devices report more than the meter today.';

      test('the uses say so once, under Where it went, past the tolerance of 0.1 kWh and in French too', () => {
        expect(note(12)).toBe(SAID);
        expect(note(0)).toBe(SAID);
        expect(note(13.84)).toBe(SAID);
        expect(note(12, 'now')).toBe(SAID);
        const fr = detail({totals: {today: 12, yesterday: 20, d30: 400, month: 100}}, {}, 'fr');
        expect(fr.donut.note).toBe('Les appareils déclarent plus que le compteur aujourd\u2019hui.');
      });

      test('no note at exactly 0.1 kWh over, when the devices fit, or for a range of days', () => {
        expect(note(13.94)).toBe('');
        expect(note(20)).toBe('');
        expect(note(12, 'week')).toBe('');
      });
    });

    test('with no meter day and no hour today the chart, and Where it went both say there is no data', () => {
      const none = {today: 0, yesterday: null, d30: 0, month: 0};
      const view = detail({flow: [flow[0]], daily: [], totals: none});
      expect([view.main.notice, view.donut.notice]).toEqual([NO_HISTORY, NO_HISTORY]);
    });

    test('the week, the month and the year sum the last 7, 30 and 365 days, and the hint says which', () => {
      // 400 days: the oldest 35 weigh 100 kWh of heating each, and the last 365 days 10
      const days = Array.from({length: 400}, (_, index) => {
        const stamp = new Date(Date.UTC(2025, 9, 1) + index * 864e5).toISOString().slice(0, 10);
        return day(stamp, {heat: index < 35 ? 100 : 10});
      });
      const heat = (range: 'week' | 'month' | 'year') => detail({daily: days}, {range}).donut.parts[0].kwh;
      expect([heat('week'), heat('month'), heat('year')]).toEqual([70, 300, 3650]);
      expect(detail({daily: days}, {range: 'week'}).donut.hint).toMatch(/^Last 7 days\. Rest of home/);
      expect(detail({daily: days}, {range: 'month'}).donut.hint).toMatch(/^Last 30 days\. /);
      expect(detail({daily: days}, {range: 'year'}).donut.hint).toMatch(/^Last 365 days\. /);
    });

    test('today with no day that is today draws no donut but the one sentence; in French the share has a narrow space before the sign', () => {
      const old = day('2026-11-06', {heat: 1, wh: 1, ev: 1, rest: 1});
      expect(detail({flow: [flow[0]], daily: [old]}).donut).toMatchObject({
        notice: NO_HISTORY,
        parts: [],
        rows: [],
        hint: '',
      });
      expect(
        detail({flow: [], daily: [day(today, {heat: 1, wh: 1, ev: 1, rest: 1})]}, {}, 'fr').donut.rows[0],
      ).toMatchObject({
        kwh: '1,0 kWh',
        share: '25\u202f%',
      });
      expect(detail({flow: [], daily: [day(today, {heat: 1, wh: 1, ev: 1, rest: 1})]}, {}, 'fr').donut.hint).toMatch(
        /^Aujourd'hui jusqu'ici\. Le reste de la maison/,
      );
    });
  });
});

describe('the energy rings', () => {
  const ALL = {heat: true, wh: true, ev: true};
  const READINGS: RingReading[] = [
    {key: 'heat', today: 12.4, goal: {kind: 'typical', kwh: 18}},
    {key: 'wh', today: 5.12, goal: {kind: 'typical', kwh: 4}},
    {key: 'ev', today: 0, goal: {kind: 'typical', kwh: 9.6}},
  ];
  const view = (readings: RingReading[] | null, language: Language = 'en', has = ALL) => {
    const {t, fmt} = depsOf(fullHouse, language);
    return ringsView(has, readings, {t, fmt});
  };

  test('a row per use with its kWh and the percentage of a typical day, the car of a typical charging day', () => {
    const rings = view(READINGS);
    expect(rings).toMatchObject({present: true, loaded: true, title: 'Today'});
    expect(rings.rows).toEqual([
      {key: 'heat', name: 'Room heating', kwh: '12.4 kWh', short: '69%', line: '69% of a typical day (18.0 kWh)'},
      {key: 'wh', name: 'Water heating', kwh: '5.1 kWh', short: '128%', line: '128% of a typical day (4.0 kWh)'},
      {key: 'ev', name: 'EV charging', kwh: '0 kWh', short: '0%', line: '0% of a typical charging day (9.6 kWh)'},
    ]);
    expect(rings.tile).toBe('69% · 128% · 0%');
    expect(rings.label).toBe('Today, Room heating 69%, Water heating 128%, EV charging 0%');
    expect(rings.geometry?.arcs.map(arc => arc.key)).toEqual(['heat', 'wh', 'ev']);
  });

  test('in French, with the comma decimal', () => {
    const rings = view(READINGS, 'fr');
    expect(rings.title).toBe('Aujourd’hui');
    expect(rings.rows.map(row => [row.name, row.kwh, row.line])).toEqual([
      ['Chauffage des pièces', '12,4 kWh', '69\u202f% d’une journée type (18,0 kWh)'],
      ['Chauffe-eau', '5,1 kWh', '128\u202f% d’une journée type (4,0 kWh)'],
      ['Recharge VÉ', '0 kWh', '0\u202f% d’une journée de recharge type (9,6 kWh)'],
    ]);
    expect(rings.tile).toBe('69\u202f% · 128\u202f% · 0\u202f%');
  });

  test('learning and no goal say so, and the tile gives their kWh', () => {
    const rings = view([
      {key: 'heat', today: 0.1, goal: {kind: 'none'}},
      {key: 'wh', today: 0, goal: {kind: 'learning', days: 0, needed: 7}},
      {key: 'ev', today: 0, goal: {kind: 'learning', days: 1, needed: 3}},
    ]);
    expect(rings.rows.map(row => row.line)).toEqual([
      'No heating on a typical day',
      'typical day known after 7 days',
      'typical charging day known after 3 charges',
    ]);
    expect(rings.tile).toBe('0.1 kWh · 0 kWh · 0 kWh');
    expect(
      view([{key: 'wh', today: 0.2, goal: {kind: 'none'}}], 'fr', {heat: false, wh: true, ev: false}).rows[0].line,
    ).toBe('Rien une journée type');
    expect(view([{key: 'heat', today: 0.1, goal: {kind: 'none'}}], 'fr').rows[0].line).toBe(
      'Aucun chauffage une journée type',
    );
    expect(view([{key: 'ev', today: 0, goal: {kind: 'learning', days: 0, needed: 3}}], 'fr').rows[0].line).toBe(
      'journée de recharge type connue après 3 recharges',
    );
  });

  test('before the history: present, the tracks of the uses the house has and no row', () => {
    const rings = view(null, 'en', {heat: true, wh: false, ev: true});
    expect(rings).toMatchObject({present: true, loaded: false, rows: [], tile: '', label: 'Today'});
    expect(rings.geometry?.arcs.map(arc => [arc.key, arc.first])).toEqual([
      ['heat', null],
      ['ev', null],
    ]);
  });

  test('a use the config names but whose sensor the house lacks has no ring and no row', () => {
    const rings = view(READINGS, 'en', {heat: true, wh: true, ev: false});
    expect(rings.rows.map(row => row.key)).toEqual(['heat', 'wh']);
    expect(rings.geometry?.arcs).toHaveLength(2);
    expect(rings.tile).toBe('69% · 128%');
  });

  test('a house with none of the three has no rings', () => {
    expect(view(null, 'en', {heat: false, wh: false, ev: false})).toMatchObject({present: false, geometry: null});
  });

  test('the model carries the rings of the loaded history', () => {
    expect(modelOf(testHouse(), history({rings: READINGS})).rings.tile).toBe('69% · 128% · 0%');
    expect(modelOf(testHouse()).rings).toMatchObject({present: true, loaded: false});
  });
});

describe('the recorded house', () => {
  if (!recorded) {
    test.skip('main.json is not recorded yet (the owner records it, #170): the model is tested on the test house', () => {});
    return;
  }

  test.each(['en', 'fr'] as const)('gives a summary and the live flow, in %s', language => {
    const hass = fakeHass.fromFixture('main');
    const store = storeOf(hass);
    const vm = modelOf(readEnergy(hass.states, store.config, store.names), null, language);
    expect(vm.summary).not.toBe('');
    const {body} = vm.detail.sankey;
    if (body.kind !== 'flow') throw new Error('the Sankey of now is the live flow');
    expect(body.flow.nodes).toHaveLength(5);
  });
});

// One period vocabulary (#1023): the kit's word for each period it has, in both languages; `Today` (since midnight) is Energy's alone.
describe.each([
  ['en', 'Day', 'Today'],
  ['fr', 'Jour', "Aujourd'hui"],
] as const)('the period words (%s)', (language, day, today) => {
  const {t} = depsOf(fullHouse, language);
  const tabs = modelOf(testHouse(), null, language).detail.ranges;
  const label = (range: string) => tabs.find(tab => tab.range === range)?.label;

  test("the tabs say the kit's word for each period it has, Day for the last 24 hours", () => {
    expect(label('now')).toBe(day);
    expect(label('now')).toBe(t(RANGES.day.tabKey));
    for (const range of ['week', 'month', 'year'] as const) expect(label(range)).toBe(t(RANGES[range].tabKey));
  });

  test('Today is its own word and no kit word', () => {
    expect(label('today')).toBe(today);
    for (const range of Object.values(RANGES)) expect(label('today')).not.toBe(t(range.tabKey));
  });

  test('a sentence names the last 24 hours as the kit does', () => {
    expect(t(PERIOD_WORDS.now)).toBe(t(RANGES.day.labelKey));
  });
});
