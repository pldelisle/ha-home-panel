// The Home sentence (spec 33): the lead from the Status checks' items and the chain of clauses, in English and French. The inputs are the
// test house's, read by `readLive`, with the one reading a case is about replaced; the items are the Status checks' own, from `runChecks`.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {runChecks, type CheckDeps, type CheckItem} from '../../../../src/features/live/checks.ts';
import {readLive, type LiveInputs} from '../../../../src/features/live/inputs.ts';
import {CLAUSES, homeSentence, MAX_CLAUSES, sentenceLead} from '../../../../src/features/live/sentence.ts';
import type {SensorInputs} from '../../../../src/providers/door-motion.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import * as bare from '../../../houses/bare.mjs';
import {fakeHass} from '../../fake-hass.ts';
import {fullHouse, NOW, storeOf} from '../media/support.ts';

const bareHouse = fakeHass.fromHouse(bare);

const depsOf = (language: 'en' | 'fr'): CheckDeps => {
  const store = storeOf({...fullHouse, locale: {...fullHouse.locale, language}}, FULL_CFG);
  return {t: store.t, fmt: store.fmt, names: store.names, language: store.language};
};
const en = depsOf('en');
const fr = depsOf('fr');

const store = storeOf(fullHouse, FULL_CFG);
/** The test house: the car charging at 64% towards 90%, a front door closed, lights, nothing to check. */
const house: LiveInputs = readLive(fullHouse.states, registriesOf(fullHouse), store.config, store.names, NOW);
const car = house.car!;
/** The car plugged in but not charging. */
const idle: LiveInputs = {...house, car: {...car, charging: false}, wallbox: {...house.wallbox, power: null}};

const sentence = (inputs: LiveInputs, deps = en) => homeSentence(inputs, runChecks(inputs, deps).items, deps);
const item = (over: Partial<CheckItem>): CheckItem => ({
  level: 'warn',
  title: 'Wallbox offline',
  line: '',
  key: 'x',
  ...over,
});
const door = (over: Partial<SensorInputs>): SensorInputs => ({...house.sensors.find(s => s.kind === 'door')!, ...over});

describe('the lead', () => {
  test('no item: "All good."', () => {
    expect(sentenceLead([], en.t)).toEqual({text: 'All good.', item: null});
    expect(sentenceLead([], fr.t).text).toBe('Tout va bien.');
  });

  test("one item: its title, with the sentence's full stop", () => {
    const one = item({});
    expect(sentenceLead([one], en.t)).toEqual({text: 'Wallbox offline.', item: one});
    expect(sentenceLead([item({title: 'Wallbox hors ligne'})], fr.t).text).toBe('Wallbox hors ligne.');
  });

  test('a title that already ends a sentence is not given a second mark', () => {
    expect(sentenceLead([item({title: 'Check the alarm!'})], en.t).text).toBe('Check the alarm.');
    expect(sentenceLead([item({title: 'Server down.'})], en.t).text).toBe('Server down.');
  });

  test('a critical item behind a warning leads, and the others are counted', () => {
    const crit = item({level: 'crit', title: 'Heat pump offline', key: 'hp'});
    expect(sentenceLead([item({}), crit], en.t)).toEqual({
      text: 'Heat pump offline, and 1 other thing needs attention.',
      item: crit,
    });
    expect(sentenceLead([item({}), item({title: 'Thermopompe hors ligne', level: 'crit'})], fr.t).text).toBe(
      'Thermopompe hors ligne, et 1 autre élément demande votre attention.',
    );
  });

  test('three items: the first and "2 other things"', () => {
    const three = [item({title: 'Tire pressure low'}), item({}), item({title: 'Car unlocked'})];
    expect(sentenceLead(three, en.t).text).toBe('Tire pressure low, and 2 other things need attention.');
    expect(sentenceLead(three, fr.t).text).toBe('Tire pressure low, et 2 autres éléments demandent votre attention.');
  });
});

describe('the clauses', () => {
  const run = (key: string, inputs: LiveInputs, context: {eta: number | null; lead: CheckItem | null}, deps = en) =>
    CLAUSES.find(clause => clause.key === key)!.run(inputs, context, deps);
  const none = {eta: null, lead: null};

  test('are, in order, the challenge, the car, the doors and the lights; three at most', () => {
    expect(CLAUSES.map(clause => clause.key)).toEqual(['challenge', 'car', 'doors', 'lights']);
    expect(MAX_CLAUSES).toBe(3);
  });

  test('car: charging with an estimate, without one, not charging, not reporting, absent', () => {
    const at = NOW + 2 * 3_600_000;
    expect(run('car', house, {eta: at, lead: null})).toBe(`car reaches 90% by ${en.fmt.time(at)}`);
    expect(run('car', house, {eta: at, lead: null}, fr)).toBe(`la voiture atteindra 90 % vers ${fr.fmt.time(at)}`);
    expect(run('car', house, none)).toBe('car charging, at 64%');
    expect(run('car', house, none, fr)).toBe('la voiture en recharge, à 64 %');
    expect(run('car', idle, none)).toBe('car at 64%');
    expect(run('car', idle, none, fr)).toBe('la voiture à 64 %');
    expect(run('car', {...idle, car: {...car, socReporting: false}}, none)).toBeNull();
    expect(run('car', {...idle, car: null}, none)).toBeNull();
  });

  test('doors: closed, how many are open, silent when the lead is an open door or the house has none', () => {
    expect(run('doors', house, none)).toBe('doors closed');
    expect(run('doors', house, none, fr)).toBe('portes fermées');
    const open = {...house, sensors: [door({on: true}), door({id: 'binary_sensor.back_door', on: true})]};
    expect(run('doors', open, none)).toBe('2 doors open');
    expect(run('doors', {...house, sensors: [door({on: true})]}, none, fr)).toBe('1 porte ouverte');
    expect(run('doors', open, {eta: null, lead: item({key: 'door:binary_sensor.front_door'})})).toBeNull();
    expect(run('doors', {...house, sensors: house.sensors.filter(s => s.kind !== 'door')}, none)).toBeNull();
  });

  test('lights: off, how many are on, silent with no light tile', () => {
    expect(run('lights', {...house, lights: {count: 5, on: 0}}, none)).toBe('lights off');
    expect(run('lights', {...house, lights: {count: 5, on: 0}}, none, fr)).toBe('lumières éteintes');
    expect(run('lights', {...house, lights: {count: 5, on: 2}}, none)).toBe('2 lights on');
    expect(run('lights', {...house, lights: {count: 5, on: 1}}, none, fr)).toBe('1 lumière allumée');
    expect(run('lights', {...house, lights: null}, none)).toBeNull();
  });

  test('challenge: in its reduction, until its end; silent otherwise', () => {
    const end = '2026-11-16 20:00:00';
    const challenge = (state: string) => ({
      ...house,
      hilo: {...house.hilo, challenge: {state, nextEvent: {phases: {reduction_end: end}}} as never},
    });
    const at = Date.parse(end.replace(' ', 'T'));
    expect(run('challenge', challenge('reduction'), none)).toBe(`Hilo challenge until ${en.fmt.time(at)}`);
    expect(run('challenge', challenge('on'), none, fr)).toBe(`défi Hilo jusqu’à ${fr.fmt.time(at)}`);
    expect(run('challenge', challenge('pre_heat'), none)).toBeNull();
    expect(run('challenge', house, none)).toBeNull();
  });
});

describe('homeSentence', () => {
  test('all clear with three clauses, in English and French', () => {
    const lit = {...idle, lights: {count: 5, on: 2}};
    expect(sentence(lit)).toBe('All good. Car at 64%, doors closed, 2 lights on.');
    expect(sentence(lit, fr)).toBe('Tout va bien. La voiture à 64 %, portes fermées et 2 lumières allumées.');
  });

  test('the test house as it is: the car charging with no estimate (no battery size, no Ford estimate), four lights on, as the capsule counts them', () => {
    expect(house.lights).toEqual({count: 5, on: 4});
    expect(sentence(house)).toBe('All good. Car charging, at 64%, doors closed, 4 lights on.');
    expect(sentence(house, fr)).toBe(
      'Tout va bien. La voiture en recharge, à 64 %, portes fermées et 4 lumières allumées.',
    );
  });

  test('one warning item leads the clauses', () => {
    const problem = {...idle, wallbox: {...idle.wallbox, status: null}, lights: {count: 5, on: 0}};
    expect(sentence(problem)).toBe('Wallbox offline. Car at 64%, doors closed, lights off.');
  });

  test('a door open for twenty minutes leads, and the doors clause is silent', () => {
    const open = {...idle, sensors: [door({on: true, since: NOW - 20 * 60_000})], lights: {count: 5, on: 0}};
    expect(sentence(open)).toBe(`${en.t('live.doorOpen', {name: door({}).name})}. Car at 64%, lights off.`);
  });

  test('four clauses apply: the lights are dropped', () => {
    const four = {
      ...idle,
      hilo: {
        ...idle.hilo,
        challenge: {state: 'reduction', nextEvent: {phases: {reduction_end: '2026-11-16 20:00:00'}}} as never,
      },
      lights: {count: 5, on: 2},
    };
    expect(sentence(four)).toMatch(/^All good\. Hilo challenge until .+, car at 64%, doors closed\.$/);
  });

  test('the bare house (one light, nothing wrong) has no sentence', () => {
    const bareStore = storeOf(bareHouse);
    const inputs = readLive(bareHouse.states, registriesOf(bareHouse), bareStore.config, bareStore.names, NOW);
    expect(inputs.lights).not.toBeNull();
    expect(sentence(inputs)).toBeNull();
  });

  test('a house with only lights and a problem: the lead and one clause', () => {
    const lightsOnly = {
      ...idle,
      car: null,
      sensors: [],
      wallbox: {...idle.wallbox, status: null},
      lights: {count: 1, on: 1},
    };
    expect(sentence(lightsOnly)).toBe('Wallbox offline. 1 light on.');
  });

  test('an item and no clause: the lead alone', () => {
    const bare = {...idle, car: null, sensors: [], lights: null, wallbox: {...idle.wallbox, status: null}};
    expect(sentence(bare)).toBe('Wallbox offline.');
  });
});
