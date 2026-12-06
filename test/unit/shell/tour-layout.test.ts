// Where a tour step's card sits beside its target (spec 42, Install 15): under it, over it, or beside a target that is tall, and always inside the screen.
import {describe, expect, test} from 'vitest';
import {cardPlace, cutOut, type Box} from '../../../src/shell/tour-layout.ts';

const TABLET = {width: 1024, height: 768};
const PHONE = {width: 390, height: 844};
const box = (left: number, top: number, width: number, height: number): Box => ({left, top, width, height});

describe('cutOut', () => {
  test('is the target grown by the margin on every side', () => {
    expect(cutOut(box(100, 50, 40, 30), 6)).toEqual(box(94, 44, 52, 42));
  });
});

describe('cardPlace', () => {
  test('a target in the top half has its card under it, centred on it', () => {
    expect(cardPlace(box(462, 20, 100, 40), TABLET, 320)).toEqual({edge: 'top', offset: 72, left: 352, width: 320});
  });

  test('a target in the bottom half has its card over it', () => {
    // the card's bottom edge sits 12 above the target's top: the distance from the screen's bottom
    expect(cardPlace(box(20, 780, 350, 64), PHONE, 366)).toEqual({
      edge: 'bottom',
      offset: 844 - 780 + 12,
      left: 12,
      width: 366,
    });
  });

  test('stays inside the screen on both sides', () => {
    expect(cardPlace(box(0, 20, 40, 40), TABLET, 320).left).toBe(12);
    expect(cardPlace(box(984, 20, 40, 40), TABLET, 320).left).toBe(1024 - 12 - 320);
  });

  test('a target that is tall, a dock down the side, has its card beside it', () => {
    expect(cardPlace(box(0, 0, 96, 768), TABLET, 320)).toEqual({edge: 'side', offset: 12, left: 108, width: 320});
  });

  test('the card is no wider than the screen less its margins', () => {
    expect(cardPlace(box(10, 20, 40, 40), PHONE, 600).width).toBe(366);
  });

  test('with no target, the card is in the middle of the top half', () => {
    expect(cardPlace(null, TABLET, 320)).toEqual({edge: 'top', offset: 192, left: 352, width: 320});
  });
});
