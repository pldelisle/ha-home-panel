// What is in force (House settings): the value each option has while the config says nothing of it, so a control never draws "off" or empty for an option that is on.
import {describe, expect, test} from 'vitest';
import {inForce} from '../../src/core/config-in-force.ts';
import {FIELDS, formModel, type FieldModel} from '../../src/core/config-fields.ts';
import {createMessages} from '../../src/core/i18n/messages.ts';

const STATES = {
  'weather.springfield_forecast': {attributes: {}},
  'sensor.springfield_humidity': {attributes: {}},
};

describe('the value in force for an option the config leaves out', () => {
  const at = inForce({}, STATES, '°C');

  test('the switches that are on by default say on, and the one that is off says off', () => {
    expect(at('home_sentence')).toBe(true);
    expect(at('anomaly_notes')).toBe(true);
    expect(at('idle_stack.enabled')).toBe(true);
    expect(at('morning_brief.enabled')).toBe(true);
    expect(at('review.open_meteo')).toBe(true);
    expect(at('upkeep.enabled')).toBe(true);
    expect(at('idle_stack.sunrise_lights_off')).toBe(false);
  });

  test('the choices say the default option', () => {
    expect(at('wallpaper')).toBe('house');
    expect(at('lights_key.bring_back')).toBe('last');
  });

  test('the numbers and the time say the default', () => {
    expect(at('comfort.temperature_low')).toBe(19);
    expect(at('comfort.temperature_high')).toBe(25);
    expect(at('comfort.humidity_low')).toBe(35);
    expect(at('comfort.humidity_high')).toBe(60);
    expect(at('devices.battery_low')).toBe(20);
    expect(at('morning_brief.sleep_from')).toBe('22:00');
    expect(at('review.max_hour_kwh')).toBe(25);
    expect(at('review.year_start')).toBe(1);
    expect(at('upkeep.backup_overdue_days')).toBe(7);
  });

  test('a house in °F is comfortable from 66 to 77', () => {
    const f = inForce({}, STATES, '°F');
    expect(f('comfort.temperature_low')).toBe(66);
    expect(f('comfort.temperature_high')).toBe(77);
  });

  test('a sensor the panel finds by itself is said, and one it does not find is not', () => {
    expect(at('entities.weather')).toBe('weather.springfield_forecast');
    expect(at('entities.humidity')).toBe('sensor.springfield_humidity');
    expect(at('entities.uv')).toBeUndefined();
  });

  test('an option with no default says nothing', () => {
    expect(at('car.name')).toBeUndefined();
    expect(at('review.tariff.price')).toBeUndefined();
  });

  test('what the config says wins', () => {
    const set = inForce({home_sentence: false, wallpaper: 'none', devices: {battery_low: 30}}, STATES, '°C');
    expect(set('home_sentence')).toBe(false);
    expect(set('wallpaper')).toBe('none');
    expect(set('devices.battery_low')).toBe(30);
  });
});

describe('the form model carries what is in force', () => {
  const {t} = createMessages({language: 'en', tag: 'en-CA'});
  const field = (path: string): FieldModel => {
    const sections = formModel(FIELDS, {}, [], t, inForce({}, STATES, '°C'));
    const found = sections.flatMap(s => s.groups.flatMap(g => g.fields)).find(f => f.path === path);
    if (!found) throw new Error(path);
    return found;
  };

  test('a switch left out has no value of its own and is on in force', () => {
    expect(field('home_sentence').value).toBeUndefined();
    expect(field('home_sentence').inForce).toBe(true);
  });

  test('a sensor found by itself is in force for its field', () => {
    expect(field('entities.weather').inForce).toBe('weather.springfield_forecast');
  });
});
