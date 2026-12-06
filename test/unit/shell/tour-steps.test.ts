// `tourSteps(env)`: the tour's coach marks from what this screen has (spec 42, Install 15): up to six, in the order the dock, a tile's tap, a tile's slide, the pill, the gear and edit mode's hold;
// a step whose target is not on screen is left out, and the hold only for a person who may arrange. Checked on the full and the bare test house, in English and French.
import {describe, expect, test} from 'vitest';
import * as bare from '../../houses/bare.mjs';
import {fakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';
import type {Translate} from '../../../src/core/i18n/messages.ts';
import {TOUR_TARGETS, tourSteps, type TourEnv, type TourTarget} from '../../../src/shell/tour-steps.ts';

const bareHouse = fakeHass.fromHouse(bare);
const key: Translate = id => id;
const everything = new Set<TourTarget>(TOUR_TARGETS);
const envOf = (onScreen: ReadonlySet<TourTarget>, arrange: boolean, t: Translate = key): TourEnv => ({
  onScreen,
  arrange,
  t,
});
const ids = (env: TourEnv) => tourSteps(env).map(step => step.id);

describe('which steps there are', () => {
  test('a screen with everything, for a person who may arrange, has all six in order', () => {
    expect(ids(envOf(everything, true))).toEqual(['dock', 'tap', 'slide', 'pill', 'gear', 'hold']);
  });

  test('each step names the target it points at', () => {
    const targets = Object.fromEntries(tourSteps(envOf(everything, true)).map(step => [step.id, step.target]));
    expect(targets).toEqual({dock: 'dock', tap: 'tile', slide: 'slider', pill: 'pill', gear: 'gear', hold: 'tile'});
  });

  test('a person who may not arrange has no hold', () => {
    expect(ids(envOf(everything, false))).toEqual(['dock', 'tap', 'slide', 'pill', 'gear']);
  });

  test('a step whose target is not on screen is left out', () => {
    const without = (target: TourTarget) => new Set([...everything].filter(on => on !== target));
    expect(ids(envOf(without('slider'), true))).toEqual(['dock', 'tap', 'pill', 'gear', 'hold']);
    expect(ids(envOf(without('pill'), true))).toEqual(['dock', 'tap', 'slide', 'gear', 'hold']);
    expect(ids(envOf(without('dock'), false))).toEqual(['tap', 'slide', 'pill', 'gear']);
    // the tap and the hold both point at a tile: with none on screen, neither has one
    expect(ids(envOf(without('tile'), true))).toEqual(['dock', 'slide', 'pill', 'gear']);
  });

  test('nothing on screen, no tour', () => {
    expect(tourSteps(envOf(new Set(), true))).toEqual([]);
  });
});

// the words come from the house's own catalog: each house, in each language, says every step
const inLanguage = (hass: typeof fullHouse, language: string) =>
  ({...hass, locale: {...hass.locale, language}}) as typeof fullHouse;

describe.each([
  ['the full house', fullHouse],
  ['the bare house', bareHouse],
])('the words on %s', (_, hass) => {
  test('in English', () => {
    const {t} = storeOf(inLanguage(hass, 'en'));
    const steps = tourSteps(envOf(everything, true, t));
    expect(steps.map(step => step.title)).toEqual([
      'Sections live here',
      'Tap a tile for its details',
      'Slide a light to dim it',
      'What the house is doing',
      'Settings are here',
      'Hold to rearrange',
    ]);
    for (const step of steps) expect(step.text.length, step.id).toBeGreaterThan(10);
  });

  test('in French, each step with its own words', () => {
    const english = tourSteps(envOf(everything, true, storeOf(inLanguage(hass, 'en')).t));
    const french = tourSteps(envOf(everything, true, storeOf(inLanguage(hass, 'fr')).t));
    expect(french).toHaveLength(6);
    expect(french[0].title).toBe('Les sections sont ici');
    french.forEach((step, i) => {
      expect(step.title, step.id).not.toBe(english[i].title);
      expect(step.text, step.id).not.toBe(english[i].text);
    });
  });
});
