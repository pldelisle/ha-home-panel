// tileView, stripView and sheetModel from the test house, in English and French: what the tiles, the strip and a room's
// sheet say, on, off, unavailable, linked, with and without Adaptive Lighting, for an admin and for anyone else.
import {describe, expect, test} from 'vitest';
import type {HassEntities} from '../../../../src/core/hass.ts';
import {readLights} from '../../../../src/features/lights/inputs.ts';
import {
  lightRoomAreas,
  roomUnits,
  sheetModel,
  stripView,
  tileView,
  type LightsDeps,
} from '../../../../src/features/lights/model.ts';
import {FULL_CFG, LINK_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {depsOf, fullHouse, houseOf, NOW, readingOf, storeOf, type Language} from '../media/support.ts';

type House = typeof fullHouse;
const SUN = {rise: NOW - 6 * 36e5, noon: NOW, set: NOW + 5 * 36e5};

/** The test house with some states replaced: `[id, state, attributes]`, the attributes merged over the house's. */
const withStates = (...changes: [string, string, Record<string, unknown>?][]): House => {
  const states: HassEntities = {...fullHouse.states};
  for (const [id, state, attributes] of changes)
    states[id] = entity(id, state, {...states[id]?.attributes, ...attributes});
  return {...fullHouse, states};
};
const inputsOf = (house: House = fullHouse, config: unknown = FULL_CFG, systemData: unknown = null) => {
  const store = storeOf(house, config);
  const {states, registries, names} = readingOf(house);
  return readLights(states, registries, names, store.config, systemData, 'tablet');
};
const deps = (language: Language = 'en', extra: Partial<LightsDeps> = {}): LightsDeps => {
  const {t, fmt} = depsOf(fullHouse, language);
  return {t, fmt, now: NOW, sun: SUN, compact: false, editing: false, isAdmin: true, ...extra};
};
/** The tiles' views and the strip, as the dashboard's items and the Adaptive Lighting sheet word them. */
const viewOf = (inputs: ReturnType<typeof inputsOf>, d: LightsDeps) => ({
  tiles: inputs.tiles.map(tile => tileView(tile, inputs.tiles, d)),
  strip: stripView(inputs, d),
});
// what a tile says besides its name: the line over it and the large state, as the device tile draws them
const subs = (view: ReturnType<typeof viewOf>) => view.tiles.map(tile => [tile.name, tile.kind, tile.state]);

describe('tileView and stripView', () => {
  test('the test house in English: the tiles', () => {
    const view = viewOf(inputsOf(), deps());
    expect(subs(view)).toEqual([
      ['Kitchen', 'Lights · 2 of 3 on · 3000 K', '59%'],
      ['Living room', 'Lights · 1 bulb · 2700 K', '71%'],
      ['Office', 'Lights · 1 bulb · Auto', '78%'],
    ]);
    expect(view.tiles[0]).toEqual({
      key: 'kitchen',
      name: 'Kitchen',
      kind: 'Lights · 2 of 3 on · 3000 K',
      state: '59%',
      level: 0.59,
      object: 'ceilingLight',
      bulbLabel: 'Kitchen lights',
      on: true,
      available: true,
      tint: 'rgb(255,177,110)',
      linkedWith: null,
      pair: null,
      pairTint: '',
    });
  });

  test('in French: the catalog’s words, the layer’s spaces, and the strip in French', () => {
    const view = viewOf(inputsOf(), deps('fr'));
    expect(subs(view)).toEqual([
      ['Kitchen', 'Lumières · 2 sur 3 allumées · 3000 K', '59 %'],
      ['Living room', 'Lumières · 1 ampoule · 2700 K', '71 %'],
      ['Office', 'Lumières · 1 ampoule · Auto', '78 %'],
    ]);
    expect(view.strip?.right).toEqual({now: 'Maintenant', kelvin: '3800 K', state: 'actif partout'});
  });

  test('a phone’s tile leaves out the colour temperature, and its strip the marks’ names', () => {
    const view = viewOf(inputsOf(), deps('en', {compact: true}));
    expect(subs(view)[1]).toEqual(['Living room', 'Lights · 1 bulb', '71%']);
    expect(view.strip?.marks.map(m => m.text)).toEqual(['8:00 am', '2:00 pm', '7:00 pm']);
  });

  test('the strip: the sun’s marks, the live kelvin of a lit switch, else the curve’s; some on, none on', () => {
    expect(viewOf(inputsOf(), deps()).strip).toMatchObject({
      title: 'Adaptive Lighting today',
      right: {now: 'Now', kelvin: '3800 K', state: 'on everywhere'},
      now: '58.33%',
      marks: [
        {at: '33.33%', text: 'Sunrise 8:00 am'},
        {at: '58.33%', text: 'Noon 2:00 pm'},
        {at: '79.17%', text: 'Sunset 7:00 pm'},
      ],
    });
    const curve = withStates(['switch.adaptive_lighting_office', 'on', {color_temp_kelvin: null}]);
    expect(viewOf(inputsOf(curve), deps()).strip?.right.kelvin).toBe('5500 K');
    const off = withStates(['switch.adaptive_lighting_office', 'off']);
    expect(viewOf(inputsOf(off), deps()).strip?.right).toEqual({now: null, kelvin: null, state: 'Off everywhere'});
  });

  test('two switches, one on: the strip says how many', () => {
    const house = houseOf(
      [
        ['light.a', 'on', {brightness: 255}, {area_id: 'den'}],
        ['light.b', 'off', {}, {area_id: 'attic'}],
        ['switch.adaptive_lighting_a', 'on', {configured_lights: ['light.a']}, {}],
        ['switch.adaptive_lighting_b', 'off', {configured_lights: ['light.b']}, {}],
      ],
      [],
      {den: 'Den', attic: 'Attic'},
    );
    const view = viewOf(inputsOf(house, {}), deps());
    expect(view.strip?.right).toEqual({now: 'Now', kelvin: '5500 K', state: 'on in 1 of 2'});
    expect(subs(view)).toEqual([
      ['Attic', 'Lights · 1 bulb', 'Off'],
      ['Den', 'Lights · 1 bulb · Auto', '100%'],
    ]);
    // a light that is off has no level and no wash to show; one that is on fills to its brightness
    expect(view.tiles.map(t => [t.on, t.level])).toEqual([
      [false, 0],
      [true, 1],
    ]);
  });

  test('all off, unavailable, a light with no area, no Adaptive Lighting: no strip, the Other tile named', () => {
    const house = houseOf(
      [
        ['light.a', 'off', {}, {}],
        ['light.b', 'unavailable', {}, {area_id: 'den'}],
      ],
      [],
      {den: 'Den'},
    );
    const view = viewOf(inputsOf(house, {}), deps('en', {isAdmin: false}));
    expect(view.strip).toBeNull();
    expect(subs(view)).toEqual([
      ['Den', 'Lights · 1 bulb', 'Unavailable'],
      ['Other lights', 'Lights · 1 bulb', 'Off'],
    ]);
    expect(view.tiles.map(t => t.available)).toEqual([false, true]);
    const fr = viewOf(inputsOf(house, {}), deps('fr', {isAdmin: false}));
    expect(subs(fr).flat()).toEqual([
      'Den',
      'Lumières · 1 ampoule',
      'Indisponible',
      'Autres lumières',
      'Lumières · 1 ampoule',
      'Éteint',
    ]);
  });

  test('a house with no light has no tile', () => {
    expect(viewOf(inputsOf(houseOf([]), {}), deps()).tiles).toEqual([]);
  });

  test('linked rooms: each tile names its partner, its place in a pair and the pair’s colour', () => {
    const view = viewOf(inputsOf(fullHouse, LINK_CFG), deps());
    expect(view.tiles.map(t => [t.name, t.linkedWith, t.pair, !!t.pairTint])).toEqual([
      ['Island', 'Sink', 'first', true],
      ['Sink', 'Island', 'second', false],
      ['Office', 'Living room', 'first', true],
      ['Living room', 'Office', 'second', false],
    ]);
    expect(view.tiles[0].kind).toBe('Lights · 2 bulbs · 3000 K · Linked with Sink');
    // a phone's line is half as wide: it says who the room is linked with in place of the bulbs and the mode
    const phone = viewOf(inputsOf(fullHouse, LINK_CFG), deps('en', {compact: true}));
    expect(phone.tiles.map(t => t.kind)).toEqual([
      'Lights · Linked with Sink',
      'Lights · Linked with Island',
      'Lights · Linked with Living room',
      'Lights · Linked with Office',
    ]);
  });
});

describe('sheetModel', () => {
  test('the office: on under Auto, its two sliders, Auto brightness, Auto colour and Night, no chips, the Linked with row', () => {
    const sheet = sheetModel('office', inputsOf(), deps())!;
    expect(sheet).toMatchObject({
      key: 'office',
      title: 'Office',
      sub: '78% · Auto',
      power: {on: true, available: true, label: 'Office lights', tint: 'rgb(255,206,166)'},
      brightness: {
        name: 'Brightness',
        value: 78,
        min: 0,
        max: 100,
        off: false,
        text: '78%',
        label: 'Brightness',
        valueText: '78%',
        disabled: false,
      },
      colour: {
        name: 'Colour temperature',
        value: 4000,
        min: 2000,
        max: 6500,
        night: false,
        text: '4000 K',
        label: 'Neutral white',
        valueText: '4000 K',
        disabled: false,
        warm: 'rgb(255,137,14)',
        cool: 'rgb(255,254,250)',
      },
      modes: {
        brightness: {
          id: 'switch.adaptive_lighting_office_adapt_brightness',
          on: true,
          available: true,
          label: 'Auto brightness',
          desc: 'Brightness follows the time of day',
        },
        colour: {
          id: 'switch.adaptive_lighting_office_adapt_color',
          on: true,
          available: true,
          label: 'Auto colour',
          desc: 'Colour follows the time of day',
        },
        night: {
          id: 'switch.adaptive_lighting_office_sleep_mode',
          on: false,
          label: 'Night',
          desc: 'Very dim red light for the night',
        },
      },
      bulbs: null,
      link: {show: true, enabled: true, label: 'Linked with', desc: 'Moves together with another room', value: 'None'},
      type: {
        key: 'office',
        label: 'Type',
        options: [
          {value: 'suspended', label: 'Suspended', checked: false},
          {value: 'recessed', label: 'Recessed', checked: false},
          {value: 'lamp', label: 'Lamp', checked: true},
          {value: 'wall', label: 'Wall lamp', checked: false},
        ],
      },
    });
    expect(sheet.picker.title).toBe('Link with');
    expect(sheet.picker.options.map(o => [o.key, o.name, o.sub, o.checked])).toEqual([
      ['', 'None', 'This room moves on its own', true],
      ['kitchen', 'Kitchen', '2 of 3 on · 59% · 3000 K', false],
      ['living_room', 'Living room', '71% · 2700 K', false],
    ]);
  });

  test('Night: the colour pill says Night and red, very dim; the switches’ readings follow their states', () => {
    const night = withStates(
      ['switch.adaptive_lighting_office_sleep_mode', 'on'],
      ['switch.adaptive_lighting_office', 'unavailable'],
    );
    expect(sheetModel('office', inputsOf(night), deps())!.modes?.brightness).toMatchObject({on: false});
    const held = withStates(['switch.adaptive_lighting_office_adapt_brightness', 'off']);
    expect(sheetModel('office', inputsOf(held), deps())!.modes).toMatchObject({
      brightness: {on: false},
      colour: {on: true},
    });
    const on = withStates(['switch.adaptive_lighting_office_sleep_mode', 'on']);
    expect(sheetModel('office', inputsOf(on), deps())).toMatchObject({
      sub: '78% · Night',
      colour: {night: true, text: 'Night', label: 'Red, very dim', valueText: 'Night'},
      modes: {night: {on: true}},
    });
    expect(sheetModel('office', inputsOf(on), deps('fr'))).toMatchObject({
      colour: {text: 'Nuit', label: 'Rouge, très tamisé'},
    });
  });

  test('the kitchen: chips for its two groups, no modes; dark, its sliders off and the colour disabled', () => {
    const kitchen = sheetModel('kitchen', inputsOf(), deps())!;
    expect(kitchen.modes).toBeNull();
    expect(kitchen.bulbs).toEqual({
      label: 'Bulbs',
      chips: [
        {id: 'light.kitchen_island', on: true, available: true, label: 'Island'},
        {id: 'light.kitchen_sink', on: false, available: true, label: 'Sink'},
      ],
    });
    expect(kitchen.colour).toMatchObject({label: 'Warm white'});
    expect(sheetModel('kitchen', inputsOf(), deps('fr'))).toMatchObject({
      power: {label: 'Kitchen\u00a0: lumières'},
      brightness: {name: 'Luminosité', text: '59\u202f%'},
      colour: {name: 'Température de couleur', label: 'Blanc chaud'},
      bulbs: {label: 'Ampoules'},
    });
    const dark = withStates(['light.kitchen_island_1', 'off'], ['light.kitchen_island_2', 'off']);
    expect(sheetModel('kitchen', inputsOf(dark), deps())).toMatchObject({
      sub: 'Off',
      power: {on: false, tint: ''},
      brightness: {value: 0, off: true, text: 'Off', valueText: 'Off'},
      colour: {value: 4350, disabled: true, label: 'Neutral white'},
    });
  });

  test('a cool white, no colour control, unavailable', () => {
    const cool = withStates(['light.office_1', 'on', {color_temp_kelvin: 5500}]);
    expect(sheetModel('office', inputsOf(cool), deps())?.colour?.label).toBe('Cool white');
    const living = sheetModel('living_room', inputsOf(withStates(['light.living_room_1', 'unavailable'])), deps())!;
    expect(living).toMatchObject({sub: 'Unavailable', power: {available: false}, brightness: {disabled: true}});
    const plain = withStates(['light.living_room_1', 'on', {supported_color_modes: ['brightness']}]);
    expect(sheetModel('living_room', inputsOf(plain), deps())?.colour).toBeNull();
  });

  test('linked: the row names the partner; the picker checks it and says who a room is now with; a non-admin cannot change it', () => {
    const inputs = inputsOf(fullHouse, LINK_CFG);
    const island = sheetModel('light.kitchen_island', inputs, deps('en', {isAdmin: false}))!;
    expect(island.link).toEqual({
      show: true,
      enabled: false,
      label: 'Linked with',
      desc: 'Only an admin can change this',
      value: 'Sink',
    });
    expect(island.picker.back).toBe('Island');
    expect(island.picker.options.map(o => [o.name, o.checked, o.nowWith])).toEqual([
      ['None', false, ''],
      ['Sink', true, ''],
      ['Office', false, 'now with Living room'],
      ['Living room', false, 'now with Office'],
    ]);
    expect(sheetModel('light.kitchen_island', inputs, deps('fr'))!.picker.options[2].nowWith).toBe(
      'maintenant avec Living room',
    );
  });

  test('a house with one tile has no Linked with row; a tile that is gone has no sheet', () => {
    const one = houseOf([['light.a', 'on', {brightness: 128}, {area_id: 'den'}]], [], {den: 'Den'});
    expect(sheetModel('den', inputsOf(one, {}), deps())?.link.show).toBe(false);
    expect(sheetModel('garage', inputsOf(), deps())).toBeNull();
  });
});

describe('sheetModel, the colour row', () => {
  /** the office with Adaptive Lighting's colour switch off, its light showing a colour */
  const free = (...changes: [string, string, Record<string, unknown>?][]) =>
    withStates(
      ['switch.adaptive_lighting_office_adapt_color', 'off'],
      ['light.office_1', 'on', {color_mode: 'hs', hs_color: [240, 100], rgb_color: [0, 0, 255]}],
      ...changes,
    );
  const row = (house: House, language: Language = 'en') =>
    sheetModel('office', inputsOf(house), deps(language))!.colourRow;

  test('a room with no colourful light has no row: the kitchen takes a colour temperature only', () => {
    expect(sheetModel('kitchen', inputsOf(), deps())!.colourRow).toBeNull();
  });

  test('while Adaptive Lighting adapts the colour the row is a line that says why and the switch that stops it', () => {
    expect(row(fullHouse)).toEqual({
      kind: 'adapted',
      title: 'Colour',
      line: 'Adaptive Lighting sets the colour. Turn off Auto colour to pick your own.',
      stop: {id: 'switch.adaptive_lighting_office_adapt_color', on: true, available: true, label: 'Auto colour'},
    });
    expect(row(fullHouse, 'fr')).toMatchObject({
      title: 'Couleur',
      line: 'L’éclairage adaptatif règle la couleur. Désactivez Couleur auto pour choisir la vôtre.',
      stop: {label: 'Couleur auto'},
    });
  });

  test('a light held by hand, the colour twin off or Adaptive Lighting off give the swatches back', () => {
    for (const house of [
      withStates(['switch.adaptive_lighting_office', 'on', {manual_control: ['light.office_1']}]),
      withStates(['switch.adaptive_lighting_office_adapt_color', 'off']),
      withStates(['switch.adaptive_lighting_office', 'off']),
    ])
      expect(row(house)).toMatchObject({kind: 'pick'});
  });

  test('eight swatches, the warm white first, and the one the light shows is checked', () => {
    const view = row(free());
    expect(view).toMatchObject({kind: 'pick', title: 'Colour', disabled: false, pickLabel: 'Pick a colour'});
    const swatches = (view as {swatches: {key: string; label: string; hs: number[]; checked: boolean}[]}).swatches;
    expect(swatches.map(s => [s.key, s.label, s.hs, s.checked])).toEqual([
      ['warmWhite', 'Warm white', [29, 66], false],
      ['red', 'Red', [0, 100], false],
      ['yellow', 'Yellow', [50, 100], false],
      ['green', 'Green', [120, 100], false],
      ['cyan', 'Cyan', [180, 100], false],
      ['blue', 'Blue', [240, 100], true],
      ['purple', 'Purple', [280, 100], false],
      ['pink', 'Pink', [330, 100], false],
    ]);
    expect(swatches[0]).toMatchObject({paint: 'rgb(255,167,87)'});
    expect(swatches[5]).toMatchObject({paint: 'rgb(0,0,255)'});
  });

  test('the wheel’s sliders say the hue and the saturation, in English and French', () => {
    expect(row(free())).toMatchObject({
      wheel: {
        label: 'Colour wheel',
        hs: [240, 100],
        hue: {label: 'Hue', value: 240, max: 359, text: '240°'},
        saturation: {label: 'Saturation', value: 100, max: 100, text: '100%'},
      },
    });
    expect(row(free(), 'fr')).toMatchObject({
      pickLabel: 'Choisir une couleur',
      wheel: {
        label: 'Roue des couleurs',
        hue: {label: 'Teinte', text: '240°'},
        saturation: {label: 'Saturation', text: '100 %'},
      },
    });
  });

  test('the wheel’s sliders and their spoken values are whole numbers, a hue of 359.6 being 0°', () => {
    const view = row(free(['light.office_1', 'on', {color_mode: 'hs', hs_color: [359.6, 99.5]}]));
    expect(view).toMatchObject({
      wheel: {
        hue: {value: 0, text: '0°'},
        saturation: {value: 100, text: '100%'},
      },
    });
    expect(row(free(['light.office_1', 'on', {color_mode: 'hs', hs_color: [240.4, 49.5]}]))).toMatchObject({
      wheel: {hue: {value: 240, text: '240°'}, saturation: {value: 50, text: '50%'}},
    });
  });

  test('the warm white swatch is chosen by lights in the colour temperature mode at about 2700 K, and only then', () => {
    const checked = (house: House) =>
      (row(house) as {swatches: {key: string; kelvin?: number; checked: boolean}[]}).swatches
        .filter(s => s.checked)
        .map(s => s.key);
    const white = (k: number) =>
      free(['light.office_1', 'on', {color_mode: 'color_temp', color_temp_kelvin: k, hs_color: [29, 66]}]);
    expect(checked(white(2700))).toEqual(['warmWhite']);
    expect(checked(white(2750))).toEqual(['warmWhite']);
    expect(checked(white(4000))).toEqual([]);
    expect((row(free()) as {swatches: {kelvin?: number}[]}).swatches.map(s => s.kelvin)).toEqual([
      2700,
      ...Array<undefined>(7).fill(undefined),
    ]);
  });

  test('the swatches are named in French', () => {
    const view = row(free(), 'fr') as {swatches: {label: string}[]};
    expect(view.swatches.map(s => s.label)).toEqual([
      'Blanc chaud',
      'Rouge',
      'Jaune',
      'Vert',
      'Cyan',
      'Bleu',
      'Violet',
      'Rose',
    ]);
  });

  test('a light showing a white has no colour on the wheel and no swatch checked; an unreachable one disables the row', () => {
    const white = withStates(['switch.adaptive_lighting_office_adapt_color', 'off']);
    expect(row(white)).toMatchObject({
      kind: 'pick',
      wheel: {hs: null, hue: {value: 0, text: '0°'}, saturation: {value: 0, text: '0%'}},
    });
    expect((row(white) as {swatches: {checked: boolean}[]}).swatches.some(s => s.checked)).toBe(false);
    expect(row(free(['light.office_1', 'unavailable']))).toMatchObject({kind: 'pick', disabled: true});
  });
});

describe('the Lights part of a room view', () => {
  /** the room's blocks, each as its tiles' `[name, pair]` */
  const room = (inputs: ReturnType<typeof inputsOf>, areaId: string) =>
    roomUnits(inputs, areaId, deps()).map(unit => unit.tiles.map(tile => [tile.name, tile.pair]));

  test('lists the areas the lights sit in, each once', () => {
    expect(lightRoomAreas(inputsOf().tiles)).toEqual(['kitchen', 'living_room', 'office']);
  });

  test('leaves out the lights with no area: the Other tile is never a room', () => {
    const house = withStates(['light.hallway_lamp', 'on', {brightness: 100, supported_color_modes: ['brightness']}]);
    const inputs = inputsOf(house);
    expect(inputs.tiles.some(tile => tile.other)).toBe(true);
    expect(lightRoomAreas(inputs.tiles)).toEqual(['kitchen', 'living_room', 'office']);
    expect(roomUnits(inputs, '', deps())).toEqual([]);
  });

  test('draws only the tiles of the room, as the pane draws them', () => {
    const inputs = inputsOf();
    expect(room(inputs, 'office')).toEqual([[['Office', null]]]);
    const view = roomUnits(inputs, 'office', deps())[0].tiles[0];
    const office = inputs.tiles.find(tile => tile.key === 'office')!;
    expect(view).toEqual(tileView(office, inputs.tiles, deps()));
    expect(room(inputs, 'attic')).toEqual([]);
  });

  test("gives a split area's groups a tile each", () => {
    const split = inputsOf(fullHouse, {...FULL_CFG, split_light_areas: ['kitchen']});
    expect(room(split, 'kitchen')).toEqual([[['Island', null]], [['Sink', null]]]);
  });

  test('keeps a linked pair side by side when both tiles are in the room, and stands a tile alone when its partner is elsewhere', () => {
    const linked = inputsOf(fullHouse, LINK_CFG);
    expect(room(linked, 'kitchen')).toEqual([
      [
        ['Island', 'first'],
        ['Sink', 'second'],
      ],
    ]);
    // the office and the living room are linked: each is alone in its own room, and still names its partner
    expect(room(linked, 'office')).toEqual([[['Office', null]]]);
    const alone = roomUnits(linked, 'office', deps())[0].tiles[0];
    expect(alone.linkedWith).toBe('Living room');
    expect(alone.pairTint).toBe('');
  });
});

describe('the type of a light (the gear in the room’s sheet)', () => {
  const typed = (types: Record<string, string>) => inputsOf(fullHouse, FULL_CFG, {light_types: types});
  const objects = (inputs: ReturnType<typeof inputsOf>) =>
    inputs.tiles.map(tile => [tile.key, tileView(tile, inputs.tiles, {...deps(), types: inputs.types}).object]);

  test('with no choice a room of several bulbs is a ceiling light and a room of one a lamp, as it always was', () => {
    expect(objects(inputsOf())).toEqual([
      ['kitchen', 'ceilingLight'],
      ['living_room', 'lamp'],
      ['office', 'lamp'],
    ]);
  });

  test('a saved type is what the tile draws, by the tile’s key; a bad one is the default', () => {
    expect(objects(typed({kitchen: 'recessed', office: 'wall', living_room: 'nonsense'}))).toEqual([
      ['kitchen', 'recessed'],
      ['living_room', 'lamp'],
      ['office', 'wallLamp'],
    ]);
    expect(objects(typed({kitchen: 'lamp', living_room: 'suspended'}))).toEqual([
      ['kitchen', 'lamp'],
      ['living_room', 'ceilingLight'],
      ['office', 'lamp'],
    ]);
  });

  test('a room view draws the saved type too', () => {
    const inputs = typed({kitchen: 'recessed'});
    const kitchen = inputs.tiles.find(tile => tile.key === 'kitchen')!;
    const units = roomUnits(inputs, kitchen.areaId!, {t: deps().t, compact: false});
    expect(units.flatMap(unit => unit.tiles.map(tile => tile.object))).toContain('recessed');
  });

  test('the sheet offers the four types with the one in force checked, in both languages, to an admin only', () => {
    const sheet = sheetModel('kitchen', typed({kitchen: 'wall'}), deps())!;
    expect(sheet.type?.options.map(o => [o.value, o.label, o.checked])).toEqual([
      ['suspended', 'Suspended', false],
      ['recessed', 'Recessed', false],
      ['lamp', 'Lamp', false],
      ['wall', 'Wall lamp', true],
    ]);
    const french = sheetModel('kitchen', typed({}), deps('fr'))!;
    expect(french.type?.label).toBe('Type');
    expect(french.type?.options.map(o => [o.label, o.checked])).toEqual([
      ['Suspendu', true],
      ['Encastré', false],
      ['Lampe', false],
      ['Applique murale', false],
    ]);
    expect(sheetModel('kitchen', typed({}), deps('en', {isAdmin: false}))!.type).toBeNull();
  });
});
