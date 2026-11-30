// glanceTileModel (src/shell/glance-tile-model.ts): a Home summary tile's reading as the model `<hp-device-tile>` draws: the six readers' words untouched,
// the sketch's colour and picture added by subject. Pure over literal views.
import {describe, expect, test} from 'vitest';
import {GLANCE_LOOKS, glanceTileModel} from '../../../src/shell/glance-tile-model.ts';
import type {GlanceView} from '../../../src/ui/glance.ts';

const view: GlanceView = {
  key: 'lights',
  icon: 'bulb',
  color: 'var(--warn)',
  label: 'Lights',
  value: '4 on',
  line: 'Kitchen 59% · Office 78%',
  go: {tab: 'lights'},
};

describe('glanceTileModel', () => {
  test('says what the reader said: the label is the name, the value the state, the line the status line, with a chevron and a tap', () => {
    expect(glanceTileModel(view)).toMatchObject({
      name: 'Lights',
      state: '4 on',
      line: 'Kitchen 59% · Office 78%',
      icon: 'bulb',
      summary: true,
      chevron: true,
      acts: true,
    });
  });

  test('wears the colour and the picture of its subject, the corner wash always on', () => {
    expect(glanceTileModel(view)).toMatchObject({tone: 'light', object: 'lamp', washed: true});
    const keys = ['lights', 'climate', 'car', 'energy', 'air', 'water'];
    expect(Object.keys(GLANCE_LOOKS)).toEqual(keys);
    // six subjects, six colours: no two tiles of the row look alike
    expect(new Set(Object.values(GLANCE_LOOKS).map(look => look.tone)).size).toBe(6);
  });

  test('a car that charges is lit, so its badge glows; the others are not', () => {
    const car: GlanceView = {...view, key: 'car', charging: true};
    expect(glanceTileModel(car)).toMatchObject({tone: 'car', object: 'car', active: true});
    expect(glanceTileModel({...car, charging: false}).active).toBe(false);
    expect(glanceTileModel(view).active).toBe(false);
  });

  test('a subject it does not know is a plain tile with no picture and no wash', () => {
    expect(glanceTileModel({...view, key: 'garden'})).toMatchObject({tone: 'neutral', washed: false});
    expect(glanceTileModel({...view, key: 'garden'}).object).toBeUndefined();
  });

  test('a reading with no figure says its word in the line, ahead of the reader’s line, and has no big figure', () => {
    expect(glanceTileModel({...view, key: 'water', value: 'No reading', missing: true, line: 'Idle'})).toMatchObject({
      state: '',
      line: 'No reading · Idle',
    });
    expect(glanceTileModel({...view, value: 'No reading', missing: true, line: ''}).line).toBe('No reading');
  });
});
