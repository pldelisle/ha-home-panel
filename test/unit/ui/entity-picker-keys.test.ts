// The entity picker's search and keys (src/ui/entity-picker-keys.ts): what a typed word leaves, and what each key of the editable combobox does to the list.
import {describe, expect, test} from 'vitest';
import {fold, keyEffect, match, MAX_ROWS} from '../../../src/ui/entity-picker-keys.ts';
import type {PickerOption} from '../../../src/ui/picker-options.ts';

const options: PickerOption[] = [
  {id: 'light.kitchen_ceiling', name: 'Ceiling', room: 'Kitchen'},
  {id: 'light.salon_lampe', name: 'Lampe du salon', room: 'Séjour'},
  {id: 'sensor.hall_temperature', name: 'Hall temperature', room: ''},
  {id: 'light.cafe_bar', name: 'Café bar', room: 'Kitchen'},
];

describe('fold', () => {
  test('drops case, accents and the extra spaces', () => {
    expect(fold('  Séjour   DU Café ')).toBe('sejour du cafe');
  });
});

describe('match', () => {
  test('an empty query leaves every option, in order', () => {
    expect(match(options, '')).toEqual({rows: options, more: 0});
    expect(match(options, '   ').rows).toHaveLength(4);
  });

  test('looks in the name, the room and the id, ignoring case and accents', () => {
    expect(match(options, 'LAMPE').rows.map(o => o.id)).toEqual(['light.salon_lampe']);
    expect(match(options, 'sejour').rows.map(o => o.id)).toEqual(['light.salon_lampe']);
    expect(match(options, 'cafe').rows.map(o => o.id)).toEqual(['light.cafe_bar']);
    expect(match(options, 'sensor.hall').rows.map(o => o.id)).toEqual(['sensor.hall_temperature']);
    expect(match(options, 'kitchen').rows.map(o => o.id)).toEqual(['light.kitchen_ceiling', 'light.cafe_bar']);
  });

  test('every word has to be found, in any of the three', () => {
    expect(match(options, 'kitchen cafe').rows.map(o => o.id)).toEqual(['light.cafe_bar']);
    expect(match(options, 'kitchen hall').rows).toEqual([]);
  });

  test('draws at most fifty rows and counts the rest', () => {
    const many = Array.from({length: 73}, (_, i) => ({id: `light.l${i}`, name: `Lamp ${i}`, room: 'R'}));
    const {rows, more} = match(many, '');
    expect(rows).toHaveLength(MAX_ROWS);
    expect(more).toBe(23);
    expect(rows[0].id).toBe('light.l0');
    expect(match(many, 'lamp 7')).toMatchObject({more: 0});
    expect(match(many, 'lamp', 10)).toMatchObject({more: 63});
  });
});

describe('keyEffect', () => {
  const shut = {open: false, active: -1, count: 5};
  const open = (active: number, count = 5) => ({open: true, active, count});

  test('Down opens on the first option, then goes down and wraps', () => {
    expect(keyEffect('ArrowDown', false, shut)).toEqual({open: true, active: 0, accept: false});
    expect(keyEffect('ArrowDown', false, open(0))).toEqual({open: true, active: 1, accept: false});
    expect(keyEffect('ArrowDown', false, open(4))).toEqual({open: true, active: 0, accept: false});
    expect(keyEffect('ArrowDown', false, open(-1))).toEqual({open: true, active: 0, accept: false});
  });

  test('Alt+Down opens without moving the active option', () => {
    expect(keyEffect('ArrowDown', true, shut)).toEqual({open: true, active: -1, accept: false});
    expect(keyEffect('ArrowDown', true, open(2))).toEqual({open: true, active: 2, accept: false});
  });

  test('Up opens on the last option, then goes up and wraps', () => {
    expect(keyEffect('ArrowUp', false, shut)).toEqual({open: true, active: 4, accept: false});
    expect(keyEffect('ArrowUp', false, open(3))).toEqual({open: true, active: 2, accept: false});
    expect(keyEffect('ArrowUp', false, open(0))).toEqual({open: true, active: 4, accept: false});
    expect(keyEffect('ArrowUp', false, open(-1))).toEqual({open: true, active: 4, accept: false});
  });

  test('with nothing to show, an arrow opens the list on no option', () => {
    expect(keyEffect('ArrowDown', false, {open: true, active: -1, count: 0})).toEqual({
      open: true,
      active: -1,
      accept: false,
    });
    expect(keyEffect('ArrowUp', false, {open: false, active: -1, count: 0})?.active).toBe(-1);
  });

  test('Enter accepts the active option and closes; with none active, or a shut list, it is not the picker’s', () => {
    expect(keyEffect('Enter', false, open(2))).toEqual({open: false, active: -1, accept: true});
    expect(keyEffect('Enter', false, open(-1))).toBeNull();
    expect(keyEffect('Enter', false, {...shut, active: 2})).toBeNull();
  });

  test('Alt+Up closes an open list without accepting, and is not the picker’s when it is shut', () => {
    expect(keyEffect('ArrowUp', true, open(2))).toEqual({open: false, active: -1, accept: false});
    expect(keyEffect('ArrowUp', true, shut)).toBeNull();
  });

  test('Escape closes an open list; with the list shut it clears the box, and an empty box leaves it to the sheet', () => {
    expect(keyEffect('Escape', false, open(2))).toEqual({open: false, active: -1, accept: false});
    expect(keyEffect('Escape', false, shut)).toEqual({open: false, active: -1, accept: false, clear: true});
    expect(keyEffect('Escape', false, {...shut, empty: true})).toBeNull();
  });

  test('Home, End, Left and Right are the text box’s own, and take the visual focus back from an active option', () => {
    for (const key of ['Home', 'End', 'ArrowLeft', 'ArrowRight']) {
      expect(keyEffect(key, false, open(1))).toEqual({open: true, active: -1, accept: false, native: true});
      expect(keyEffect(key, false, open(-1))).toBeNull();
      expect(keyEffect(key, false, shut)).toBeNull();
    }
  });

  test('the letters are the text box’s own', () => {
    for (const key of ['a', 'Backspace', 'Delete']) expect(keyEffect(key, false, open(1))).toBeNull();
  });
});
