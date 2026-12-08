// openingLine: the pill's sentences in English and French.
import {describe, expect, test} from 'vitest';
import {openingLine} from '../../../../src/features/climate/opening-line.ts';
import type {OpeningFact} from '../../../../src/providers/openings.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const NOW = 10_000_000;
const sensor = (deviceClass: string) => ({name: 'Front door', deviceClass}) as never;
const open = (others: number, minutes: number): OpeningFact => ({
  kind: 'open',
  sensor: sensor('door'),
  since: NOW - minutes * 60_000 - 5_000,
  others,
});
const closed = (deviceClass: string, minutes: number): OpeningFact => ({
  kind: 'closed',
  sensor: sensor(deviceClass),
  at: NOW - minutes * 60_000,
});
const french = () => {
  const hass = {...fullHouse, locale: {...fullHouse.locale, language: 'fr'}};
  return storeOf(hass).t;
};
const english = storeOf(fullHouse).t;

describe('openingLine', () => {
  test('says nothing without a fact', () => {
    expect(openingLine(null, NOW, english)).toBeNull();
  });

  test('an opening open, alone and with others', () => {
    expect(openingLine(open(0, 12), NOW, english)).toBe('Front door open 12 min while the heat runs');
    expect(openingLine(open(1, 12), NOW, english)).toBe('Front door and 1 more open 12 min while the heat runs');
    expect(openingLine(open(2, 5), NOW, english)).toBe('Front door and 2 more open 5 min while the heat runs');
  });

  test('the last close, just now and minutes ago, for a door and a window', () => {
    expect(openingLine(closed('door', 0), NOW, english)).toBe('Last door closed just now');
    expect(openingLine(closed('door', 3), NOW, english)).toBe('Last door closed 3 min ago');
    expect(openingLine(closed('window', 3), NOW, english)).toBe('Last window closed 3 min ago');
    expect(openingLine(closed('opening', 3), NOW, english)).toBe('Last door closed 3 min ago');
  });

  test('in French', () => {
    const t = french();
    expect(openingLine(open(0, 12), NOW, t)).toBe('Front door : 12 min d’ouverture, chauffage en marche');
    expect(openingLine(open(2, 12), NOW, t)).toContain('et 2 autres');
    expect(openingLine(closed('window', 3), NOW, t)).toBe('Dernière fenêtre fermée il y a 3 min');
    expect(openingLine(closed('door', 0), NOW, t)).toBe('Dernière porte fermée à l’instant');
  });
});
