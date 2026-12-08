// The page view (core/page-view.ts): the person's Tiles or List choice for a dashboard, read at the edge, saved as a patch of their user data, and the layout the list makes of the page's items.
import {describe, expect, test} from 'vitest';
import {listed, parseViews, viewOf, withView} from '../../../src/core/page-view.ts';
import {parseUserData} from '../../../src/core/system-data.ts';

describe('parseViews', () => {
  test('keeps the pages set to list and drops any other value', () => {
    expect(parseViews({climate: 'list', lights: 'tiles', energy: 3})).toEqual({climate: 'list'});
  });

  test('is undefined for nothing kept, or for a value that is no record', () => {
    expect(parseViews({climate: 'grid'})).toBeUndefined();
    expect(parseViews(['climate'])).toBeUndefined();
    expect(parseViews(null)).toBeUndefined();
  });

  test('the user data reads its views, and leaves them out when none is good', () => {
    expect(parseUserData({views: {climate: 'list'}, tour: 'done'})).toEqual({views: {climate: 'list'}, tour: 'done'});
    expect(parseUserData({views: 'list'})).toEqual({});
  });
});

describe('viewOf', () => {
  test('is list where the person chose it, tiles otherwise', () => {
    expect(viewOf({climate: 'list'}, 'climate')).toBe('list');
    expect(viewOf({climate: 'list'}, 'lights')).toBe('tiles');
    expect(viewOf(undefined, 'climate')).toBe('tiles');
  });
});

describe('withView', () => {
  test('sets a page to list, keeping the other pages as they were', () => {
    expect(withView({views: {energy: 'list'}, tour: 'done'}, 'climate', 'list')).toEqual({
      views: {energy: 'list', climate: 'list'},
    });
  });

  test('tiles takes the page out, and nothing before is an empty start', () => {
    expect(withView({views: {climate: 'list'}}, 'climate', 'tiles')).toEqual({views: {}});
    expect(withView(null, 'climate', 'list')).toEqual({views: {climate: 'list'}});
  });
});

describe('listed', () => {
  const items = [
    {key: 'climate:house', size: 'l' as const},
    {key: 'thermostat:living', size: 's' as const},
    {key: 'climate:hp', size: 'w' as const},
    {key: 'thermostat:bed', size: 's' as const},
  ];

  test('one full row where the first item of the prefix was, the others of it taken out', () => {
    expect(listed(items, 'thermostat:', 'climate:rooms')).toEqual([
      {key: 'climate:house', size: 'l'},
      {key: 'climate:rooms', size: 'row'},
      {key: 'climate:hp', size: 'w'},
    ]);
  });

  test('a page with none of them is unchanged, and a copy', () => {
    const none = items.filter(item => !item.key.startsWith('thermostat:'));
    const out = listed(none, 'thermostat:', 'climate:rooms');
    expect(out).toEqual(none);
    expect(out).not.toBe(none);
  });
});
