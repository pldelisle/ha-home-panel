// The Thread signal's view models (spec 56): the tile, the card, the sheet in its three arrangements and the device sheet, over the Thread test house at its fixed instant, in English and in Québec French.
// A model is a pure function: no store, no clock (`now` is given), the catalog and formats as arguments.
import {describe, expect, test} from 'vitest';
import {fakeHass} from '../../fake-hass.ts';
import {depsOf, NOW, readingOf, type Language} from '../media/support.ts';
import * as threadHouse from '../../../houses/thread.mjs';
import {NAMEABLE_HUB, UNNAMED_HUB} from '../../../houses/thread.mjs';
import {threadRssi, type ThreadInputs} from '../../../../src/providers/thread-rssi.ts';
import {
  CARD_ROWS,
  meterStrip,
  signalsOf,
  threadCard,
  threadDevice,
  threadSheet,
  threadTile,
  type ThreadMode,
} from '../../../../src/features/network/thread/model.ts';
import {MINUTE_MS} from '../../../../src/core/figures.ts';

const hass = fakeHass.fromHouse(threadHouse);
const inputsOf = (names: Record<string, string> = {}): ThreadInputs => {
  const {states, registries, names: display} = readingOf(hass);
  return threadRssi(states, registries, display, {network: {thread: {names}}}) as ThreadInputs;
};
const depsIn = (language: Language) => ({...depsOf(hass, language), now: NOW});
const en = depsIn('en');
const fr = depsIn('fr');
const inputs = inputsOf();
const sheet = (
  mode: ThreadMode,
  extra: {issues?: boolean; query?: string; isAdmin?: boolean} = {},
  deps = en,
  from = inputs,
) => threadSheet(from, {mode, issues: false, query: '', isAdmin: false, ...extra}, deps)!;
const titles = (view: ReturnType<typeof sheet>) => view.groups.map(group => group.title);

describe('the tile', () => {
  test('is null for a house without the integration', () => {
    expect(threadTile(null, en)).toBeNull();
    expect(threadCard(null, en)).toBeNull();
    expect(threadSheet(null, {mode: 'router', issues: false, query: '', isAdmin: false}, en)).toBeNull();
  });

  test('says Fair with the worst problem and a meter of the counts, in both languages', () => {
    const tile = threadTile(inputs, en)!;
    expect(tile).toMatchObject({
      state: 'fair',
      word: 'Fair',
      line: 'Thread · 1 weak link',
      color: 'var(--warn)',
      meterWords: '3 good, 3 fair, 1 weak, 1 not answering',
      aria: 'Thread: Fair. Thread · 1 weak link',
    });
    expect(tile.meter.map(part => [part.rating, part.n])).toEqual([
      ['good', 3],
      ['fair', 3],
      ['weak', 1],
      ['silent', 1],
    ]);
    expect(threadTile(inputs, fr)).toMatchObject({word: 'Moyen', line: 'Thread · 1 lien faible'});
  });

  test('the meter is a strip of segments the width of their counts', () => {
    const strip = meterStrip(threadTile(inputs, en)!.meter);
    expect(strip.segments.map(segment => (segment.to - segment.from) / MINUTE_MS)).toEqual([3, 3, 1, 1]);
  });
});

describe('the card', () => {
  const card = threadCard(inputs, en)!;

  test('counts the devices and the border routers, and says when it was read', () => {
    expect(card).toMatchObject({
      title: 'Thread',
      sub: '10 devices · 2 border routers · read 1 min ago',
      issues: 5,
      seeAll: 'See all 10 devices',
    });
    expect(card.figures.map(figure => [figure.id, figure.n, figure.label])).toEqual([
      ['good', 3, 'Good links'],
      ['fair', 3, 'Fair links'],
      ['weak', 1, 'Weak link'],
      ['silent', 1, 'Not answering'],
    ]);
  });

  test('lists what needs attention, the ones not answering first and then the weakest, at most four rows', () => {
    expect(CARD_ROWS).toBe(4);
    expect(card.rows.map(row => row.name)).toEqual(['Side door', 'Garage door sensor', 'Bureau lamp', 'Hall motion']);
    expect(card.allGood).toBeNull();
  });

  test('a row says the device, its room, its parent, both readings and the errors; a weak one is a sentence, never colour alone', () => {
    const garage = card.rows[1];
    expect(garage).toMatchObject({
      sub: 'Garage · Sleepy',
      rating: 'weak',
      bars: 1,
      heard: '-89',
      heardBy: '-86',
      error: '13 % errors',
      errorHigh: true,
      peer: 'Bureau lamp',
      parent: true,
      aria: 'Weak signal, -89 dBm heard by Garage door sensor, -86 dBm heard by Bureau lamp',
    });
  });

  test('a device that does not answer says when it was last heard, and has no bars', () => {
    expect(card.rows[0]).toMatchObject({
      silent: true,
      bars: 0,
      lastHeard: 'Last heard 3 h ago',
      aria: 'Side door, Not answering, Last heard 3 h ago',
    });
  });

  test('in Québec French', () => {
    const view = threadCard(inputs, fr)!;
    expect(view.sub).toMatch(/^10 appareils · 2 routeurs de périphérie · lu /);
    expect(view.seeAll).toBe('Voir les 10 appareils');
    expect(view.rows[0].lastHeard).toBe('Entendu il y a 3 h');
    expect(view.figures.map(figure => figure.label)).toEqual([
      'Liens bons',
      'Liens moyens',
      'Lien faible',
      'Ne répond pas',
    ]);
  });

  test('with nothing to attend to the list is one line', () => {
    const calm = {
      ...inputs,
      nodes: inputs.nodes.filter(node => node.name === 'Kitchen bulb' || node.name === 'Front door'),
    };
    expect(threadCard(calm, en)).toMatchObject({allGood: 'Every link is good', rows: [], issues: 0});
    expect(threadCard(calm, fr)?.allGood).toBe('Tous les liens sont bons');
  });
});

describe('the sheet', () => {
  test('by router: the border routers first, then the routers somebody’s parent, each with its children', () => {
    const view = sheet('router');
    expect(view.sub).toBe('10 devices, grouped by the router they hear');
    expect(titles(view)).toEqual([
      'Border router ·3a1f',
      'Border router ·90b2',
      'Bureau lamp',
      'Den speaker',
      'Hall repeater',
      'Other devices',
    ]);
    const group = (title: string) => view.groups.find(entry => entry.title === title)!;
    // the children of a router come from their own parent links: the integration never lists them among the router's
    expect(group('Bureau lamp').rows.map(row => row.name)).toEqual([
      'Attic sensor',
      'Den speaker',
      'Garage door sensor',
      'Hall repeater',
    ]);
    expect(group('Hall repeater').rows.map(row => row.name)).toEqual([
      'Bureau lamp',
      'Den speaker',
      'Front door',
      'Hall motion',
    ]);
    expect(group('Border router ·3a1f').nameable).toBeNull();
  });

  test('an admin can name an unnamed border router, a person who is not cannot, and a named one is shown by its name', () => {
    const asAdmin = sheet('router', {isAdmin: true});
    expect(
      asAdmin.groups
        .filter(group => group.nameable)
        .map(group => group.nameable?.address)
        .sort(),
    ).toEqual([NAMEABLE_HUB, UNNAMED_HUB].sort());
    expect(sheet('router').groups.every(group => group.nameable === null)).toBe(true);
    const named = sheet('router', {isAdmin: true}, en, inputsOf({[NAMEABLE_HUB]: 'Hall hub'}));
    expect(titles(named)).toContain('Hall hub');
    expect(named.groups.find(group => group.title === 'Hall hub')?.nameable).toBeNull();
  });

  test('weakest first: one list, the devices that do not answer, then the weakest reading', () => {
    const view = sheet('weakest');
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0].rows.slice(0, 2).map(row => row.name)).toEqual(['Side door', 'Garage door sensor']);
    expect(view.groups[0].rows.map(row => row.name)).toContain('Garage door sensor');
  });

  test('rooms: a group for each room, in the house’s language', () => {
    expect(titles(sheet('rooms'))).toEqual(expect.arrayContaining(['Garage', 'Kitchen', 'Office']));
  });

  test('Issues keeps the devices that need attention; a search keeps the names it finds, whatever the case or the accents', () => {
    const issues = sheet('weakest', {issues: true});
    expect(issues.issues.count).toBe(5);
    expect(issues.groups[0].rows.map(row => row.name)).toEqual([
      'Side door',
      'Garage door sensor',
      'Bureau lamp',
      'Hall motion',
      'Den speaker',
    ]);
    expect(sheet('weakest', {query: 'GARAGE'}).groups[0].rows.map(row => row.name)).toEqual(['Garage door sensor']);
    const none = sheet('weakest', {query: 'zzz'});
    expect(none.groups.flatMap(group => group.rows)).toEqual([]);
    expect(none.empty).toBe('No device matches');
  });

  test('the words: three arrangements and the legend', () => {
    const view = sheet('router', {}, fr);
    expect(view.modes.map(mode => mode.label)).toEqual(['Par routeur', 'Plus faibles d’abord', 'Pièces']);
    expect(view.legend.map(entry => entry.label)).toEqual(['≥\u00a0−75', '−76…−85', '<\u00a0−85\u00a0dBm']);
  });
});

describe('the device sheet', () => {
  const device = (key: string, peerId: string | null = null, deps = en, isAdmin = false) =>
    threadDevice(inputs, key, peerId, {...deps, isAdmin})!;

  test('is null for a device the house does not have', () => {
    expect(threadDevice(inputs, 'n_nobody', null, {...en, isAdmin: false})).toBeNull();
    expect(threadDevice(null, 'n_garage_door_sensor', null, {...en, isAdmin: false})).toBeNull();
  });

  test('says both directions of the link, each rated by what that side heard', () => {
    const view = device('n_garage_door_sensor');
    expect(view).toMatchObject({
      title: 'Garage door sensor',
      sub: 'Garage · Sleepy end device · Thread',
      silent: null,
      peer: 'n_bureau_lamp',
    });
    expect(view.cards.map(card => [card.label, card.value, card.unit, card.word, card.rating])).toEqual([
      ['Garage door sensor hears Bureau lamp', '-89', 'dBm', 'Weak', 'weak'],
      ['Bureau lamp hears Garage door sensor', '-86', 'dBm', 'Weak', 'weak'],
    ]);
    expect(view.facts.map(fact => fact.id)).toEqual(['parent', 'lqi', 'errors', 'read']);
    expect(view.facts.find(fact => fact.id === 'errors')).toMatchObject({high: true, values: ['13 % errors']});
  });

  test('the chart reads the two signal sensors of the link, when the house has both', () => {
    expect(device('n_garage_door_sensor').signals).toEqual({
      heard: 'sensor.garage_door_sensor_thread_heard',
      heardBy: 'sensor.garage_door_sensor_thread_heard_by',
    });
    expect(device('n_front_door').signals).toBeNull();
  });

  test("an end device's current sensors (no peer) stand for its first link even when its parent is not confirmed; a router has none", () => {
    const link = {...inputs.nodes.find(node => node.id === 'n_garage_door_sensor')!.links[0], parent: false};
    const signals = [
      {id: 'sensor.a', nodeId: 'n_x', metric: 'rssi' as const, peerId: null},
      {id: 'sensor.b', nodeId: 'n_x', metric: 'reverse_rssi' as const, peerId: null},
    ];
    expect(signalsOf({signals}, {id: 'n_x', role: 'sleepy', links: [link]}, link)).toEqual({
      heard: 'sensor.a',
      heardBy: 'sensor.b',
    });
    expect(signalsOf({signals}, {id: 'n_x', role: 'router', links: [link]}, link)).toBeNull();
    const second = {...link, peerId: 'n_other'};
    expect(signalsOf({signals}, {id: 'n_x', role: 'sleepy', links: [link, second]}, second)).toBeNull();
  });

  test('a router with several peers lists them weakest first, and the peer asked for chooses the link and its sensors', () => {
    const first = device('n_hall_repeater');
    expect(first.peers.map(peer => peer.label)).toEqual(['Bureau lamp', 'Border router ·90b2', 'Den speaker']);
    expect(first.peers[0].id).toBe(first.peer);
    const chosen = device('n_hall_repeater', 'n_bureau_lamp');
    expect(chosen.peer).toBe('n_bureau_lamp');
    expect(chosen.signals).toEqual({
      heard: 'sensor.hall_repeater_thread_heard_bureau_lamp',
      heardBy: 'sensor.hall_repeater_thread_heard_by_bureau_lamp',
    });
  });

  test('a device that does not answer says so and since when, and has no cards', () => {
    expect(device('n_side_door')).toMatchObject({silent: 'Not answering. Last heard 3 h ago'});
  });

  test('only an admin gets the link to the device in Home Assistant', () => {
    expect(device('n_garage_door_sensor').haPath).toBeNull();
    expect(device('n_garage_door_sensor', null, en, true).haPath).toBe('/config/devices/device/t_garage');
  });

  test('in Québec French', () => {
    const view = device('n_garage_door_sensor', null, fr);
    expect(view.cards[0].label).toBe('Garage door sensor entend Bureau lamp');
    expect(view.facts[0].label).toBe('Parent');
    expect(view.chartTitle).toBe('Dernières 24 heures');
  });
});
