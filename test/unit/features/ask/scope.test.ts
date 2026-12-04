// The Ask scope (spec 36, "The scope"): what a surface names, resolved over the full test house's own catalog; the one-entry catalog a scoped question is planned with; the plan the sheet opens
// on for each kind and range; and the three questions it suggests about the sensor, in English and French.
import {describe, expect, test} from 'vitest';
import {askCatalog, type CatalogEntry} from '../../../../src/features/ask/catalog.ts';
import {openingPlan, resolveScope, scopedCatalog, scopedSuggestions} from '../../../../src/features/ask/scope.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {doorMotionSensors} from '../../../../src/providers/door-motion.ts';
import {personEntities} from '../../../../src/providers/people.ts';
import {powerNow} from '../../../../src/providers/power.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const catalogOf = (language: 'en' | 'fr' = 'en', panelConfig: unknown = FULL_CFG) => {
  const store = storeOf({...fullHouse, locale: {language}}, panelConfig);
  const registries = registriesOf(fullHouse);
  const catalog = askCatalog(
    {
      power: powerNow(fullHouse.states, store.config),
      states: fullHouse.states,
      registries,
      sensors: doorMotionSensors(fullHouse.states, registries, store.names),
      people: personEntities(fullHouse.states, store.config.people),
    },
    {names: store.names, t: store.t, language},
    store.config,
  );
  return {catalog, t: store.t};
};

describe('resolveScope', () => {
  const {catalog} = catalogOf();

  test("a room's temperature sensor is the room's entry", () => {
    expect(resolveScope(catalog, {entity: 'sensor.office_temperature'})).toMatchObject({
      key: 'temp.office',
      name: 'Office',
      kind: 'measure',
    });
  });

  test("the car's charger is a power and a meter: the kind a surface gives picks one, and with none the first in catalog order", () => {
    expect(resolveScope(catalog, {entity: 'sensor.charger_power', kind: 'meter'})).toMatchObject({key: 'energy.car'});
    expect(resolveScope(catalog, {entity: 'sensor.charger_power', kind: 'measure'})).toMatchObject({key: 'power.ev'});
    expect(resolveScope(catalog, {entity: 'sensor.charger_power'})?.key).toBe('power.ev');
  });

  test('a door is a binary entry', () => {
    expect(resolveScope(catalog, {entity: 'binary_sensor.front_door', kind: 'binary'})).toMatchObject({
      key: 'door.living_room',
    });
  });

  test('an entity the catalog does not hold, a kind it is not, and an excluded one are no scope', () => {
    expect(resolveScope(catalog, {entity: 'sensor.attic_temperature'})).toBeNull();
    expect(resolveScope(catalog, {entity: 'sensor.office_temperature', kind: 'meter'})).toBeNull();
    const excluded = catalogOf('en', {...FULL_CFG, ask: {entity: 'ai_task.x', exclude: ['sensor.office_temperature']}});
    expect(resolveScope(excluded.catalog, {entity: 'sensor.office_temperature'})).toBeNull();
  });
});

describe('scopedCatalog', () => {
  const {catalog} = catalogOf();

  test('holds the one entry and the entities behind it, and nothing was cut from it', () => {
    const office = resolveScope(catalog, {entity: 'sensor.office_temperature'})!;
    const scoped = scopedCatalog(catalog, office);
    expect(scoped.entries).toEqual([office]);
    expect([...scoped.entityOf]).toEqual([['temp.office', ['sensor.office_temperature']]]);
    expect(scoped.omitted).toBe(0);
    expect(scoped.fromPower).toBeUndefined();
  });

  test("keeps a power meter's flag, so its means are still turned into kWh", () => {
    const car = resolveScope(catalog, {entity: 'sensor.charger_power', kind: 'meter'})!;
    expect([...(scopedCatalog(catalog, car).fromPower ?? [])]).toEqual(['energy.car']);
  });

  test('an entry the map does not hold has no entities', () => {
    const lost: CatalogEntry = {key: 'temp.lost', name: 'Lost', kind: 'measure', unit: '°'};
    expect(scopedCatalog(catalog, lost).entityOf.get('temp.lost')).toEqual([]);
  });
});

describe('openingPlan', () => {
  const office: CatalogEntry = {key: 'temp.office', name: 'Office', kind: 'measure', unit: '°'};
  const house: CatalogEntry = {key: 'energy.house', name: 'House energy', kind: 'meter', unit: 'kWh'};
  const door: CatalogEntry = {key: 'door.living_room', name: 'Front door', kind: 'binary', unit: ''};

  test("a measure or a meter: against the period before, over the surface's range, the last 7 days with none", () => {
    expect(openingPlan(office, 'day')).toEqual({
      form: 'compare',
      sensor: 'temp.office',
      period: 'last_24h',
      against: 'previous',
    });
    expect(openingPlan(office, 'week')).toMatchObject({period: 'last_7_days'});
    expect(openingPlan(house, 'month')).toEqual({
      form: 'compare',
      sensor: 'energy.house',
      period: 'last_30_days',
      against: 'previous',
    });
    expect(openingPlan(house, 'year')).toMatchObject({period: 'last_365_days'});
    expect(openingPlan(house, undefined)).toMatchObject({period: 'last_7_days'});
  });

  test('a binary sensor: the moments it was on, at most the last 7 days', () => {
    expect(openingPlan(door, 'day')).toEqual({
      form: 'moments',
      sensor: 'door.living_room',
      period: 'last_24h',
      test: {on: true},
      longerThanMin: null,
    });
    expect(openingPlan(door, 'week')).toMatchObject({period: 'last_7_days'});
    expect(openingPlan(door, 'month')).toMatchObject({period: 'last_7_days'});
    expect(openingPlan(door, 'year')).toMatchObject({period: 'last_7_days'});
    expect(openingPlan(door, undefined)).toMatchObject({period: 'last_7_days'});
  });
});

describe('scopedSuggestions', () => {
  const {t} = catalogOf();
  const french = catalogOf('fr').t;
  const office: CatalogEntry = {key: 'temp.office', name: 'Office', kind: 'measure', unit: '°'};
  const house: CatalogEntry = {key: 'energy.house', name: 'House energy', kind: 'meter', unit: 'kWh'};
  const door: CatalogEntry = {key: 'door.living_room', name: 'Front door', kind: 'binary', unit: ''};

  test('a measure: is today usual, the week against the week before, and its line over 30 days', () => {
    expect(scopedSuggestions(office, t)).toEqual([
      {text: 'Is this usual?', plan: {form: 'compare', sensor: 'temp.office', period: 'today', against: 'usual'}},
      {
        text: 'Against the week before?',
        plan: {form: 'compare', sensor: 'temp.office', period: 'last_7_days', against: 'previous'},
      },
      {
        text: 'How did it vary over the last 30 days?',
        plan: {form: 'series', sensor: 'temp.office', period: 'last_30_days'},
      },
    ]);
  });

  test('a meter: the same two comparisons, then its total over 30 days', () => {
    expect(scopedSuggestions(house, t).map(suggestion => suggestion.text)).toEqual([
      'Is this usual?',
      'Against the week before?',
      'How much over the last 30 days?',
    ]);
    expect(scopedSuggestions(house, t)[2].plan).toEqual({
      form: 'total',
      sensor: 'energy.house',
      period: 'last_30_days',
    });
  });

  test('a binary sensor: its moments yesterday, this week, and this week longer than 10 minutes', () => {
    expect(scopedSuggestions(door, t)).toEqual([
      {
        text: 'When yesterday?',
        plan: {form: 'moments', sensor: 'door.living_room', period: 'yesterday', test: {on: true}, longerThanMin: null},
      },
      {
        text: 'When this week?',
        plan: {form: 'moments', sensor: 'door.living_room', period: 'this_week', test: {on: true}, longerThanMin: null},
      },
      {
        text: 'Longer than 10 minutes this week?',
        plan: {form: 'moments', sensor: 'door.living_room', period: 'this_week', test: {on: true}, longerThanMin: 10},
      },
    ]);
  });

  test('in French', () => {
    expect(scopedSuggestions(office, french).map(suggestion => suggestion.text)).toEqual([
      'Est-ce habituel ?',
      'Par rapport à la semaine précédente ?',
      'Comment a-t-il varié ces 30 derniers jours ?',
    ]);
  });
});
