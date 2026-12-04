// stackModel: the Home card leaves out the who's-home filler the chips above it already show; the idle screen keeps every card.
import {describe, expect, test} from 'vitest';
import type {StackCard} from '../../../../src/features/stack/cards.ts';
import {stackModel} from '../../../../src/features/stack/model.ts';
import {STACK_TURN_MS} from '../../../../src/features/stack/rotation.ts';

const card = (key: string, filler = false): StackCard => ({
  key,
  tone: null,
  filler,
  icon: 'house',
  label: key,
  color: '',
  right: '',
  go: null,
  body: [],
  foot: '',
});

test('the Home mode drops the who’s-home filler, the idle mode keeps it', () => {
  const cards = [card('who', true)];
  expect(stackModel(cards, 0, 'home')).toBeNull();
  expect(stackModel(cards, 0, 'idle')).toEqual({card: cards[0], i: 0, n: 1});
  // the came-or-left card is no filler, and shows in both
  expect(stackModel([card('who')], 0, 'home')!.card.key).toBe('who');
  expect(stackModel([card('energy', true), card('who', true)], 0, 'home')).toEqual({
    card: card('energy', true),
    i: 0,
    n: 1,
  });
});

// Beside the Now Playing scene (spec 47) only what needs attention shows: the cards with a tone, red or amber, take turns among themselves
describe('attention only', () => {
  const toned = (key: string, tone: 'red' | 'amber'): StackCard => ({...card(key), tone});

  test('the toned cards are kept and take turns; the music card and the fillers are dropped', () => {
    const cards = [card('music'), toned('door', 'amber'), card('energy', true), toned('lights', 'amber'), card('car')];
    const picked = [0, STACK_TURN_MS].map(now => stackModel(cards, now, 'idle', 'attention'));
    expect(picked.map(v => v?.card.key).sort()).toEqual(['door', 'lights']);
    expect(picked[0]?.n).toBe(2);
  });

  test('no toned card: nothing to show', () => {
    expect(stackModel([card('music'), card('car'), card('energy', true)], 0, 'idle', 'attention')).toBeNull();
  });

  test('a red card stays alone, as beside the clock', () => {
    const cards = [toned('alert', 'red'), toned('door', 'amber'), card('music')];
    expect(stackModel(cards, 0, 'idle', 'attention')).toMatchObject({card: {key: 'alert'}, n: 1});
  });
});
