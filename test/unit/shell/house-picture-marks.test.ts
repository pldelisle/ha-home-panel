// House settings' house picture and the marks on its entity fields (spec 42, Install 10): the shapes `house_image` is written in and what each writes, the house section drawn with one
// picture field in place of the two address fields, and an entity Home Assistant lacks or of another kind marked in the section the form draws. The houses are made up.
import {describe, expect, test} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {FIELDS, formModel, type FieldModel, type Section} from '../../../src/core/config-fields.ts';
import type {HassEntities} from '../../../src/core/hass.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {entityMark, markEntities} from '../../../src/shell/entity-marks.ts';
import {houseImageSection, houseImageValue, picturesOf, shapeOf} from '../../../src/shell/house-image.ts';

const t = createMessages({language: 'en', tag: 'en-CA'}).t;
const tFr = createMessages({language: 'fr', tag: 'fr-CA'}).t;

const sectionOf = (draft: Record<string, unknown>, id: string): Section =>
  formModel(FIELDS, draft, checkConfig(draft), t).find(s => s.id === id)!;
const fieldsOf = (section: Section): FieldModel[] => section.groups.flatMap(g => g.fields);
const byPath = (section: Section, path: string) => fieldsOf(section).find(f => f.path === path)!;

const state = (id: string, deviceClass?: string) => ({
  entity_id: id,
  state: '1',
  attributes: deviceClass ? {device_class: deviceClass} : {},
  last_changed: '',
  last_updated: '',
  context: {id: '', parent_id: null, user_id: null},
});
const STATES = Object.fromEntries(
  [
    state('sensor.meter_power', 'power'),
    state('sensor.meter_energy', 'energy'),
    state('sensor.template'),
    state('weather.home'),
  ].map(s => [s.entity_id, s]),
) as unknown as HassEntities;

describe('the house picture', () => {
  test.each([
    [undefined, 'one', {day: '', night: ''}],
    ['/local/house.webp', 'one', {day: '/local/house.webp', night: '/local/house.webp'}],
    [{day: '/a.webp'}, 'one', {day: '/a.webp', night: ''}],
    [{day: '/a.webp', night: '/a.webp'}, 'one', {day: '/a.webp', night: '/a.webp'}],
    [{day: '/a.webp', night: '/b.webp'}, 'pair', {day: '/a.webp', night: '/b.webp'}],
    [{night: '/b.webp'}, 'pair', {day: '', night: '/b.webp'}],
    [42, 'one', {day: '', night: ''}],
  ])('%j is written as %s and holds %j', (value, shape, pictures) => {
    expect(shapeOf(value)).toBe(shape);
    expect(picturesOf(value)).toStrictEqual(pictures);
  });

  test('one picture writes the address alone; a pair writes its halves that are not empty, and nothing when both are', () => {
    expect(houseImageValue('one', '/a.webp', '/b.webp')).toBe('/a.webp');
    expect(houseImageValue('one', '', '')).toBe('');
    expect(houseImageValue('pair', '/a.webp', '/b.webp')).toStrictEqual({day: '/a.webp', night: '/b.webp'});
    expect(houseImageValue('pair', '/a.webp', '')).toStrictEqual({day: '/a.webp'});
    expect(houseImageValue('pair', '', '')).toBe('');
  });

  test('the house section draws one picture field where the day and night addresses were, with the value and the problems at it', () => {
    const draft = {house_image: 7, wallpaper: 'none'};
    const section = sectionOf(draft, 'house');
    const shown = houseImageSection(section, draft.house_image, checkConfig(draft), t);
    const paths = fieldsOf(shown).map(f => f.path);
    expect(paths).toStrictEqual([
      'house_image',
      'wallpaper',
      'home_sentence',
      'anomaly_notes',
      'comfort.temperature_low',
      'comfort.temperature_high',
      'comfort.humidity_low',
      'comfort.humidity_high',
      'comfort.open_minutes',
      'comfort.ignore',
      'car.name',
      'car.color',
      'car.battery_kwh',
    ]);
    const picture = byPath(shown, 'house_image');
    expect(picture.field).toMatchObject({kind: 'custom', element: 'hp-house-image-field'});
    expect(picture.label).toBe('House picture');
    expect(picture.value).toBe(7);
    // a problem at house_image itself has no address field: the picture field says it
    expect(picture.problems.map(p => p.path)).toStrictEqual(['house_image']);
    // the section given is not changed, and another section comes back as it is
    expect(fieldsOf(section).map(f => f.path)).toContain('house_image.night');
    // a problem under it (the day's address not a text) is said there too, and another option's is not
    const under = {house_image: {day: 3}, wallpaper: 'nope'};
    const picture2 = byPath(
      houseImageSection(sectionOf(under, 'house'), under.house_image, checkConfig(under), t),
      'house_image',
    );
    expect(picture2.problems.map(p => p.path)).toStrictEqual(['house_image.day']);
    const people = sectionOf(draft, 'people');
    expect(houseImageSection(people, undefined, [], t)).toBe(people);
  });
});

describe('the marks on an entity field', () => {
  test('an entity Home Assistant has, of a kind the field takes, has none', () => {
    expect(entityMark('sensor.meter_power', ['sensor'], ['power'], STATES, t)).toBeNull();
    expect(entityMark('weather.home', ['weather'], [], STATES, t)).toBeNull();
    expect(entityMark('weather.home', [], [], STATES, t)).toBeNull();
    // a sensor that names no device class is not said to be wrong
    expect(entityMark('sensor.template', ['sensor'], ['energy'], STATES, t)).toBeNull();
  });

  test('an entity Home Assistant lacks is not found, and kept', () => {
    expect(entityMark('sensor.gone', ['sensor'], ['power'], STATES, t)).toBe(
      'Not found in Home Assistant. It is kept until you change it.',
    );
    expect(entityMark('sensor.gone', ['sensor'], [], STATES, tFr)).toBe(
      'Introuvable dans Home Assistant. Elle est gardée jusqu’à ce que vous la changiez.',
    );
  });

  test('an entity of another domain or device class says the kind the field takes', () => {
    expect(entityMark('sensor.meter_power', ['sensor'], ['energy'], STATES, t)).toBe(
      'Not the kind of entity this field takes (sensor · energy).',
    );
    expect(entityMark('weather.home', ['sensor'], [], STATES, t)).toBe(
      'Not the kind of entity this field takes (sensor).',
    );
  });

  test('the entities section marks the fields that need it, and only those, without touching the section given', () => {
    const draft = {
      entities: {
        grid_power: 'sensor.meter_power',
        energy_total: 'sensor.meter_power',
        water_heater_power: 'sensor.gone',
      },
    };
    const section = sectionOf(draft, 'entities');
    const marked = markEntities(section, STATES, t);
    expect(byPath(marked, 'entities.grid_power').problems).toStrictEqual([]);
    expect(byPath(marked, 'entities.energy_total').problems.map(p => p.text)).toStrictEqual([
      'Not the kind of entity this field takes (sensor · energy).',
    ]);
    expect(byPath(marked, 'entities.water_heater_power').problems.map(p => p.text)).toStrictEqual([
      'Not found in Home Assistant. It is kept until you change it.',
    ]);
    // an empty key has no mark: its default applies
    expect(byPath(marked, 'entities.weather').problems).toStrictEqual([]);
    expect(byPath(section, 'entities.water_heater_power').problems).toStrictEqual([]);
  });

  test('an entity in a list of blocks is marked in its row', () => {
    const draft = {pins: [{entity: 'sensor.gone'}]};
    const marked = markEntities(sectionOf(draft, 'devices'), STATES, t);
    const row = byPath(marked, 'pins').items![0];
    expect(row.fields.find(f => f.path === 'pins[0].entity')!.problems.map(p => p.text)).toStrictEqual([
      'Not found in Home Assistant. It is kept until you change it.',
    ]);
  });
});
