// The custom pages' rules (spec 40, "The dock and custom pages"): the key a page has, the name it may take, the id made once, and the three writes (add, rename or change the icon, delete).
// Expected values are literals; each write is checked on the raw value it is given, as `SystemDataController.set` hands it.
import {describe, expect, test} from 'vitest';
import type {PanelSystemData} from '../../../src/core/ha.ts';
import {
  canAddPage,
  cleanPageName,
  isPageKey,
  newPageId,
  randomSeed,
  pageIdOf,
  pageKey,
  withPageAdded,
  withPageChanged,
  withoutPage,
} from '../../../src/core/pages.ts';
import {MAX_PAGES} from '../../../src/core/system-data.ts';

const page = (id: string, name = `Page ${id}`, icon = 'sofa') => ({id, name, icon});
const full = Array.from({length: MAX_PAGES}, (_, i) => page(`p${i}`));

describe('isPageKey', () => {
  test('is true for a key of a custom page and false for anything else', () => {
    expect(isPageKey('page:3f2a9c1e')).toBe(true);
    expect(isPageKey('room:kitchen')).toBe(false);
    expect(isPageKey('lights')).toBe(false);
    expect(isPageKey('')).toBe(false);
  });
});

describe('pageKey and pageIdOf', () => {
  test('a page is `page:` and its id', () => {
    expect(pageKey('3f2a9c1e')).toBe('page:3f2a9c1e');
  });

  test('a tab that names a page of the house is that page', () => {
    expect(pageIdOf('page:ab12', [page('zz'), page('ab12')])).toBe('ab12');
  });

  test.each(['page:gone', 'page:', 'room:ab12', 'lights', 'ab12', ''])('%j is no page of the house', tab => {
    expect(pageIdOf(tab, [page('ab12')])).toBeNull();
  });
});

describe('cleanPageName', () => {
  test('is the name without the spaces around it', () => {
    expect(cleanPageName('  Kitchen wall \n')).toBe('Kitchen wall');
  });

  test.each(['', '   ', '\t\n'])('%j is no name', raw => {
    expect(cleanPageName(raw)).toBeNull();
  });

  test('24 characters are a name and 25 are not, counted as a person counts them', () => {
    expect(cleanPageName('a'.repeat(24))).toBe('a'.repeat(24));
    expect(cleanPageName('a'.repeat(25))).toBeNull();
    expect(cleanPageName('é'.repeat(24))).toBe('é'.repeat(24));
    expect(cleanPageName('🏠'.repeat(24))).toBe('🏠'.repeat(24));
    expect(cleanPageName('🏠'.repeat(25))).toBeNull();
  });

  test('the spaces count only once they are trimmed', () => {
    expect(cleanPageName(` ${'a'.repeat(24)} `)).toBe('a'.repeat(24));
  });
});

describe('newPageId', () => {
  test('is the first eight characters of the random id, hyphens left out', () => {
    expect(newPageId([], () => '3f2a9c1e-7b4d-4e6a-8c1d-5a9b0e2f7d34')).toBe('3f2a9c1e');
  });

  test('draws again for an id a page has', () => {
    const draws = ['3f2a9c1e-0000-4000-8000-000000000000', '0b7d5e42-0000-4000-8000-000000000000'];
    expect(newPageId([page('3f2a9c1e')], () => draws.shift()!)).toBe('0b7d5e42');
  });
});

describe('newPageId, whatever the random id does', () => {
  test('ends when every draw is taken: it gives an id of the whole random id and the count, not a loop', () => {
    const same = '3f2a9c1e-7b4d-4e6a-8c1d-5a9b0e2f7d34';
    expect(newPageId([page('3f2a9c1e')], () => same)).toBe('3f2a9c1e7b4d4e6a8c1d5a9b0e2f7d341');
  });
});

describe('randomSeed', () => {
  test('is the random id of a secure context', () => {
    expect(randomSeed({randomUUID: () => 'aaaa-bbbb', getRandomValues: a => a})).toBe('aaaa-bbbb');
  });

  test('is made of random bytes where the page is served over plain HTTP and `randomUUID` is not there', () => {
    const bytes = Uint8Array.from([0, 1, 2, 15, 16, 255, 171, 205, 1, 2, 3, 4, 5, 6, 7, 8]);
    const seed = randomSeed({
      getRandomValues: a => {
        a.set(bytes);
        return a;
      },
    });
    expect(seed).toBe('0001020f10ffabcd0102030405060708');
  });

  test('is made of random bytes where `randomUUID` throws', () => {
    const seed = randomSeed({
      randomUUID: () => {
        throw new TypeError('not a secure context');
      },
      getRandomValues: a => a.fill(10),
    });
    expect(seed).toBe('0a'.repeat(16));
  });

  test('the first eight characters of the fallback make an id, as the random id does', () => {
    const seed = randomSeed({getRandomValues: a => a.fill(171)});
    expect(newPageId([], () => seed)).toBe('abababab');
  });
});

describe('canAddPage', () => {
  test('is true up to the eighth page and false at eight', () => {
    expect(canAddPage([])).toBe(true);
    expect(canAddPage(full.slice(0, MAX_PAGES - 1))).toBe(true);
    expect(canAddPage(full)).toBe(false);
  });
});

describe('withPageAdded', () => {
  test('appends the page with its name trimmed', () => {
    const data: PanelSystemData = {pages: [page('aa')]};
    expect(withPageAdded(data, {id: 'bb', name: ' Hall ', icon: 'door'})).toEqual({
      pages: [page('aa'), {id: 'bb', name: 'Hall', icon: 'door'}],
    });
  });

  test('the first page of a house with none saved', () => {
    expect(withPageAdded(null, page('aa', 'Den'))).toEqual({pages: [page('aa', 'Den')]});
  });

  test('is refused at eight pages, for a bad name and for an id the house has', () => {
    expect(withPageAdded({pages: full}, page('new'))).toBeNull();
    expect(withPageAdded({}, page('new', '  '))).toBeNull();
    expect(withPageAdded({pages: [page('aa')]}, page('aa', 'Again'))).toBeNull();
  });

  test('does not change what it was given', () => {
    const data: PanelSystemData = {pages: [page('aa')]};
    withPageAdded(data, page('bb'));
    expect(data).toEqual({pages: [page('aa')]});
  });
});

describe('withPageChanged', () => {
  test('gives the page its new name and icon, in its place', () => {
    const data: PanelSystemData = {pages: [page('aa'), page('bb'), page('cc')]};
    expect(withPageChanged(data, 'bb', {name: ' Office ', icon: 'desk'})).toEqual({
      pages: [page('aa'), {id: 'bb', name: 'Office', icon: 'desk'}, page('cc')],
    });
  });

  test('is refused for a page the house does not have and for a bad name', () => {
    expect(withPageChanged({pages: [page('aa')]}, 'zz', {name: 'X', icon: 'desk'})).toBeNull();
    expect(withPageChanged({pages: [page('aa')]}, 'aa', {name: '', icon: 'desk'})).toBeNull();
    expect(withPageChanged(null, 'aa', {name: 'X', icon: 'desk'})).toBeNull();
  });
});

describe('withoutPage', () => {
  const data: PanelSystemData = {
    pages: [page('aa'), page('bb')],
    layouts: {
      home: {tablet: {items: [{key: 'card:weather', size: 'l'}], hidden: []}},
      'page:aa': {tablet: {items: [{key: 'scene:scene.dinner', size: 's'}], hidden: []}},
      'page:bb': {phone: {items: [], hidden: []}},
    },
    dock: {order: ['air', 'page:aa', 'page:bb', 'car'], hidden: ['page:aa', 'lights']},
  };

  test('takes the page, its layouts and its place in the dock in one patch, and leaves the rest', () => {
    expect(withoutPage(data, 'aa')).toEqual({
      pages: [page('bb')],
      layouts: {
        home: {tablet: {items: [{key: 'card:weather', size: 'l'}], hidden: []}},
        'page:bb': {phone: {items: [], hidden: []}},
      },
      dock: {order: ['air', 'page:bb', 'car'], hidden: ['lights']},
    });
  });

  test('a house that saved no layouts and no dock has nothing of them to take', () => {
    expect(withoutPage({pages: [page('aa')]}, 'aa')).toEqual({pages: []});
  });

  test('is refused for a page the house does not have', () => {
    expect(withoutPage(data, 'zz')).toBeNull();
    expect(withoutPage(null, 'aa')).toBeNull();
  });

  test('does not change what it was given', () => {
    const copy = structuredClone(data);
    withoutPage(data, 'aa');
    expect(data).toEqual(copy);
  });
});

describe('the writes, on a value that holds what another version wrote', () => {
  const raw = {
    pages: [
      {id: 'aa', name: 'Kitchen', icon: 'desk', accent: 'teal'},
      {id: 'bb', name: 'Hall', icon: 'door', pinned: true},
    ],
    layouts: {
      home: {
        tablet: {items: [{key: 'card:weather', size: 'l', tint: 'warm'}], hidden: []},
        wall: {items: [], hidden: []},
      },
      'page:aa': {tablet: {items: [], hidden: []}},
      'page:bb': {phone: {items: [{key: 'scene:scene.dinner', size: 's', note: 'x'}], hidden: [], zoom: 2}},
    },
    dock: {order: ['page:aa', 'car'], hidden: ['page:aa'], compact: true},
    pictures: {kitchen: {kind: 'a'}},
  } as unknown as PanelSystemData;

  test('a delete keeps the layout classes, item fields, dock keys and page fields it does not know', () => {
    expect(withoutPage(raw, 'aa')).toEqual({
      pages: [{id: 'bb', name: 'Hall', icon: 'door', pinned: true}],
      layouts: {
        home: {
          tablet: {items: [{key: 'card:weather', size: 'l', tint: 'warm'}], hidden: []},
          wall: {items: [], hidden: []},
        },
        'page:bb': {phone: {items: [{key: 'scene:scene.dinner', size: 's', note: 'x'}], hidden: [], zoom: 2}},
      },
      dock: {order: ['car'], hidden: [], compact: true},
    });
  });

  test('a rename keeps the fields of the page it does not know, and the other pages as they are', () => {
    expect(withPageChanged(raw, 'aa', {name: 'Pantry', icon: 'moon'})).toEqual({
      pages: [
        {id: 'aa', name: 'Pantry', icon: 'moon', accent: 'teal'},
        {id: 'bb', name: 'Hall', icon: 'door', pinned: true},
      ],
    });
  });

  test('an add keeps the pages as they are, fields of another version included', () => {
    expect(withPageAdded(raw, page('cc', 'Den', 'bed'))).toEqual({
      pages: [
        {id: 'aa', name: 'Kitchen', icon: 'desk', accent: 'teal'},
        {id: 'bb', name: 'Hall', icon: 'door', pinned: true},
        {id: 'cc', name: 'Den', icon: 'bed'},
      ],
    });
  });

  test('a delete from a dock that lacks a list, or holds what is not a key, keeps the dock’s other keys and drops the rest', () => {
    const odd = {pages: [page('aa')], dock: {hidden: ['page:aa', 7, 'car'], note: 'x'}} as unknown as PanelSystemData;
    expect(withoutPage(odd, 'aa')).toEqual({pages: [], dock: {order: [], hidden: ['car'], note: 'x'}});
  });

  test('a delete from a value whose layouts or dock are not records names them not', () => {
    const odd = {pages: [page('aa')], layouts: 3, dock: 'x'} as unknown as PanelSystemData;
    expect(withoutPage(odd, 'aa')).toEqual({pages: []});
  });
});
