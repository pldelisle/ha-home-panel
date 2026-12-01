// flipFrom at the pure seam (ADR 0005): the transform that maps a sheet's box onto the tile it grew out of, and nothing when there is no tile to grow out of.
import {describe, expect, test} from 'vitest';
import {
  contentInKeyframes,
  flipFrom,
  flipTransform,
  growKeyframes,
  riseKeyframes,
  shrinkAwayKeyframes,
  shrinkIntoKeyframes,
} from '../../../src/ui/sheet-flip.ts';

const screen = {width: 1024, height: 768};
const sheet = {x: 100, y: 60, width: 800, height: 600};

describe('flipFrom', () => {
  const table: [string, Parameters<typeof flipFrom>[0], ReturnType<typeof flipFrom>][] = [
    [
      'a tile inside the sheet',
      {x: 200, y: 100, width: 400, height: 300},
      {translateX: 100, translateY: 40, scaleX: 0.5, scaleY: 0.5},
    ],
    [
      'a tile to the left and above',
      {x: 20, y: 10, width: 160, height: 120},
      {translateX: -80, translateY: -50, scaleX: 0.2, scaleY: 0.2},
    ],
    ['a wide row', {x: 100, y: 500, width: 800, height: 60}, {translateX: 0, translateY: 440, scaleX: 1, scaleY: 0.1}],
    ['a box that is not drawn', {x: 200, y: 100, width: 0, height: 300}, undefined],
    ['a box with no number', {x: Number.NaN, y: 100, width: 100, height: 100}, undefined],
    ['a tile below the screen', {x: 200, y: 800, width: 100, height: 100}, undefined],
    ['a tile right of the screen', {x: 1024, y: 100, width: 100, height: 100}, undefined],
    ['a tile above the screen', {x: 200, y: -120, width: 100, height: 100}, undefined],
    ['a tile left of the screen', {x: -100, y: 100, width: 100, height: 100}, undefined],
  ];
  test.each(table)('%s', (_name, origin, expected) => {
    expect(flipFrom(origin, sheet, screen)).toEqual(expected);
  });

  test('a tile half off the screen still counts', () => {
    expect(flipFrom({x: -50, y: 100, width: 100, height: 100}, sheet, screen)).toBeDefined();
  });

  test('with no screen given only a drawn box is asked for', () => {
    expect(flipFrom({x: 5000, y: 5000, width: 10, height: 10}, sheet)).toBeDefined();
  });

  test('a sheet that is not drawn has nothing to map onto', () => {
    expect(flipFrom({x: 0, y: 0, width: 10, height: 10}, {x: 0, y: 0, width: 0, height: 0}, screen)).toBeUndefined();
  });
});

describe('keyframes', () => {
  const flip = {translateX: 100, translateY: 40, scaleX: 0.5, scaleY: 0.25};

  test('the transform names the translation and the scale', () => {
    expect(flipTransform(flip)).toBe('translate(100px, 40px) scale(0.5, 0.25)');
  });

  test('the grow runs from the tile to the sheet, from the top left, and its corner follows', () => {
    const [from, to] = growKeyframes(flip, '18px', '30px');
    expect(from).toMatchObject({
      transform: 'translate(100px, 40px) scale(0.5, 0.25)',
      borderRadius: '18px',
      transformOrigin: 'top left',
    });
    expect(to).toMatchObject({transform: 'none', borderRadius: '30px'});
  });

  test('the way back is the grow reversed', () => {
    const [from, to] = shrinkIntoKeyframes(flip, '18px', '30px');
    expect(from).toMatchObject({transform: 'none', borderRadius: '30px'});
    expect(to).toMatchObject({transform: 'translate(100px, 40px) scale(0.5, 0.25)', borderRadius: '18px'});
  });

  test('the content is clear for a third, then fades in', () => {
    expect(contentInKeyframes()).toEqual([{opacity: 0}, {opacity: 0, offset: 1 / 3}, {opacity: 1}]);
  });

  test('the modal rise starts at 0.94, 8 px down and clear; the exit ends at 0.96 and clear', () => {
    expect(riseKeyframes()[0]).toEqual({opacity: 0, transform: 'translateY(8px) scale(0.94)'});
    expect(shrinkAwayKeyframes()[1]).toEqual({opacity: 0, transform: 'scale(0.96)'});
  });
});
