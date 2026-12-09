// Home's status tiles (ADR 0076): the Home sentence cut at its seams, a Status tile (the sentence's lead) and one tile per subject, in English and French.
// The inputs are the test house's, read by `readLive`, with the one reading a case is about replaced; the items are the Status checks' own, from `runChecks`.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {runChecks, type CheckDeps} from '../../../../src/features/live/checks.ts';
import {readLive, type LiveInputs} from '../../../../src/features/live/inputs.ts';
import {homeTiles, TILES, type HomeTile} from '../../../../src/features/live/tiles.ts';
import type {SensorInputs} from '../../../../src/providers/door-motion.ts';
import {tileCard} from '../../../../src/shell/home-stack.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import * as bare from '../../../houses/bare.mjs';
import {fakeHass} from '../../fake-hass.ts';
import {fullHouse, NOW, storeOf} from '../media/support.ts';

const depsOf = (language: 'en' | 'fr'): CheckDeps => {
  const store = storeOf({...fullHouse, locale: {...fullHouse.locale, language}}, FULL_CFG);
  return {t: store.t, fmt: store.fmt, names: store.names, language: store.language};
};
const en = depsOf('en');
const fr = depsOf('fr');

const store = storeOf(fullHouse, FULL_CFG);
const house: LiveInputs = readLive(fullHouse.states, registriesOf(fullHouse), store.config, store.names, NOW);
const car = house.car!;
const idle: LiveInputs = {...house, car: {...car, charging: false}, wallbox: {...house.wallbox, power: null}};
const door = (over: Partial<SensorInputs>): SensorInputs => ({...house.sensors.find(s => s.kind === 'door')!, ...over});

const tiles = (inputs: LiveInputs, deps = en) => homeTiles(inputs, runChecks(inputs, deps).items, deps);
const words = (tile: HomeTile) => [tile.label, tile.big ? `${tile.big.value} ${tile.big.unit}` : '', tile.text];

describe('the tiles', () => {
  test('the test house: Status, Car, Doors and Lights, in the sentence’s order', () => {
    const all = tiles(house);
    expect(all.map(tile => tile.key)).toEqual(['status', 'car', 'doors', 'lights']);
    expect(all.map(words)).toEqual([
      ['Status', '', 'All good.'],
      [car.name || 'Car', '64 %', 'Charging'],
      ['Doors', '', 'All closed'],
      ['Lights', '4 on', ''],
    ]);
    expect(all[0]).toMatchObject({icon: 'check', level: null, go: {sheet: 'live.status'}});
  });

  test('in French', () => {
    expect(tiles({...idle, lights: {count: 5, on: 1}}, fr).map(words)).toEqual([
      ['État', '', 'Tout va bien.'],
      [car.name || 'Voiture', '64 %', ''],
      ['Portes', '', 'Toutes fermées'],
      ['Lumières', '1 allumée', ''],
    ]);
  });

  test('a problem: the Status tile says the lead, amber, and the doors tile counts the open door', () => {
    const open = {...idle, sensors: [door({on: true, since: NOW - 20 * 60_000})], lights: {count: 5, on: 0}};
    const [status, , doors, lights] = tiles(open);
    expect(status).toMatchObject({
      icon: 'warn',
      level: 'warn',
      text: `${en.t('live.doorOpen', {name: door({}).name})}.`,
    });
    expect(doors).toMatchObject({big: {value: '1', unit: 'open'}, text: ''});
    expect(lights).toMatchObject({big: null, text: 'All off'});
    expect(tileCard(status).tone).toBe('amber');
    expect(tileCard(doors).tone).toBeNull();
  });

  test('a Hilo challenge in its reduction leads the subjects', () => {
    const challenge = {
      ...idle,
      hilo: {
        ...idle.hilo,
        challenge: {state: 'reduction', nextEvent: {phases: {reduction_end: '2026-11-16 20:00:00'}}} as never,
      },
    };
    const [, first] = tiles(challenge);
    expect(first.key).toBe('challenge');
    expect(first.text).toMatch(/^Challenge until /);
  });

  test('the bare house (one light, nothing wrong) has no tiles, as it has no sentence', () => {
    const bareHouse = fakeHass.fromHouse(bare);
    const bareStore = storeOf(bareHouse);
    expect(tiles(readLive(bareHouse.states, registriesOf(bareHouse), bareStore.config, bareStore.names, NOW))).toEqual(
      [],
    );
  });
});

describe('each rule', () => {
  const run = (key: string, inputs: LiveInputs, eta: number | null = null, deps = en) =>
    TILES.find(rule => rule.key === key)!.run(inputs, {eta}, deps);

  test('car: its limit by the estimate while it charges, silent when it does not report or there is none', () => {
    const at = NOW + 2 * 3_600_000;
    expect(run('car', house, at)?.text).toBe(`Reaches 90% by ${en.fmt.time(at)}`);
    expect(run('car', house, at, fr)?.text).toBe(`Atteindra 90 % vers ${fr.fmt.time(at)}`);
    expect(run('car', {...idle, car: {...car, socReporting: false}})).toBeNull();
    expect(run('car', {...idle, car: null})).toBeNull();
  });

  test('challenge: silent without an end, or outside its reduction', () => {
    const challenge = (state: string, end?: string) =>
      ({
        ...idle,
        hilo: {...idle.hilo, challenge: {state, nextEvent: {phases: {reduction_end: end}}} as never},
      }) as LiveInputs;
    expect(run('challenge', challenge('reduction'))).toBeNull();
    expect(run('challenge', challenge('pre_heat', '2026-11-16 20:00:00'))).toBeNull();
  });

  test('doors and lights: silent where the house has none', () => {
    expect(run('doors', {...idle, sensors: []})).toBeNull();
    expect(run('lights', {...idle, lights: null})).toBeNull();
  });
});

describe('as the smart stack’s cards', () => {
  test('a tile is a card that takes its turn: its key, its figure and its words, no footer', () => {
    const [, carTile] = tiles(house);
    expect(tileCard(carTile)).toEqual({
      key: 'status:car',
      tone: null,
      filler: false,
      icon: 'car',
      label: carTile.label,
      color: 'var(--c-ev)',
      right: '',
      go: {sheet: 'car.detail'},
      name: '',
      body: [
        {kind: 'big', value: '64', unit: '%'},
        {kind: 'mid', text: 'Charging'},
      ],
      foot: '',
    });
  });
});
