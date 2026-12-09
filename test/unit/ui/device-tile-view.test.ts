// tileView: what a device tile says and wears for a model, as a table: its words, the tone and wash it takes, whether it is a button or
// a slider, and what a screen reader is told. The element draws this and holds none of it (ADR 0044).
import {describe, expect, test} from 'vitest';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {en} from '../../../src/core/i18n/en.ts';
import {fr} from '../../../src/core/i18n/fr.ts';
import {OBJECT_KEYS, isObjectKey, kindMessage} from '../../../src/ui/object-keys.ts';
import {ICONS} from '../../../src/ui/icons.ts';
import {iconFor, tileView, TONES, type TileModel} from '../../../src/ui/device-tile-view.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});
const french = createMessages({language: 'fr', tag: 'fr-CA'}).t;

const base: TileModel = {name: 'Front door', state: 'Locked'};

describe('the words', () => {
  test('the name and the state are the owner’s, and the label holds both for a screen reader', () => {
    const v = tileView(base, t);
    expect([v.name, v.state, v.label]).toEqual(['Front door', 'Locked', 'Front door, Locked']);
  });
  test('the kind line is the owner’s, else the drawn object’s own word, else nothing', () => {
    expect(tileView({...base, kind: 'Lights · 4 bulbs', object: 'lamp'}, t).kind).toBe('Lights · 4 bulbs');
    expect(tileView({...base, object: 'garage'}, t).kind).toBe('Garage door');
    expect(tileView({...base, kind: '', object: 'waterHeater'}, french).kind).toBe('Chauffe-eau');
    expect(tileView(base, t).kind).toBe('');
  });
  test('a screen reader hears the kind line then the hint after the name, and the slider is named by the owner or by the name', () => {
    expect(tileView({...base, kind: 'Speaker · Test tone', hint: 'Opens the controls'}, t).description).toBe(
      'Speaker · Test tone. Opens the controls',
    );
    expect(tileView({...base, hint: 'Opens the controls'}, t).description).toBe('Opens the controls');
    expect(tileView(base, t).description).toBe('');
    expect(tileView({...base, slide: true}, t).sliderLabel).toBe('Front door');
    expect(tileView({...base, slide: true, slideLabel: 'Kitchen volume'}, t).sliderLabel).toBe('Kitchen volume');
  });
  test('an unavailable device says so in the panel’s language, whatever state it was given', () => {
    expect(tileView({...base, unavailable: true}, t).state).toBe('Unavailable');
    expect(tileView({...base, unavailable: true}, french).label).toBe('Front door, Indisponible');
  });
});

describe('a summary tile: a status line under the figure and a chevron', () => {
  test('without a line the tile is the usual one: no summary, no line, no chevron', () => {
    expect(tileView(base, t)).toMatchObject({summary: false, line: '', chevron: false});
  });
  test('the summary flag makes it a summary, and a screen reader hears the line after the name and the figure', () => {
    const v = tileView(
      {name: 'Lights', state: '4 on', summary: true, line: 'Kitchen 59% · Office 78%', chevron: true, acts: true},
      t,
    );
    expect(v).toMatchObject({summary: true, line: 'Kitchen 59% · Office 78%', chevron: true});
    expect(v.label).toBe('Lights, 4 on, Kitchen 59% · Office 78%');
  });
  test('a line alone is no summary, a summary with no line is one, and an unavailable device keeps only its own word', () => {
    expect(tileView({...base, line: 'Idle'}, t).summary).toBe(false);
    expect(tileView({...base, summary: true, line: ''}, t).summary).toBe(true);
    expect(tileView({...base, line: 'Idle', unavailable: true}, t).label).toBe('Front door, Unavailable');
  });
});

describe('a note: an observation under the line (spec 37)', () => {
  test('none by default; a note is drawn and heard last, after the line', () => {
    expect(tileView(base, t).note).toBe('');
    const v = tileView(
      {name: 'Water heater', state: '0 W', line: '3.2 kWh today', note: 'Used 3.1 kWh more than usual yesterday.'},
      t,
    );
    expect(v.note).toBe('Used 3.1 kWh more than usual yesterday.');
    expect(v.label).toBe('Water heater, 0 W, 3.2 kWh today, Used 3.1 kWh more than usual yesterday.');
  });
  test('an unavailable device keeps only its own word', () => {
    const v = tileView({...base, note: 'Used 3.1 kWh more than usual yesterday.', unavailable: true}, t);
    expect([v.note, v.label]).toEqual(['', 'Front door, Unavailable']);
  });
});

describe('marks: small words that compare a tile with its neighbours (spec 48)', () => {
  test('none by default; marks are said after the state, before the line and the note', () => {
    expect(tileView({name: 'Office', state: '20.4°'}, t).marks).toEqual([]);
    const view = tileView(
      {
        name: 'Office',
        state: '20.4°',
        marks: [{text: 'Driest'}, {text: 'Battery 15%', tone: 'warn'}],
        line: '38%',
        note: 'Warmer',
      },
      t,
    );
    expect(view.marks).toHaveLength(2);
    expect(view.label).toBe('Office, 20.4°, Driest, Battery 15%, 38%, Warmer');
  });

  test('an unavailable tile has none', () => {
    const view = tileView({name: 'Office', state: '20.4°', unavailable: true, marks: [{text: 'Driest'}]}, t);
    expect(view.marks).toEqual([]);
    expect(view.label).not.toContain('Driest');
  });
});

describe('the tone and the wash', () => {
  test.each<[string, Partial<TileModel>, {tone: string; lit: boolean; wash: object}]>([
    ['at rest, nothing', {tone: 'light'}, {tone: 'light', lit: false, wash: {shape: 'none'}}],
    [
      'on, a state of two: a diagonal',
      {tone: 'light', active: true},
      {tone: 'light', lit: true, wash: {shape: 'diagonal'}},
    ],
    [
      'on with a level: a fill from the left',
      {tone: 'light', active: true, level: 0.64},
      {tone: 'light', lit: true, wash: {shape: 'fill', fraction: 0.64}},
    ],
    [
      'a level at rest shows no wash: the wash is 0 at rest',
      {tone: 'light', level: 0.64},
      {tone: 'light', lit: false, wash: {shape: 'none'}},
    ],
    ['needs a look', {tone: 'heat', attention: true}, {tone: 'heat', lit: true, wash: {shape: 'diagonal'}}],
    [
      'a look with no tone of its own is a warning',
      {attention: true},
      {tone: 'warn', lit: true, wash: {shape: 'diagonal'}},
    ],
    ['lit with no tone has nothing to wash with', {active: true}, {tone: 'neutral', lit: true, wash: {shape: 'none'}}],
    [
      'washed: a calm thing wears its tone without being lit (a closed door), and Material leaves it neutral',
      {tone: 'ok', washed: true},
      {tone: 'ok', lit: false, wash: {shape: 'diagonal'}},
    ],
    [
      'washed with no tone has nothing to wash with',
      {washed: true},
      {tone: 'neutral', lit: false, wash: {shape: 'none'}},
    ],
    [
      'unavailable is neutral and unlit, however it was asked',
      {tone: 'light', active: true, attention: true, washed: true, level: 0.5, unavailable: true},
      {tone: 'neutral', lit: false, wash: {shape: 'none'}},
    ],
    [
      'a level past either end is kept in the tile',
      {tone: 'ok', active: true, level: 1.7},
      {tone: 'ok', lit: true, wash: {shape: 'fill', fraction: 1}},
    ],
    ['and below', {tone: 'ok', active: true, level: -3}, {tone: 'ok', lit: true, wash: {shape: 'fill', fraction: 0}}],
    [
      'a level that is not a number is no level',
      {tone: 'ok', active: true, level: Number.NaN},
      {tone: 'ok', lit: true, wash: {shape: 'diagonal'}},
    ],
  ])('%s', (_what, patch, want) => {
    const v = tileView({...base, ...patch}, t);
    expect({tone: v.tone, lit: v.lit, wash: v.wash}).toEqual(want);
  });

  test('only a reachable device needs a look', () => {
    expect(tileView({...base, attention: true}, t).attention).toBe(true);
    expect(tileView({...base, attention: true, unavailable: true}, t).attention).toBe(false);
    expect(tileView({...base, active: true}, t).attention).toBe(false);
  });

  test('every tone is a word the tokens draw', () => {
    expect(TONES).toEqual([
      'neutral',
      'light',
      'heat',
      'cool',
      'energy',
      'security',
      'car',
      'air',
      'media',
      'ok',
      'warn',
      'bad',
    ]);
  });
});

describe('what the tile is to a hand and to a screen reader', () => {
  test.each<[string, Partial<TileModel>, {tappable: boolean; slidable: boolean; percent: number | undefined}]>([
    ['a plain readout', {}, {tappable: false, slidable: false, percent: undefined}],
    ['a tap acts', {acts: true}, {tappable: true, slidable: false, percent: undefined}],
    [
      'a slide sets the level, shown in whole percents',
      {slide: true, level: 0.644},
      {tappable: false, slidable: true, percent: 64},
    ],
    ['both', {acts: true, slide: true, level: 1}, {tappable: true, slidable: true, percent: 100}],
    ['a slide with no level yet starts from nothing', {slide: true}, {tappable: false, slidable: true, percent: 0}],
    [
      'an unavailable device refuses both',
      {acts: true, slide: true, level: 0.5, unavailable: true},
      {tappable: false, slidable: false, percent: 50},
    ],
    ['a level with no slide is only drawn', {level: 0.3}, {tappable: false, slidable: false, percent: 30}],
  ])('%s', (_what, patch, want) => {
    const v = tileView({...base, ...patch}, t);
    expect({tappable: v.tappable, slidable: v.slidable, percent: v.percent}).toEqual(want);
    expect(v.level === undefined ? undefined : Math.round(v.level * 100)).toBe(
      patch.level === undefined ? undefined : want.percent,
    );
  });
});

describe('the badge and the object', () => {
  test('an icon of the owner’s wins; else the object’s; else the house', () => {
    expect(tileView({...base, icon: 'lock', object: 'door'}, t).icon).toBe('lock');
    expect(tileView({...base, object: 'door'}, t).icon).toBe('door');
    expect(tileView(base, t).icon).toBe('house');
    expect(tileView(base, t).object).toBeUndefined();
    expect(tileView({...base, object: 'fan'}, t).object).toBe('fan');
  });
  test.each(OBJECT_KEYS)('the %s has an icon the kit draws', object => {
    expect(Object.keys(ICONS)).toContain(iconFor(object));
  });
});

describe('the object set', () => {
  test('is the twenty-three kinds of spec 30, its heating tiles and the three Apple players, each named in both languages', () => {
    expect(OBJECT_KEYS).toHaveLength(26);
    expect(new Set(OBJECT_KEYS).size).toBe(26);
    for (const key of OBJECT_KEYS) {
      expect(en, key).toHaveProperty([kindMessage(key)]);
      expect(fr[kindMessage(key)], key).toBeTruthy();
    }
  });
  test('a word is an object only when it is in the set', () => {
    expect(isObjectKey('garage')).toBe(true);
    expect(isObjectKey('toaster')).toBe(false);
  });
});

describe('a target: a level the device is set to, not one it is at (a thermostat’s setpoint)', () => {
  const setpoint: TileModel = {
    name: 'Office',
    state: '21°',
    tone: 'heat',
    washed: true,
    level: 0.64,
    slide: true,
    slideStep: 0.02,
    target: true,
    glow: true,
  };

  test('the fill is the level in the tone, on a tile that is on and not lit, and the model’s flags reach the view', () => {
    const view = tileView(setpoint, t);
    expect(view).toMatchObject({
      lit: false,
      washed: true,
      wash: {shape: 'fill', fraction: 0.64},
      target: true,
      glow: true,
    });
    expect(view.slideStep).toBe(0.02);
    expect(view.slidable).toBe(true);
    expect(view.percent).toBe(64);
  });

  test('a tile with no level has no target to speak of, and a step that is no step is none', () => {
    expect(tileView({...setpoint, level: undefined, slide: false}, t).target).toBe(false);
    expect(tileView({...setpoint, slideStep: 0}, t).slideStep).toBeUndefined();
    expect(tileView({...setpoint, slideStep: undefined}, t).slideStep).toBeUndefined();
    expect(tileView(base, t)).toMatchObject({target: false, glow: false, slideStep: undefined});
  });

  test('while a hand sets it, the large state is the setpoint’s words; a level that is no target shows its percent', () => {
    expect(tileView({...setpoint, state: '20.8°', slideText: '18°', preview: true}, t).state).toBe('18°');
    expect(tileView({...setpoint, state: '20.8°', slideText: '18°'}, t).state).toBe('20.8°');
    const light: TileModel = {name: 'Kitchen', state: '59%', tone: 'light', active: true, level: 0.83, slide: true};
    expect(tileView({...light, preview: true}, t).state).toBe('83%');
    expect(tileView(light, t).state).toBe('59%');
    // a tile nobody may slide, or one that cannot be reached, shows what it is
    expect(tileView({...light, slide: false, preview: true}, t).state).toBe('59%');
    expect(tileView({...light, unavailable: true, preview: true}, t).state).toBe('Unavailable');
  });

  test('off has no wash: the tile is neither lit nor washed', () => {
    expect(tileView({...setpoint, washed: false, level: undefined, slide: false, state: 'Off'}, t).wash).toEqual({
      shape: 'none',
    });
  });
});
