// The Lights commands as tables: each intent's inputs to the calls it makes, one row per branch of the legacy `lightCmd` and `linkTo`.
import {describe, expect, test} from 'vitest';
import type {Command} from '../../../../src/core/commands.ts';
import {
  allOff,
  isAdapting,
  isNight,
  lightsOn,
  link,
  pairOf,
  setAdapt,
  setBrightness,
  setColorTemp,
  setColour,
  setNight,
  toggleArea,
  toggleOne,
  type CommandTile,
} from '../../../../src/features/lights/commands.ts';
import {readLights} from '../../../../src/features/lights/inputs.ts';
import {LINK_CFG} from '../../../e2e/houses.ts';
import {fullHouse, readingOf, storeOf} from '../media/support.ts';

type Mode = 'auto' | 'manual' | 'night' | 'off' | 'none';
interface Spec {
  key?: string;
  ids?: string[];
  on?: string[];
  mode?: Mode;
  /** Night only: the sleep mode on while the switch is off. */
  nightAlone?: boolean;
  /** The brightness and colour twins: on (the default), off, or missing from the house. */
  brightness?: 'on' | 'off' | 'none';
  colour?: 'on' | 'off' | 'none';
  br?: number;
  k?: number | null;
  tunable?: string[];
  colourable?: string[];
  link?: CommandTile['link'];
  /** Lights whose colour-temperature range is not 2000 to 6500 K. */
  ranges?: Record<string, {min: number; max: number}>;
}

/** A tile from a few facts: its lights `<key>_1` and `<key>_2`, which are on, its mode and its colour. */
function tile({
  key = 'den',
  ids,
  on = [],
  mode = 'none',
  nightAlone = false,
  brightness = 'on',
  colour = 'on',
  br = 50,
  k = null,
  tunable,
  colourable = [],
  link = null,
  ranges = {},
}: Spec = {}): CommandTile {
  const lights = ids ?? [`light.${key}_1`, `light.${key}_2`];
  const al = mode === 'none' ? null : `switch.adaptive_lighting_${key}`;
  const alOn = mode !== 'off' && mode !== 'none' && !nightAlone;
  const nightOn = mode === 'night' || nightAlone;
  return {
    key,
    ids: lights,
    al,
    link,
    mode: {
      alOn,
      nightSwitch: al && `${al}_sleep_mode`,
      nightOn,
      brightnessSwitch: al && brightness !== 'none' ? `${al}_adapt_brightness` : null,
      brightnessOn: brightness === 'none' ? alOn : brightness === 'on',
      colourSwitch: al && colour !== 'none' ? `${al}_adapt_color` : null,
      colourOn: colour === 'none' ? alOn : colour === 'on',
      manual: mode === 'manual',
      auto: alOn && mode !== 'manual',
      mode: '',
    },
    state: {
      on,
      any: on.length > 0,
      avail: true,
      br,
      ct: null,
      k,
      tint: '',
      tunable: tunable ?? lights,
      colourable,
      hs: null,
      limits: Object.fromEntries((tunable ?? lights).map(id => [id, ranges[id] ?? {min: 2000, max: 6500}])),
      white: null,
    },
  };
}

const calls = (commands: Command[]) =>
  commands.map(({domain, service, data, done}) => [`${domain}.${service}`, data, ...(done ? [done.key] : [])]);
const WITH = {manualControl: true};
const WITHOUT = {manualControl: false};

describe('allOff, toggleOne, toggleArea', () => {
  test('All off turns off every lit light at once, and does nothing when none is lit', () => {
    expect(calls(allOff([tile({on: ['light.den_1']}), tile({key: 'attic', on: ['light.attic_2']})]))).toEqual([
      ['light.turn_off', {entity_id: ['light.den_1', 'light.attic_2']}],
    ]);
    expect(allOff([tile()])).toEqual([]);
  });

  test('a chip toggles its bulb; a tile switches its pair by its own lights', () => {
    expect(calls(toggleOne('light.den_1'))).toEqual([['light.toggle', {entity_id: 'light.den_1'}]]);
    const lit = tile({on: ['light.den_1']});
    const dark = tile({key: 'attic'});
    expect(calls(toggleArea([lit, dark]))).toEqual([
      ['light.turn_off', {entity_id: ['light.den_1', 'light.den_2', 'light.attic_1', 'light.attic_2']}],
    ]);
    expect(calls(toggleArea([dark, lit]))[0][0]).toBe('light.turn_on');
  });
});

describe('Auto brightness and Auto colour', () => {
  const MAIN = 'switch.adaptive_lighting_den';
  const BR = 'switch.adaptive_lighting_den_adapt_brightness';
  const COL = 'switch.adaptive_lighting_den_adapt_color';
  const RESUME = [
    'adaptive_lighting.set_manual_control',
    {entity_id: MAIN, lights: ['light.den_1', 'light.den_2'], manual_control: false},
  ];
  test.each([
    [
      'brightness on, held off overnight: its own switch on, after the room is handed back',
      tile({mode: 'auto', brightness: 'off'}),
      'brightness',
      true,
      WITH,
      [RESUME, ['switch.turn_on', {entity_id: BR}, 'lights.autoBrightnessOn']],
    ],
    [
      'brightness on, everything off: the switch, the hand flag and the twin',
      tile({mode: 'off', brightness: 'off'}),
      'brightness',
      true,
      WITH,
      [['switch.turn_on', {entity_id: MAIN}], RESUME, ['switch.turn_on', {entity_id: BR}, 'lights.autoBrightnessOn']],
    ],
    [
      'colour on, set by hand, without the service: only the twin, already on, so nothing',
      tile({mode: 'manual'}),
      'colour',
      true,
      WITHOUT,
      [],
    ],
    [
      'colour on, its twin off, without the service',
      tile({mode: 'auto', colour: 'off'}),
      'colour',
      true,
      WITHOUT,
      [['switch.turn_on', {entity_id: COL}, 'lights.autoColourOn']],
    ],
    [
      'brightness off: only its own switch, Night and colour untouched',
      tile({mode: 'night'}),
      'brightness',
      false,
      WITH,
      [['switch.turn_off', {entity_id: BR}, 'lights.autoBrightnessOff']],
    ],
    [
      'colour off',
      tile({mode: 'auto'}),
      'colour',
      false,
      WITH,
      [['switch.turn_off', {entity_id: COL}, 'lights.autoColourOff']],
    ],
    [
      'off without the twin: the whole switch off, and Night with it',
      tile({mode: 'night', brightness: 'none'}),
      'brightness',
      false,
      WITH,
      [
        ['switch.turn_off', {entity_id: MAIN}],
        ['switch.turn_off', {entity_id: 'switch.adaptive_lighting_den_sleep_mode'}, 'lights.autoBrightnessOff'],
      ],
    ],
    ['a tile with no switch sends nothing', tile(), 'brightness', true, WITH, []],
  ] as const)('%s', (_name, x, part, on, services, expected) => {
    expect(calls(setAdapt([x], part, on, services))).toEqual(expected);
  });

  test('a part follows the day when every tile with a switch has it on, the switch on and no light held by hand', () => {
    expect(isAdapting([tile({mode: 'auto'}), tile({key: 'attic'})], 'brightness')).toBe(true);
    expect(isAdapting([tile({mode: 'auto'}), tile({key: 'attic', mode: 'manual'})], 'brightness')).toBe(false);
    expect(isAdapting([tile({mode: 'auto', brightness: 'off'})], 'brightness')).toBe(false);
    expect(isAdapting([tile({mode: 'auto', brightness: 'off'})], 'colour')).toBe(true);
    expect(isAdapting([tile({mode: 'off'})], 'colour')).toBe(false);
  });
});

describe('Night', () => {
  test('on hands each room with a sleep mode back to Auto; off only turns the sleep mode off', () => {
    expect(calls(setNight([tile({mode: 'manual'}), tile({key: 'attic'})], true, WITH))).toEqual([
      ['switch.turn_on', {entity_id: 'switch.adaptive_lighting_den_sleep_mode'}],
      [
        'adaptive_lighting.set_manual_control',
        {entity_id: 'switch.adaptive_lighting_den', lights: ['light.den_1', 'light.den_2'], manual_control: false},
        'lights.nightOn',
      ],
    ]);
    // without the service, on is the sleep mode and the switch back on
    expect(calls(setNight([tile({mode: 'off'})], true, WITHOUT))).toEqual([
      ['switch.turn_on', {entity_id: 'switch.adaptive_lighting_den_sleep_mode'}],
      ['switch.turn_on', {entity_id: 'switch.adaptive_lighting_den'}, 'lights.nightOn'],
    ]);
    expect(calls(setNight([tile({mode: 'night'})], false, WITH))).toEqual([
      ['switch.turn_off', {entity_id: 'switch.adaptive_lighting_den_sleep_mode'}, 'lights.nightOff'],
    ]);
  });

  test('a room is in Night while its sleep mode and its switch are on', () => {
    expect(isNight(tile({mode: 'night'}))).toBe(true);
    expect(isNight(tile({mode: 'off', nightAlone: true}))).toBe(false);
  });
});

describe('by hand', () => {
  const leaveWith = [
    'adaptive_lighting.set_manual_control',
    {entity_id: 'switch.adaptive_lighting_den', lights: ['light.den_1', 'light.den_2'], manual_control: true},
  ];
  const leaveWithout = ['switch.turn_off', {entity_id: 'switch.adaptive_lighting_den'}];
  const nightOff = ['switch.turn_off', {entity_id: 'switch.adaptive_lighting_den_sleep_mode'}];

  test.each([
    [
      'under Auto, with the service: held by hand, then the lit light, and the toast',
      tile({mode: 'auto', on: ['light.den_1']}),
      40,
      WITH,
      [leaveWith, ['light.turn_on', {entity_id: ['light.den_1'], brightness_pct: 40}, 'lights.setByHand']],
    ],
    [
      'under Night, without the service: Night off, the switch off, then every light when none is lit',
      tile({mode: 'night'}),
      40,
      WITHOUT,
      [
        nightOff,
        leaveWithout,
        ['light.turn_on', {entity_id: ['light.den_1', 'light.den_2'], brightness_pct: 40}, 'lights.setByHand'],
      ],
    ],
    [
      'already by hand: the light alone, no toast',
      tile({mode: 'manual', on: ['light.den_2']}),
      40,
      WITH,
      [['light.turn_on', {entity_id: ['light.den_2'], brightness_pct: 40}]],
    ],
    [
      'under one percent: every light off',
      tile({on: ['light.den_2']}),
      0.4,
      WITH,
      [['light.turn_off', {entity_id: ['light.den_1', 'light.den_2']}]],
    ],
  ] as const)('brightness %s', (_name, x, pct, services, expected) => {
    expect(calls(setBrightness([x], pct, services))).toEqual(expected);
  });

  test('colour goes only to the lights that take one; with none, only the leave-Auto calls go, with no toast', () => {
    const x = tile({mode: 'auto', on: ['light.den_1', 'light.den_2'], tunable: ['light.den_2']});
    expect(calls(setColorTemp([x], 2700, WITH))).toEqual([
      leaveWith,
      ['light.turn_on', {entity_id: ['light.den_2'], color_temp_kelvin: 2700}, 'lights.setByHand'],
    ]);
    expect(calls(setColorTemp([tile({on: ['light.den_1']})], 2700, WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.den_1'], color_temp_kelvin: 2700}],
    ]);
    expect(calls(setColorTemp([tile({mode: 'auto', tunable: []})], 2700, WITH))).toEqual([leaveWith]);
  });
});

describe('setColour', () => {
  const hs = [240, 100] as const;
  const den = ['light.den_1', 'light.den_2'];
  const leaveWith = [
    'adaptive_lighting.set_manual_control',
    {entity_id: 'switch.adaptive_lighting_den', lights: den, manual_control: true},
  ];

  test('the lit lights that show any colour get hs_color; a room under Auto leaves it first, and says so', () => {
    const x = tile({mode: 'auto', on: den, colourable: den});
    expect(calls(setColour([x], hs, WITH))).toEqual([
      leaveWith,
      ['light.turn_on', {entity_id: den, hs_color: [240, 100]}, 'lights.setByHand'],
    ]);
  });

  test('by hand or without Adaptive Lighting only the light call goes; a light that shows no colour is left out', () => {
    const lit = tile({on: ['light.den_1', 'light.den_2'], colourable: ['light.den_2']});
    expect(calls(setColour([lit], [29, 66], WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.den_2'], hs_color: [29, 66]}],
    ]);
  });

  test('a dark room sends the colour to all of its colourful lights, and a pair to both rooms', () => {
    const a = tile({key: 'a', colourable: ['light.a_1']});
    const b = tile({key: 'b', on: ['light.b_1'], colourable: ['light.b_1', 'light.b_2']});
    expect(calls(setColour([a], hs, WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.a_1'], hs_color: [240, 100]}],
    ]);
    expect(calls(setColour([a, b], hs, WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.b_1'], hs_color: [240, 100]}],
    ]);
    expect(calls(setColour([a, tile({key: 'c', colourable: ['light.c_1']})], hs, WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.a_1', 'light.c_1'], hs_color: [240, 100]}],
    ]);
  });

  test('with only non-colour lights lit, the unlit colour lights are the ones that get the colour, and turn on', () => {
    const lamp = tile({on: ['light.den_1'], colourable: ['light.den_2'], tunable: []});
    expect(calls(setColour([lamp], hs, WITH))).toEqual([
      ['light.turn_on', {entity_id: ['light.den_2'], hs_color: [240, 100]}],
    ]);
  });

  describe('the warm white', () => {
    const warm = [29, 66] as const;

    test('goes as color_temp_kelvin to every lit light that takes one, a colour light too, and as hs only to the colour lights that do not', () => {
      const x = tile({
        ids: ['light.den_1', 'light.den_2', 'light.den_3'],
        on: ['light.den_1', 'light.den_2', 'light.den_3'],
        tunable: ['light.den_1', 'light.den_2'],
        colourable: ['light.den_2', 'light.den_3'],
      });
      expect(calls(setColour([x], warm, WITH, 2700))).toEqual([
        ['light.turn_on', {entity_id: ['light.den_1', 'light.den_2'], color_temp_kelvin: 2700}],
        ['light.turn_on', {entity_id: ['light.den_3'], hs_color: [29, 66]}],
      ]);
    });

    test('a room of colour temperature lights alone takes it, clamped to each light’s own range, one call per value', () => {
      const x = tile({
        mode: 'auto',
        on: den,
        tunable: den,
        ranges: {'light.den_1': {min: 2200, max: 6500}, 'light.den_2': {min: 2000, max: 6500}},
      });
      expect(calls(setColour([x], warm, WITH, 2700))).toEqual([
        leaveWith,
        ['light.turn_on', {entity_id: ['light.den_1', 'light.den_2'], color_temp_kelvin: 2700}, 'lights.setByHand'],
      ]);
      const tight = tile({
        on: den,
        tunable: den,
        ranges: {'light.den_1': {min: 3000, max: 6500}, 'light.den_2': {min: 2000, max: 2500}},
      });
      expect(calls(setColour([tight], warm, WITH, 2700))).toEqual([
        ['light.turn_on', {entity_id: ['light.den_1'], color_temp_kelvin: 3000}],
        ['light.turn_on', {entity_id: ['light.den_2'], color_temp_kelvin: 2500}],
      ]);
    });

    test('a colour is never sent as a kelvin, and a light that only takes a colour temperature is left out of it', () => {
      const x = tile({on: den, tunable: ['light.den_1'], colourable: ['light.den_2']});
      expect(calls(setColour([x], hs, WITH))).toEqual([
        ['light.turn_on', {entity_id: ['light.den_2'], hs_color: [240, 100]}],
      ]);
    });
  });

  test('with no colourful light there is no light call, only the leave-Auto ones', () => {
    expect(calls(setColour([tile({mode: 'auto'})], hs, WITH))).toEqual([leaveWith]);
    expect(calls(setColour([tile()], hs, WITH))).toEqual([]);
  });
});

describe('link', () => {
  const pairs = {
    den: tile({key: 'den', link: {other: 'attic', first: true}}),
    attic: tile({key: 'attic', link: {other: 'den', first: false}}),
  };

  test('the new pair replaces both rooms’ old ones; the partner starts out dark when this room is', () => {
    const office = tile({key: 'office'});
    const kitchen = tile({key: 'kitchen', on: ['light.kitchen_1']});
    expect(link(office, 'kitchen', [pairs.den, pairs.attic, office, kitchen])).toEqual({
      pairs: [
        ['den', 'attic'],
        ['office', 'kitchen'],
      ],
      toast: 'lights.roomsLinked',
      commands: [{domain: 'light', service: 'turn_off', data: {entity_id: ['light.kitchen_1', 'light.kitchen_2']}}],
    });
    expect(link(pairs.attic, 'office', [pairs.den, pairs.attic, office])?.pairs).toEqual([['attic', 'office']]);
    expect(link(office, 'den', [pairs.den, pairs.attic, office])?.commands).toEqual([]); // both dark: nothing to copy
  });

  test.each([
    [
      'a colour set by hand goes to the bulbs that take one, the brightness to the rest',
      {mode: 'manual', k: 2700},
      ['light.p_1'],
      [
        ['light.turn_on', {entity_id: ['light.p_1'], brightness_pct: 60, color_temp_kelvin: 2700}],
        ['light.turn_on', {entity_id: ['light.p_2'], brightness_pct: 60}],
      ],
    ],
    [
      'every partner bulb takes a colour: one call',
      {mode: 'manual', k: 2700},
      ['light.p_1', 'light.p_2'],
      [['light.turn_on', {entity_id: ['light.p_1', 'light.p_2'], brightness_pct: 60, color_temp_kelvin: 2700}]],
    ],
    [
      'under Auto the colour follows on its own: the brightness only',
      {mode: 'auto', k: 2700},
      ['light.p_1'],
      [['light.turn_on', {entity_id: ['light.p_1', 'light.p_2'], brightness_pct: 60}]],
    ],
    [
      'no known colour: the brightness only',
      {mode: 'manual', k: null},
      ['light.p_1'],
      [['light.turn_on', {entity_id: ['light.p_1', 'light.p_2'], brightness_pct: 60}]],
    ],
    [
      'a partner with no tunable bulb: the brightness only',
      {mode: 'manual', k: 2700},
      [],
      [['light.turn_on', {entity_id: ['light.p_1', 'light.p_2'], brightness_pct: 60}]],
    ],
  ] as const)('copying a lit room: %s', (_name, mine, tunable, expected) => {
    const me = tile({key: 'me', on: ['light.me_1'], br: 60, ...mine});
    const partner = tile({key: 'p', tunable: [...tunable]});
    expect(calls(link(me, 'p', [me, partner])!.commands)).toEqual(expected);
  });

  test('None unlinks the room and keeps the other pairs; picking the current partner, or a tile that is gone, changes nothing', () => {
    const office = tile({key: 'office', link: {other: 'kitchen', first: true}});
    const kitchen = tile({key: 'kitchen', link: {other: 'office', first: false}});
    expect(link(kitchen, '', [pairs.den, pairs.attic, office, kitchen])).toEqual({
      pairs: [['den', 'attic']],
      toast: 'lights.roomUnlinked',
      commands: [],
    });
    expect(link(kitchen, 'office', [office, kitchen])).toBeNull();
    expect(link(kitchen, 'garage', [office, kitchen])).toBeNull();
    expect(link(tile(), '', [tile()])).toBeNull();
  });
});

describe('pairOf, on the test house', () => {
  test('a linked tile acts with its partner, a tile alone by itself', () => {
    const store = storeOf(fullHouse, LINK_CFG);
    const {states, registries, names} = readingOf(fullHouse);
    const {tiles} = readLights(states, registries, names, store.config, null);
    expect(pairOf(tiles[1], tiles).map(t => t.key)).toEqual(['light.kitchen_sink', 'light.kitchen_island']);
    expect(pairOf({...tiles[2], link: null}, tiles).map(t => t.key)).toEqual(['office']);
    // the island's tile is lit, so the pair goes off, the sink's bulb with it
    expect(calls(toggleArea(pairOf(tiles[0], tiles)))).toEqual([
      ['light.turn_off', {entity_id: ['light.kitchen_island_1', 'light.kitchen_island_2', 'light.kitchen_sink_1']}],
    ]);
  });
});

describe('lightsOn (Back on, ADR 0072)', () => {
  const house = () => {
    const store = storeOf(fullHouse, LINK_CFG);
    const {states, registries, names} = readingOf(fullHouse);
    return readLights(states, registries, names, store.config, null).tiles;
  };
  const everyLight = (tiles: CommandTile[]) => tiles.flatMap(t => t.ids);

  test('every light: one bare call per Adaptive Lighting switch, then one for the lights with none', () => {
    const tiles = house();
    const out = calls(lightsOn(tiles, {lights: everyLight(tiles), scene: null}));
    expect(out[0]).toEqual(['light.turn_on', {entity_id: ['light.office_1']}]);
    expect(out).toHaveLength(2);
    const rest = out[1][1].entity_id as string[];
    expect(rest).toEqual(expect.arrayContaining(['light.living_room_1', 'light.kitchen_island_1']));
    expect(rest).not.toContain('light.office_1');
  });

  test('a time-of-day scene whose lights have no switch runs first, and its lights leave the bare call', () => {
    const tiles = house();
    const scene = {id: 'scene.dinner', lights: ['light.living_room_1']};
    const out = calls(lightsOn(tiles, {lights: everyLight(tiles), scene}));
    expect(out[0]).toEqual(['scene.turn_on', {entity_id: 'scene.dinner'}]);
    expect(out[1]).toEqual(['light.turn_on', {entity_id: ['light.office_1']}]);
    expect(out[2][1].entity_id).not.toContain('light.living_room_1');
  });

  test('a scene that names a light an Adaptive Lighting switch runs is skipped, the bare calls cover every light', () => {
    const tiles = house();
    const scene = {id: 'scene.dinner', lights: ['light.office_1', 'light.living_room_1']};
    const out = calls(lightsOn(tiles, {lights: everyLight(tiles), scene}));
    expect(out.map(c => c[0])).toEqual(['light.turn_on', 'light.turn_on']);
    expect(out.flatMap(c => c[1].entity_id as string[])).toContain('light.living_room_1');
  });

  test('a scene none of whose lights is to be brought back is skipped', () => {
    const tiles = house();
    const scene = {id: 'scene.dinner', lights: ['light.living_room_1']};
    expect(calls(lightsOn(tiles, {lights: ['light.office_1'], scene}))).toEqual([
      ['light.turn_on', {entity_id: ['light.office_1']}, 'lights.key.backOn.done'],
    ]);
  });

  test('a light in no tile is dropped; nothing to bring back sends nothing', () => {
    const tiles = house();
    expect(lightsOn(tiles, {lights: [], scene: null})).toEqual([]);
    expect(lightsOn(tiles, {lights: ['light.nowhere'], scene: null})).toEqual([]);
  });

  test('the toast comes with the last call and counts the lights turned on', () => {
    const tiles = house();
    const out = lightsOn(tiles, {lights: ['light.office_1', 'light.living_room_1'], scene: null});
    expect(out[0].done).toBeUndefined();
    expect(out[1].done).toEqual({key: 'lights.key.backOn.done', values: {n: 2}});
  });

  test('every command of every case is a bare light.turn_on or a scene.turn_on: never a level, a colour, a switch or an Adaptive Lighting call', () => {
    const tiles = house();
    const all = everyLight(tiles);
    const cases = [
      {lights: all, scene: null},
      {lights: all, scene: {id: 'scene.dinner', lights: ['light.living_room_1']}},
      {lights: all, scene: {id: 'scene.dinner', lights: ['light.office_1']}},
      {lights: ['light.office_1'], scene: {id: 'scene.dinner', lights: ['light.living_room_1']}},
      {lights: ['light.living_room_1'], scene: null},
    ];
    for (const back of cases)
      for (const command of lightsOn(tiles, back)) {
        const kind = `${command.domain}.${command.service}`;
        expect(['light.turn_on', 'scene.turn_on']).toContain(kind);
        expect(Object.keys(command.data ?? {})).toEqual(['entity_id']);
      }
  });
});
