// pickerOptions (src/ui/picker-options.ts): the entities a picker lists for some domains, without the hidden and the disabled, named and placed in a room, in room order then name order.
import {describe, expect, test} from 'vitest';
import type {HassEntities, Registries} from '../../../src/core/hass.ts';
import {createNames} from '../../../src/core/i18n/names.ts';
import {pickerOptions} from '../../../src/ui/picker-options.ts';

const state = (entity_id: string, attributes: Record<string, unknown> = {}) => ({
  entity_id,
  state: 'on',
  attributes,
  last_changed: '',
  last_updated: '',
  context: {id: '', parent_id: null, user_id: null},
});

const states: HassEntities = Object.fromEntries(
  [
    state('light.desk', {friendly_name: 'Desk lamp'}),
    state('light.ceiling', {friendly_name: 'Ceiling'}),
    state('light.shelf', {friendly_name: 'Shelf'}),
    state('light.hidden_one', {friendly_name: 'Hidden one'}),
    state('light.off_one', {friendly_name: 'Switched off for good'}),
    state('light.porch', {friendly_name: 'Porch'}),
    state('sensor.hall_temp', {friendly_name: 'Hall temperature', device_class: 'temperature'}),
    state('sensor.hall_humidity', {friendly_name: 'Hall humidity', device_class: 'humidity'}),
    state('switch.kettle', {friendly_name: 'Kettle'}),
  ].map(s => [s.entity_id, s]),
);

const registries: Registries = {
  areas: {office: {area_id: 'office', name: 'Office'}, kitchen: {area_id: 'kitchen', name: 'Kitchen'}},
  devices: {d1: {id: 'd1', area_id: 'kitchen'}},
  entities: {
    'light.desk': {entity_id: 'light.desk', area_id: 'office'},
    'light.ceiling': {entity_id: 'light.ceiling', device_id: 'd1'}, // its device's room
    'light.shelf': {entity_id: 'light.shelf', area_id: 'office'},
    'light.hidden_one': {entity_id: 'light.hidden_one', area_id: 'office', hidden: true},
    'light.off_one': {entity_id: 'light.off_one', area_id: 'office', disabled_by: 'user'},
    'sensor.hall_temp': {entity_id: 'sensor.hall_temp'},
  },
};

const names = createNames({}, 'en', {states, areas: registries.areas, devices: registries.devices});
const ids = (o: {id: string}[]) => o.map(x => x.id);

describe('pickerOptions', () => {
  test('lists the entities of the domains, leaving out the hidden and the disabled', () => {
    const options = pickerOptions(states, registries, names, {domains: ['light']});
    expect(ids(options)).not.toContain('light.hidden_one');
    expect(ids(options)).not.toContain('light.off_one');
    expect(ids(options)).not.toContain('sensor.hall_temp');
    expect(options).toHaveLength(4);
  });

  test('gives the display name and the room, the entity’s own or its device’s', () => {
    const options = pickerOptions(states, registries, names, {domains: ['light']});
    expect(options.find(o => o.id === 'light.desk')).toEqual({id: 'light.desk', name: 'Desk lamp', room: 'Office'});
    expect(options.find(o => o.id === 'light.ceiling')?.room).toBe('Kitchen');
    expect(options.find(o => o.id === 'light.porch')?.room).toBe('');
  });

  test('is sorted by room, then name, with the entities that have no room last', () => {
    const options = pickerOptions(states, registries, names, {domains: ['light']});
    expect(ids(options)).toEqual(['light.ceiling', 'light.desk', 'light.shelf', 'light.porch']);
  });

  test('narrows by device class within the domains', () => {
    const temperature = pickerOptions(states, registries, names, {domains: ['sensor'], deviceClasses: ['temperature']});
    expect(ids(temperature)).toEqual(['sensor.hall_temp']);
    const both = pickerOptions(states, registries, names, {
      domains: ['sensor'],
      deviceClasses: ['temperature', 'humidity'],
    });
    expect(ids(both)).toEqual(['sensor.hall_humidity', 'sensor.hall_temp']);
  });

  test('several domains together; no domain at all offers every one', () => {
    expect(pickerOptions(states, registries, names, {domains: ['switch', 'sensor']})).toHaveLength(3);
    expect(pickerOptions(states, registries, names, {domains: []})).toHaveLength(7);
  });

  test('names a room as the panel does: in the house’s language', () => {
    const fr = createNames({}, 'fr', {states, areas: registries.areas, devices: registries.devices});
    const options = pickerOptions(states, registries, fr, {domains: ['light']});
    expect(options.find(o => o.id === 'light.desk')?.room).toBe('Bureau');
    expect(options.find(o => o.id === 'light.ceiling')?.room).toBe('Cuisine');
  });

  test('works over a house with no registries', () => {
    const options = pickerOptions(states, {}, names, {domains: ['switch']});
    expect(options).toEqual([{id: 'switch.kettle', name: 'Kettle', room: ''}]);
  });
});
