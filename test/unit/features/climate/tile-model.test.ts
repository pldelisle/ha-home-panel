// climateTileModel: what a thermostat's, the house's and the heat pump's item says to `<hp-device-tile>` (ADR 0044): the words are the item's, the tone is
// heating, and a tile that needs a look is told so. Table tests over the test house and over literal items, no DOM.
import {describe, expect, test} from 'vitest';
import {
  climateTileModel,
  heaterObject,
  levelSetpoint,
  scaleSetpoint,
  setpointLevel,
  tileScale,
  type ClimateTileOptions,
} from '../../../../src/features/climate/tile-model.ts';
import {readClimate} from '../../../../src/features/climate/inputs.ts';
import {climateItems, type ClimateItem} from '../../../../src/features/climate/items.ts';
import {registriesOf} from '../../../../src/core/registry.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import {depsOf, fullHouse, storeOf} from '../media/support.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});

const items = (): ClimateItem[] => {
  const store = storeOf(fullHouse);
  return climateItems(readClimate(fullHouse.states, registriesOf(fullHouse), store.config), depsOf(fullHouse, 'en'));
};
const item = (id: string): ClimateItem => {
  const found = items().find(i => i.id === id);
  if (!found) throw new Error(`no item ${id}`);
  return found;
};
const literal = (over: Partial<ClimateItem>): ClimateItem => ({
  id: 'den',
  icon: 'bed',
  name: 'Den',
  sub: 'Off',
  value: '19.0°',
  tone: '',
  active: false,
  ...over,
});

describe('a room’s anomaly note', () => {
  test('is the tile’s note, under Liquid Glass too; a usual day has none', () => {
    const note = '1.8° colder than usual yesterday.';
    expect(climateTileModel(literal({note})).note).toBe(note);
    expect(climateTileModel(item('office')).note).toBeUndefined();
  });
});

describe('a room’s thermostat', () => {
  test('a room that heats is a lit heating tile: the room’s name, its reading large, its status as the kind line', () => {
    expect(climateTileModel(item('bedroom'))).toEqual({
      kind: 'Heating · 1.2\u00a0kW',
      name: 'Bedroom',
      state: '20.8°',
      tone: 'heat',
      active: true,
      attention: false,
      object: 'baseboard',
      icon: item('bedroom').icon,
      acts: true,
    });
  });

  test('a room that holds its setpoint without heating is at rest: no wash, and its status still said', () => {
    const model = climateTileModel(item('office'));
    expect(model).toMatchObject({kind: 'Holding 21°', state: '20.4°', tone: 'heat', active: false, attention: false});
    expect(tileView(model, t).wash).toEqual({shape: 'none'});
  });

  test('a room that cannot be reached needs a look, and its tile can still be tapped to open its detail', () => {
    const model = climateTileModel(literal({tone: 'bad', sub: 'Unavailable', value: 'No reading', missing: true}));
    expect(model).toMatchObject({tone: 'bad', attention: true, active: false, acts: true, state: 'No reading'});
    expect(model.unavailable).toBeUndefined();
    const view = tileView(model, t);
    expect([view.tappable, view.lit, view.wash]).toEqual([true, true, {shape: 'diagonal'}]);
  });
});

describe('the picture of a heating tile', () => {
  const room = (over: Partial<ClimateItem> = {}) => literal({central: false, ...over});

  test('the heat pump is its indoor unit, whatever the house chose', () => {
    expect(heaterObject(literal({id: 'hp', heatPump: true}), {})).toBe('heatPump');
    expect(heaterObject(literal({id: 'hp', heatPump: true}), {hp: 'convector'})).toBe('heatPump');
  });

  test('central heating is the thermostat: the whole house, and a room whose thermostat offers cool or heat_cool', () => {
    expect(heaterObject(literal({id: 'house', active: null}), {})).toBe('thermostat');
    expect(heaterObject(literal({id: 'house', active: null}), {house: 'baseboard'})).toBe('thermostat');
    expect(heaterObject(room({central: true}), {})).toBe('thermostat');
    expect(heaterObject(room({central: true}), {den: 'convector'})).toBe('thermostat');
  });

  test('any other room is a baseboard until the house chose another picture for it', () => {
    expect(heaterObject(room(), {})).toBe('baseboard');
    expect(heaterObject(literal({}), {})).toBe('baseboard');
    expect(heaterObject(room(), undefined)).toBe('baseboard');
    expect(heaterObject(room(), {office: 'convector'})).toBe('baseboard');
  });

  test.each(['baseboard', 'convector', 'radiator', 'thermostat'] as const)(
    'a room the house chose %s for is drawn as it',
    picture => {
      expect(heaterObject(room(), {den: picture, office: 'convector'})).toBe(picture);
      expect(climateTileModel(room(), {den: picture}).object).toBe(picture);
    },
  );

  test('the tile model carries it, and draws a baseboard with no choice given', () => {
    expect(climateTileModel(room()).object).toBe('baseboard');
    expect(climateTileModel(room({central: true}), {den: 'radiator'}).object).toBe('thermostat');
    expect(climateTileModel(literal({id: 'hp', heatPump: true}), {}).object).toBe('heatPump');
  });
});

describe('a tile that cools', () => {
  const pump = (over: Partial<ClimateItem>) =>
    literal({id: 'hp', heatPump: true, icon: 'fan', name: 'Heat pump', tone: 'on', active: true, ...over});

  test('heating keeps the heat tone and is lit; idle in heat mode keeps it, unlit', () => {
    expect(climateTileModel(pump({}))).toMatchObject({tone: 'heat', active: true});
    expect(climateTileModel(pump({tone: ''}))).toMatchObject({tone: 'heat', active: false});
  });

  test('cooling (its action says so) takes the cool tone and is lit, even with no power drawn', () => {
    expect(climateTileModel(pump({cool: true, cooling: true}))).toMatchObject({tone: 'cool', active: true});
    expect(climateTileModel(pump({cool: true, cooling: true, tone: ''}))).toMatchObject({tone: 'cool', active: true});
    expect(climateTileModel(pump({cooling: true, tone: ''}))).toMatchObject({tone: 'cool', active: true});
  });

  test('cool mode while it idles, or says no action, takes the cool tone but is not lit', () => {
    expect(climateTileModel(pump({cool: true, tone: ''}))).toMatchObject({tone: 'cool', active: false});
  });

  test('off keeps the rest: no glow, and the heat tone it always had', () => {
    expect(climateTileModel(pump({tone: '', active: false}))).toMatchObject({tone: 'heat', active: false});
  });

  test('a central room’s thermostat cools too, and one that cannot be reached is the alarm’s tone whatever it was doing', () => {
    expect(climateTileModel(literal({central: true, cool: true, cooling: true, active: true}))).toMatchObject({
      tone: 'cool',
      active: true,
    });
    expect(climateTileModel(literal({central: true, cool: true, active: true}))).toMatchObject({
      tone: 'cool',
      active: false,
    });
    expect(climateTileModel(literal({central: true, cool: true, cooling: true, tone: 'bad'}))).toMatchObject({
      tone: 'bad',
      active: false,
      attention: true,
    });
  });
});

describe('the house and the heat pump', () => {
  test('the house is a thermostat that is lit while a room or the heat pump heats', () => {
    expect(climateTileModel(item('house'))).toMatchObject({
      name: 'Whole house',
      kind: '2 rooms heating',
      state: '20.6°',
      tone: 'heat',
      active: true,
      object: 'thermostat',
      icon: 'house',
    });
    expect(climateTileModel(literal({id: 'house', icon: 'house', tone: '', active: null})).active).toBe(false);
  });

  test('the heat pump is drawn as one, and lit while it runs', () => {
    const pump = literal({
      id: 'hp',
      heatPump: true,
      icon: 'fan',
      name: 'Heat pump',
      sub: 'Fujitsu heating to 22°',
      tone: 'on',
      active: true,
    });
    expect(climateTileModel(pump)).toMatchObject({object: 'heatPump', tone: 'heat', active: true, icon: 'fan'});
    expect(climateTileModel({...pump, tone: '', active: false}).active).toBe(false);
  });
});

describe('the tile is the setpoint (Liquid Glass)', () => {
  const store = storeOf(fullHouse);
  const words = (over: Partial<ClimateTileOptions> = {}): ClimateTileOptions => ({
    t,
    fmt: store.fmt,
    glass: true,
    ...over,
  });
  const target = (over: Partial<NonNullable<ClimateItem['target']>> = {}): NonNullable<ClimateItem['target']> => ({
    kind: 'room',
    entity: 'climate.den',
    value: 21,
    min: 5,
    max: 30,
    step: 0.5,
    ...over,
  });
  const pump = (over: Partial<ClimateItem> = {}) =>
    literal({
      id: 'hp',
      heatPump: true,
      icon: 'fan',
      name: 'Heat pump',
      sub: 'Daikin · heating to 22°',
      value: '19.0°',
      tone: 'on',
      active: true,
      target: target({
        kind: 'hp',
        entity: 'climate.pump',
        value: 22,
        min: 16,
        max: 30,
        mode: 'heat',
        modes: [
          {value: 'off', label: 'Off'},
          {value: 'heat', label: 'Heat'},
          {value: 'cool', label: 'Cool'},
        ],
      }),
      ...over,
    });

  test('a room that heats: the reading is the large state, the status alone the small line, the fill is the setpoint between the ends, lit', () => {
    const model = climateTileModel(item('bedroom'), undefined, words());
    expect(model).toMatchObject({
      kind: 'Heating · 1.2\u00a0kW',
      state: '20.8°',
      active: true,
      washed: false,
      level: 0.64,
      slide: true,
      slideStep: 0.02,
      target: true,
      glow: true,
      tone: 'heat',
    });
    expect(model.slideLabel).toBe('Bedroom setpoint');
    expect(model.slideText).toBe('21°');
    const view = tileView(model, t);
    expect(view.label).toBe('Bedroom, 20.8°, setpoint 21°, Heating · 1.2\u00a0kW');
    expect(view.wash).toEqual({shape: 'fill', fraction: 0.64});
    expect(view.slidable).toBe(true);
  });

  test('a room that holds its setpoint is on without running: the fill shows and the tile is not lit', () => {
    const model = climateTileModel(item('office'), undefined, words());
    expect(model).toMatchObject({
      kind: 'Holding 21°',
      state: '20.4°',
      active: false,
      washed: true,
      level: 0.64,
      slide: true,
    });
    expect(tileView(model, t).label).toBe('Office, 20.4°, setpoint 21°, Holding 21°');
    expect(tileView(model, t)).toMatchObject({lit: false, washed: true, wash: {shape: 'fill', fraction: 0.64}});
  });

  test('a setpoint between the steps is written to the half, as the sheet writes it', () => {
    const model = climateTileModel(literal({target: target({value: 21.5})}), undefined, words());
    expect(model.state).toBe('19.0°');
    expect(model.slideText).toBe('21.5°');
    expect(model.controls?.stepper?.text).toBe('21.5°');
  });

  test('off (at or below the frost guard) says Off, has no fill and takes no slide, and its stepper still goes up from it', () => {
    const model = climateTileModel(literal({sub: 'Off', target: target({value: 5})}), undefined, words());
    expect(model).toMatchObject({
      kind: 'Off',
      state: '19.0°',
      active: false,
      washed: false,
      level: undefined,
      slide: false,
    });
    expect(model.controls?.stepper).toMatchObject({text: 'Off', value: 5, min: 5, max: 30, step: 0.5});
    expect(tileView(model, t).label).toBe('Den, 19.0°, setpoint Off, Off');
    expect(tileView(model, t).wash).toEqual({shape: 'none'});
    expect(tileView(model, t).slidable).toBe(false);
  });

  test('a setpoint held while a command is out is the one shown, and a held 5 is Off', () => {
    const held = climateTileModel(item('bedroom'), undefined, words({setpoint: 22.5}));
    expect(held).toMatchObject({state: '20.8°', slideText: '22.5°', level: 0.7});
    expect(held.controls?.stepper?.text).toBe('22.5°');
    expect(climateTileModel(item('bedroom'), undefined, words({setpoint: 5})).controls?.stepper?.text).toBe('Off');
  });

  test('a slide that reaches the frost guard says Off but stays a slide, so the hand can come back up', () => {
    const model = climateTileModel(item('bedroom'), undefined, words({setpoint: 5}));
    expect(model).toMatchObject({state: '20.8°', level: 0, slide: true, washed: false, slideText: 'Off'});
    expect(tileView(model, t).slidable).toBe(true);
  });

  test('a thermostat that says no setpoint keeps the reading and the status it had', () => {
    const none = literal({sub: 'Heating', value: '19.0°', tone: 'on', active: true});
    expect(climateTileModel(none, undefined, words())).toEqual(climateTileModel(none));
  });

  test('a thermostat that cannot be reached keeps the tile it had: a look, no slide', () => {
    const lost = literal({tone: 'bad', sub: 'Unavailable', value: 'No reading', missing: true, target: target()});
    expect(climateTileModel(lost, undefined, words())).toEqual(climateTileModel(lost));
  });

  test('under Material, or with no words, the tile is the one it was: the reading, the status, no slide and no controls', () => {
    const room = item('bedroom');
    expect(climateTileModel(room, undefined, words({glass: false}))).toEqual(climateTileModel(room));
    expect(climateTileModel(room)).not.toHaveProperty('slide');
    expect(climateTileModel(room)).not.toHaveProperty('controls');
  });

  test('a reading that is missing is not said "now": the status alone is the line', () => {
    const model = climateTileModel(
      literal({sub: 'Holding 21°', value: 'No reading', missing: true, target: target()}),
      undefined,
      words(),
    );
    expect(model.kind).toBe('Holding 21°');
  });

  test('the stepper carries the setpoint, its ends and the unit’s step; a mode choice only for a unit with several', () => {
    const room = climateTileModel(item('bedroom'), undefined, words());
    expect(room.controls?.stepper).toEqual({
      value: 21,
      min: 5,
      max: 30,
      step: 0.5,
      text: '21°',
      label: 'Setpoint',
    });
    expect(room.controls?.modes).toBeUndefined();
  });

  test('the heat pump has its mode choice, toned by what it does: heat while heating, cool while cooling or in cool mode', () => {
    const heating = climateTileModel(pump(), undefined, words());
    expect(heating).toMatchObject({
      state: '19.0°',
      kind: 'Daikin · heating to 22°',
      slideText: '22°',
      tone: 'heat',
      active: true,
      object: 'heatPump',
    });
    expect(heating.controls?.modes).toMatchObject({value: 'heat', tone: 'heat', label: 'Heat pump mode'});
    expect(heating.controls?.modes?.options.map(o => o.value)).toEqual(['off', 'heat', 'cool']);
    const cooling = climateTileModel(pump({cool: true, cooling: true}), undefined, words({mode: 'cool'}));
    expect(cooling).toMatchObject({tone: 'cool', active: true});
    expect(cooling.controls?.modes).toMatchObject({value: 'cool', tone: 'cool'});
    const idleCool = climateTileModel(pump({cool: true, tone: ''}), undefined, words({mode: 'cool'}));
    expect(idleCool).toMatchObject({tone: 'cool', active: false, washed: true});
    expect(idleCool.controls?.modes?.tone).toBe('cool');
  });

  test('the heat pump off says Off, has no stepper and no slide, and keeps its modes so it can be turned on', () => {
    const off = climateTileModel(pump({tone: '', active: false}), undefined, words({mode: 'off'}));
    expect(off).toMatchObject({state: '19.0°', level: undefined, slide: false, active: false, washed: false});
    expect(off.controls?.stepper).toBeUndefined();
    expect(off.controls?.modes?.value).toBe('off');
  });

  test('a mode with no target (fan only, dry) shows the reading, with no slide and no stepper', () => {
    const fan = climateTileModel(pump({tone: ''}), undefined, words({mode: 'fan_only'}));
    expect(fan).toMatchObject({state: '19.0°', slide: false, level: undefined});
    expect(fan.controls?.stepper).toBeUndefined();
  });

  test('a unit with one mode has no choice of them', () => {
    const one = pump({target: target({kind: 'hp', entity: 'climate.pump', value: 22, min: 16, max: 30, mode: 'heat'})});
    expect(climateTileModel(one, undefined, words()).controls?.modes).toBeUndefined();
  });

  test('the heat pump’s fill is on the Climate scale, 5 to 30, like a room’s: 18° is the same share of every tile, and a slide stays between its own ends', () => {
    // its own ends are 16 to 30: on them 18° would be a seventh of the tile (#1024 follow-up)
    const hp = pump({
      target: target({kind: 'hp', entity: 'climate.pump', value: 18, min: 16, max: 30, step: 0.5, mode: 'heat'}),
    });
    const model = climateTileModel(hp, undefined, words());
    expect(model.level).toBe(0.52);
    expect(model.slideStep).toBe(0.02);
    expect(model.slideMin).toBe(0.44);
    expect(model.slideMax).toBe(1);
  });

  test('the whole house has no setpoint: its tile is the one it was', () => {
    const house = item('house');
    expect(climateTileModel(house, undefined, words())).toEqual(climateTileModel(house));
  });

  test('the French tile: the reading large, the status alone, and the name says reading, setpoint, status', () => {
    const fr = createMessages({language: 'fr', tag: 'fr-CA'}).t;
    const model = climateTileModel(item('bedroom'), undefined, words({t: fr}));
    expect(model.kind).not.toMatch(/maintenant/);
    expect(model.state).toBe(item('bedroom').value);
    expect(tileView(model, fr).label).toMatch(/^Bedroom, 20.8°, consigne 21°, /);
  });
});

describe('a setpoint and its level', () => {
  test('the level is where the setpoint is between the ends, kept in 0 to 1; a range of no width has none', () => {
    expect(setpointLevel(17.5, 5, 30)).toBe(0.5);
    expect(setpointLevel(5, 5, 30)).toBe(0);
    expect(setpointLevel(40, 5, 30)).toBe(1);
    expect(setpointLevel(3, 5, 30)).toBe(0);
    expect(setpointLevel(5, 5, 5)).toBeUndefined();
  });

  test('a level is the setpoint on the unit’s step from its lowest, kept between the ends', () => {
    expect(levelSetpoint(0.5, 5, 30, 0.5)).toBe(17.5);
    expect(levelSetpoint(0.64, 5, 30, 0.5)).toBe(21);
    expect(levelSetpoint(0.66, 16, 30, 1)).toBe(25);
    expect(levelSetpoint(0, 5, 30, 0.5)).toBe(5);
    expect(levelSetpoint(1, 5, 30, 0.5)).toBe(30);
    expect(levelSetpoint(0.333, 5, 30, 0.1)).toBe(13.3);
    expect(levelSetpoint(0.5, 5, 30, 0)).toBe(17.5);
  });

  test('the Climate scale is 5 to 30, widened by a unit whose ends reach past it', () => {
    expect(tileScale({min: 16, max: 30})).toEqual({min: 5, max: 30});
    expect(tileScale({min: 5, max: 30})).toEqual({min: 5, max: 30});
    expect(tileScale({min: 7, max: 35})).toEqual({min: 5, max: 35});
  });

  test('a level on the Climate scale is the setpoint on the unit’s own step from its lowest, kept between the unit’s ends', () => {
    const pump = {min: 16, max: 30, step: 0.5};
    expect(scaleSetpoint(0.52, pump)).toBe(18);
    expect(scaleSetpoint(0.2, pump)).toBe(16);
    expect(scaleSetpoint(1, pump)).toBe(30);
    expect(scaleSetpoint(0.53, {min: 16, max: 30, step: 1})).toBe(18);
    expect(scaleSetpoint(0.64, {min: 5, max: 30, step: 0.5})).toBe(21);
    expect(scaleSetpoint(0.5, {min: 5, max: 30, step: 0})).toBe(17.5);
  });
});

describe('marks and a line (spec 48)', () => {
  const marked = literal({
    marks: [{text: 'Warmest'}, {text: 'Battery 15%', tone: 'warn'}],
    line: '38%',
  });

  test('pass through under Liquid Glass and Material', () => {
    for (const glass of [true, false]) {
      const model = climateTileModel(marked, undefined, {t, fmt: depsOf(fullHouse, 'en').fmt, glass});
      expect(model.marks).toEqual(marked.marks);
      expect(model.line).toBe('38%');
    }
  });

  test('a tile without them has neither', () => {
    const model = climateTileModel(literal({}));
    expect(model).not.toHaveProperty('marks');
    expect(model).not.toHaveProperty('line');
  });
});
