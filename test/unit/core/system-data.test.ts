// The saved shape: the tolerant parser of the panel's system data, the Lights layout it migrates from `light_order`, and the write that leaves it be.
import {describe, expect, test} from 'vitest';
import type {PanelSystemData} from '../../../src/core/ha.ts';
import type {SavedLayout} from '../../../src/core/layout.ts';
import {
  HEATER_PICTURES,
  KEPT_SUMMARIES,
  parseReviewSummaries,
  REVIEW_SUMMARY_KEY,
  withReviewSummary,
  lightsLayout,
  parseSystemData,
  parseUserData,
  withLayout,
  withoutLayout,
  withPicture,
  withLightType,
  LIGHT_TYPES,
  hidesSensitive,
  lookOnly,
  withLookOnly,
} from '../../../src/core/system-data.ts';
import {OBJECT_KEYS} from '../../../src/ui/object-keys.ts';

const layout = (...keys: string[]): SavedLayout => ({items: keys.map(key => ({key, size: 's'})), hidden: []});

describe('parseSystemData', () => {
  test('a good value comes back as it is', () => {
    const good = {
      light_order: ['a', 'b'],
      light_links: [['a', 'b']],
      layouts: {home: {tablet: {items: [{key: 'device:light.hall', size: 'w'}], hidden: ['x']}}},
      dock: {order: ['home', 'air'], hidden: ['car']},
      pages: [{id: 'k1', name: 'Kitchen wall', icon: 'mdi:tablet'}],
    };
    expect(parseSystemData(structuredClone(good))).toEqual(good);
  });

  test.each([null, undefined, 'text', 4, true, ['a'], []])('%j is an empty value, never a throw', raw => {
    expect(parseSystemData(raw)).toEqual({});
  });

  test('an unknown key is kept as it is', () => {
    expect(parseSystemData({future: {a: [1, 2]}, other: 3})).toEqual({future: {a: [1, 2]}, other: 3});
  });

  describe('layouts', () => {
    const ok = {items: [{key: 'a', size: 's'}], hidden: []};

    test.each([
      ['not a record', 'x'],
      ['a list', [ok]],
      ['null', null],
    ])('layouts that are %s are dropped', (_, bad) => {
      expect(parseSystemData({layouts: bad, dock: {order: [], hidden: []}})).toEqual({dock: {order: [], hidden: []}});
    });

    test('a page that is not a record is dropped and the others kept', () => {
      expect(parseSystemData({layouts: {home: 3, lights: {wide: ok}}}).layouts).toEqual({lights: {wide: ok}});
    });

    test('a class that is not one, and a layout that is not a record or has no items list, is dropped', () => {
      const raw = {layouts: {home: {xl: ok, phone: 'x', tablet: {hidden: []}, wide: {items: 'a', hidden: []}, ...{}}}};
      expect(parseSystemData(raw).layouts).toEqual({});
    });

    test('a page left with no layout is dropped', () => {
      expect(parseSystemData({layouts: {home: {phone: null}, lights: {phone: ok}}}).layouts).toEqual({
        lights: {phone: ok},
      });
    });

    test.each([
      ['no key', {size: 's'}],
      ['a key that is not text', {key: 4, size: 's'}],
      ['an empty key', {key: '', size: 's'}],
      ['a size that is not text', {key: 'b', size: 4}],
      ['an empty size', {key: 'b', size: ''}],
      ['no size', {key: 'b'}],
      ['null', null],
      ['text', 'b'],
    ])('an item with %s is dropped and the rest kept', (_, bad) => {
      const raw = {
        layouts: {home: {phone: {items: [{key: 'a', size: 'w'}, bad, {key: 'c', size: 'row'}], hidden: []}}},
      };
      expect(parseSystemData(raw).layouts?.home?.phone?.items).toEqual([
        {key: 'a', size: 'w'},
        {key: 'c', size: 'row'},
      ]);
    });

    test('hidden keeps its text keys only, and a hidden that is not a list is empty', () => {
      const of = (hidden: unknown) =>
        parseSystemData({layouts: {home: {phone: {items: [], hidden}}}}).layouts?.home?.phone?.hidden;
      expect(of(['a', 4, null, 'b'])).toEqual(['a', 'b']);
      expect(of('a')).toEqual([]);
      expect(of(undefined)).toEqual([]);
    });
  });

  test('an item of a size this panel does not know is kept, for resolveLayout to default', () => {
    const raw = {layouts: {home: {phone: {items: [{key: 'a', size: 'xl', extra: 1}], hidden: []}}}};
    expect(parseSystemData(raw).layouts?.home?.phone?.items).toEqual([{key: 'a', size: 'xl'}]);
  });

  describe('dock', () => {
    test.each([['text'], [null], [['a']], [4]])('a dock that is %j is dropped', bad => {
      expect(parseSystemData({dock: bad, light_order: ['a']})).toEqual({light_order: ['a']});
    });

    test('order and hidden keep their text keys; one that is not a list is empty', () => {
      expect(parseSystemData({dock: {order: ['home', 3, 'air'], hidden: 'car'}}).dock).toEqual({
        order: ['home', 'air'],
        hidden: [],
      });
    });
  });

  describe('pages', () => {
    const page = (n: number) => ({id: `p${n}`, name: `Page ${n}`, icon: 'mdi:home'});

    test('a pages value that is not a list is dropped', () => {
      expect(parseSystemData({pages: {id: 'a'}})).toEqual({});
    });

    test.each([
      ['no id', {name: 'A', icon: 'i'}],
      ['an empty id', {id: '', name: 'A', icon: 'i'}],
      ['a name that is not text', {id: 'x', name: 3, icon: 'i'}],
      ['a name of spaces only', {id: 'x', name: '   ', icon: 'i'}],
      ['no icon', {id: 'x', name: 'A'}],
      ['null', null],
    ])('a page with %s is dropped and the rest kept', (_, bad) => {
      expect(parseSystemData({pages: [page(1), bad, page(2)]}).pages).toEqual([page(1), page(2)]);
    });

    test('a page name is trimmed and cut to 24 characters', () => {
      const pages = parseSystemData({
        pages: [
          {id: 'a', name: '  Guests  ', icon: 'i'},
          {id: 'b', name: 'x'.repeat(40), icon: 'i'},
        ],
      }).pages;
      expect(pages?.map(p => p.name)).toEqual(['Guests', 'x'.repeat(24)]);
    });

    test('a page name is cut by characters, so an emoji is not split, and the cut leaves no trailing space', () => {
      const name = `${'a'.repeat(23)} ${'\u{1F600}'.repeat(3)}`;
      const pages = parseSystemData({
        pages: [
          {id: 'a', name, icon: 'i'},
          {id: 'b', name: '\u{1F600}'.repeat(30), icon: 'i'},
        ],
      }).pages;
      expect(pages?.map(p => p.name)).toEqual(['a'.repeat(23), '\u{1F600}'.repeat(24)]);
    });

    test('pages are cut to eight, counting the good ones only', () => {
      const raw = [{id: 'bad'}, ...Array.from({length: 10}, (_, i) => page(i))];
      expect(parseSystemData({pages: raw}).pages?.map(p => p.id)).toEqual([
        'p0',
        'p1',
        'p2',
        'p3',
        'p4',
        'p5',
        'p6',
        'p7',
      ]);
    });

    test('a page id seen twice is kept once', () => {
      expect(parseSystemData({pages: [page(1), {...page(1), name: 'Again'}]}).pages).toEqual([page(1)]);
    });
  });

  describe('pictures', () => {
    test('the four heater pictures a room can have are kept, by item key', () => {
      const pictures = {den: 'baseboard', office: 'convector', hall: 'radiator', loft: 'thermostat'};
      expect(parseSystemData({pictures: {...pictures}}).pictures).toEqual(pictures);
    });

    test('a value that is not one of the four, or not an object at all, is dropped; the good ones stay', () => {
      const raw = {
        pictures: {den: 'baseboard', a: 'heatPump', b: 'lamp', c: 'nonsense', d: 4, e: null, f: ['convector']},
      };
      expect(parseSystemData(raw).pictures).toEqual({den: 'baseboard'});
    });

    test.each([null, 'baseboard', 4, ['baseboard']])('%j is no pictures at all', pictures => {
      expect(parseSystemData({pictures}).pictures).toBeUndefined();
      expect(parseSystemData({pictures, light_order: ['a']})).toEqual({light_order: ['a']});
    });

    test('every picture it keeps is a drawn object', () => {
      for (const picture of HEATER_PICTURES) expect(OBJECT_KEYS).toContain(picture);
    });

    test('another key beside it is left as it is', () => {
      expect(parseSystemData({pictures: {den: 'convector'}, future: 1})).toEqual({
        pictures: {den: 'convector'},
        future: 1,
      });
    });
  });

  test('it does not change what it was given', () => {
    const raw = {
      pages: [{id: 'a', name: '  x ', icon: 'i'}],
      layouts: {home: {phone: {items: [{key: 'a', size: 'q'}], hidden: []}}},
    };
    const copy = structuredClone(raw);
    parseSystemData(raw);
    expect(raw).toEqual(copy);
  });
});

describe('lightsLayout', () => {
  const saved = (cls: 'phone' | 'tablet' | 'wide', l: SavedLayout): PanelSystemData => ({
    layouts: {lights: {[cls]: l}},
  });

  test('nothing saved is nothing', () => {
    expect(lightsLayout(null, 'phone')).toBeNull();
    expect(lightsLayout({}, 'tablet')).toBeNull();
  });

  test('the old order is read as items of size s, nothing hidden, for every class', () => {
    const data: PanelSystemData = {light_order: ['office', 'hall']};
    for (const cls of ['phone', 'tablet', 'wide'] as const) {
      expect(lightsLayout(data, cls)).toEqual({
        items: [
          {key: 'light:office', size: 's'},
          {key: 'light:hall', size: 's'},
        ],
        hidden: [],
      });
    }
  });

  test('an order that is null (reset) or not a list is no layout', () => {
    expect(lightsLayout({light_order: null}, 'phone')).toBeNull();
    expect(lightsLayout({light_order: 'office'} as unknown as PanelSystemData, 'phone')).toBeNull();
  });

  test('an empty order is an empty layout; entries that are not text, or twice, are left out', () => {
    expect(lightsLayout({light_order: []}, 'phone')).toEqual({items: [], hidden: []});
    expect(
      lightsLayout({light_order: ['a', 3, 'a', 'b']} as unknown as PanelSystemData, 'phone')?.items.map(i => i.key),
    ).toEqual(['light:a', 'light:b']);
  });

  test('a saved layout wins over the old order', () => {
    const l = layout('light:b', 'light:a');
    expect(lightsLayout({...saved('phone', l), light_order: ['a', 'b']}, 'phone')).toEqual(l);
  });

  test('wide falls back to the saved tablet layout before the old order, and phone never falls back', () => {
    const l = layout('light:z');
    const data = {...saved('tablet', l), light_order: ['a']};
    expect(lightsLayout(data, 'wide')).toEqual(l);
    expect(lightsLayout(data, 'phone')).toEqual(layout('light:a'));
  });

  test('with the wide defaults, the tablet layout lent to a wide screen takes the sizes they give', () => {
    const tablet: SavedLayout = {items: [{key: 'light:a', size: 'w'}], hidden: []};
    const defaults = [{key: 'light:a', size: 's' as const}];
    expect(lightsLayout(saved('tablet', tablet), 'wide', defaults)?.items).toEqual([{key: 'light:a', size: 's'}]);
    expect(lightsLayout(saved('tablet', tablet), 'tablet', defaults)).toEqual(tablet);
  });

  test('a saved layout for another class does not hide the old order from this one', () => {
    expect(lightsLayout({...saved('tablet', layout('light:z')), light_order: ['a']}, 'phone')).toEqual(
      layout('light:a'),
    );
  });
});

describe('a save does not lose what a newer panel wrote', () => {
  test('a patch merged into the raw value keeps an unknown class, an unknown item field and a ninth page', () => {
    const raw = {
      light_order: ['a'],
      layouts: {
        home: {phone: {items: [{key: 'x', size: 's', note: 'later'}], hidden: []}, xl: {items: [], hidden: []}},
        'page:z': {tablet: layout('t')},
      },
      pages: Array.from({length: 9}, (_, i) => ({id: `p${i}`, name: `P${i}`, icon: 'i'})),
    } as unknown as PanelSystemData;
    const copy = structuredClone(raw);
    const l = layout('light:b');
    const written = {
      ...raw,
      ...{light_order: ['b', 'a']},
      ...withLayout(raw, 'lights', 'phone', l),
    } as unknown as typeof copy;
    expect(written.pages).toEqual(copy.pages);
    expect(written.layouts).toEqual({...copy.layouts, lights: {phone: l}});
    expect(raw).toEqual(copy);
  });
});

describe('withLayout', () => {
  test('saves a Lights layout and leaves light_order and the rest beside it unchanged', () => {
    const data: PanelSystemData = {
      light_order: ['a', 'b'],
      light_links: [['a', 'b']],
      dock: {order: ['home'], hidden: []},
    };
    const l = layout('light:b', 'light:a');
    const next = {...data, ...withLayout(data, 'lights', 'tablet', l)};
    expect(next.light_order).toEqual(['a', 'b']);
    expect(next.light_links).toEqual([['a', 'b']]);
    expect(next.dock).toEqual({order: ['home'], hidden: []});
    expect(lightsLayout(next, 'tablet')).toEqual(l);
  });

  test('keeps the other pages and classes, and does not change its argument', () => {
    const data: PanelSystemData = {layouts: {home: {phone: layout('a')}, lights: {phone: layout('light:p')}}};
    const copy = structuredClone(data);
    const patch = withLayout(data, 'lights', 'tablet', layout('light:t'));
    expect(patch.layouts).toEqual({
      home: {phone: layout('a')},
      lights: {phone: layout('light:p'), tablet: layout('light:t')},
    });
    expect(data).toEqual(copy);
  });

  test('works from no data at all', () => {
    expect(withLayout(null, 'page:k1', 'phone', layout('a'))).toEqual({layouts: {'page:k1': {phone: layout('a')}}});
  });
});

describe('withoutLayout', () => {
  test('takes the class out of the page, whole: the key is removed, not an empty layout, and the rest stays', () => {
    const data: PanelSystemData = {
      light_order: ['a'],
      layouts: {home: {phone: layout('a'), tablet: layout('b')}, lights: {phone: layout('light:p')}},
    };
    const copy = structuredClone(data);
    const patch = withoutLayout(data, 'home', 'tablet');
    expect(patch.layouts).toEqual({home: {phone: layout('a')}, lights: {phone: layout('light:p')}});
    expect(Object.keys(patch.layouts?.home ?? {})).toEqual(['phone']);
    expect(patch).not.toHaveProperty('light_order');
    expect(data).toEqual(copy);
  });

  test('the last class of a page takes the page with it', () => {
    const data: PanelSystemData = {layouts: {home: {tablet: layout('b')}, lights: {phone: layout('light:p')}}};
    expect(withoutLayout(data, 'home', 'tablet').layouts).toEqual({lights: {phone: layout('light:p')}});
  });

  test('a page or a class with nothing saved changes nothing, from no data at all too', () => {
    expect(withoutLayout(null, 'home', 'phone')).toEqual({layouts: {}});
    const data: PanelSystemData = {layouts: {home: {phone: layout('a')}}};
    expect(withoutLayout(data, 'home', 'tablet').layouts).toEqual({home: {phone: layout('a')}});
    expect(withoutLayout(data, 'lights', 'tablet').layouts).toEqual({home: {phone: layout('a')}});
  });
});

describe('withPicture', () => {
  test('saves the choice for a room, with the choices already there beside it', () => {
    expect(withPicture({pictures: {den: 'baseboard'}}, 'office', 'convector')).toEqual({
      pictures: {den: 'baseboard', office: 'convector'},
    });
    expect(withPicture({pictures: {den: 'baseboard'}}, 'den', 'radiator')).toEqual({pictures: {den: 'radiator'}});
  });

  test('keeps an entry of a newer panel it does not read, names nothing else, and does not change its argument', () => {
    const data = {pictures: {den: 'baseboard', loft: 'heatPump'}, light_order: ['a']} as unknown as PanelSystemData;
    const copy = structuredClone(data);
    expect(withPicture(data, 'den', 'thermostat')).toEqual({pictures: {den: 'thermostat', loft: 'heatPump'}});
    expect(data).toEqual(copy);
  });

  test('works from no data at all, or from pictures that are not a record', () => {
    expect(withPicture(null, 'den', 'convector')).toEqual({pictures: {den: 'convector'}});
    expect(withPicture(undefined, 'den', 'convector')).toEqual({pictures: {den: 'convector'}});
    expect(withPicture({pictures: 'x'} as unknown as PanelSystemData, 'den', 'convector')).toEqual({
      pictures: {den: 'convector'},
    });
  });
});

describe('parseUserData (spec 41)', () => {
  test.each([null, undefined, 'x', 3, []])('%j is an empty value', raw => {
    expect(parseUserData(raw)).toEqual({});
  });

  test('the look is read by parseLook, and is absent when nothing in it is good', () => {
    expect(parseUserData({look: {theme: 'sun', blur: 'heavy'}})).toEqual({look: {theme: 'sun'}});
    expect(parseUserData({look: {blur: 'heavy'}})).toEqual({});
    expect(parseUserData({look: 'dark'})).toEqual({});
  });

  test("the layouts are read by the house's rule, and a key this panel does not know is kept", () => {
    const layout = {items: [{key: 'x', size: 's', note: 'later'}], hidden: []};
    expect(parseUserData({layouts: {home: {phone: layout}}, later: 1})).toEqual({
      layouts: {home: {phone: {items: [{key: 'x', size: 's'}], hidden: []}}},
      later: 1,
    });
    expect(parseUserData({layouts: 'none'})).toEqual({});
  });

  test('the version seen (spec 42, Install 16) is kept when it is a version, trimmed, and dropped when it is not', () => {
    expect(parseUserData({seen_version: '3.2.0', later: 1})).toEqual({seen_version: '3.2.0', later: 1});
    expect(parseUserData({seen_version: ' 3.4.0-beta.1 '})).toEqual({seen_version: '3.4.0-beta.1'});
    for (const seen of ['', 'latest', '3.2', 3, null, ['3.2.0']])
      expect(parseUserData({seen_version: seen})).toEqual({});
  });

  test('the tour seen (spec 42, Install 15) is kept only as "done"', () => {
    expect(parseUserData({tour: 'done', later: 1})).toEqual({tour: 'done', later: 1});
    for (const tour of ['', 'Done', 'skipped', true, 1, null, ['done']]) expect(parseUserData({tour})).toEqual({});
  });
});

describe('the Review’s kept summaries (spec 45, Review 17)', () => {
  const entry = (at: number, text = 'In short.') => ({hash: '0a1b2c3d', lang: 'en', text, at});

  test.each([null, undefined, 'x', 3, []])('%j holds none', raw => {
    expect(parseReviewSummaries(raw)).toEqual({});
  });

  test('each whole entry by its period; a bad one is dropped, the extra fields too', () => {
    expect(
      parseReviewSummaries({
        '2026-10': {...entry(5), later: true},
        '2026-09': {hash: 'x', lang: 'fr', text: '', at: 1},
        '2026-08': {hash: 'x', lang: 'fr', text: 'Bref.'},
        '2026-07': 'old',
      }),
    ).toEqual({'2026-10': entry(5)});
  });

  test('a summary is kept beside the others as they were, an entry of another shape too', () => {
    expect(withReviewSummary({'2026-09': entry(1), x: 'newer'}, '2026-10', entry(2))).toEqual({
      '2026-09': entry(1),
      x: 'newer',
      '2026-10': entry(2),
    });
    expect(withReviewSummary(null, '2026-10', entry(2))).toEqual({'2026-10': entry(2)});
    expect(withReviewSummary({'2026-10': entry(1, 'Old.')}, '2026-10', entry(2))).toEqual({'2026-10': entry(2)});
  });

  test('past the most kept, the oldest go', () => {
    const many = Object.fromEntries(Array.from({length: KEPT_SUMMARIES}, (_, i) => [`k${i}`, entry(10 + i)]));
    const kept = withReviewSummary(many, 'new', entry(100));
    expect(Object.keys(kept)).toHaveLength(KEPT_SUMMARIES);
    expect(kept).not.toHaveProperty('k0');
    expect(kept).toHaveProperty('new');
    expect(REVIEW_SUMMARY_KEY).toBe('home_panel_review');
  });
});

describe('light types', () => {
  test('the four types a light can have are kept, by tile key; anything else is dropped', () => {
    const types = {kitchen: 'suspended', den: 'recessed', office: 'lamp', hall: 'wall'};
    expect(parseSystemData({light_types: {...types}}).light_types).toEqual(types);
    expect(parseSystemData({light_types: {kitchen: 'suspended', a: 'baseboard', b: 4, c: null}}).light_types).toEqual({
      kitchen: 'suspended',
    });
  });

  test.each([null, 'lamp', 4, ['lamp']])('%j is no light types at all', light_types => {
    expect(parseSystemData({light_types}).light_types).toBeUndefined();
  });

  test('every type is a drawn object, once the types are mapped', () => {
    expect(LIGHT_TYPES).toHaveLength(4);
    for (const object of ['ceilingLight', 'recessed', 'lamp', 'wallLamp']) expect(OBJECT_KEYS).toContain(object);
  });

  test('withLightType saves one tile’s type and copies the others, a newer panel’s and unknown keys as they are', () => {
    expect(withLightType({light_types: {kitchen: 'lamp'}}, 'office', 'wall')).toEqual({
      light_types: {kitchen: 'lamp', office: 'wall'},
    });
    expect(withLightType({light_types: {kitchen: 'lamp'}}, 'kitchen', 'recessed')).toEqual({
      light_types: {kitchen: 'recessed'},
    });
    const raw = {light_types: {kitchen: 'lamp', loft: 'chandelier'}, light_order: ['a']} as unknown as PanelSystemData;
    expect(withLightType(raw, 'kitchen', 'suspended')).toEqual({
      light_types: {kitchen: 'suspended', loft: 'chandelier'},
    });
    expect(withLightType(null, 'kitchen', 'lamp')).toEqual({light_types: {kitchen: 'lamp'}});
    expect(withLightType({light_types: 'x'} as unknown as PanelSystemData, 'kitchen', 'lamp')).toEqual({
      light_types: {kitchen: 'lamp'},
    });
  });
});

describe("the house's look (spec 41, D5)", () => {
  test('parseSystemData reads look with parseLook: a bad key is absent, a look with nothing good is none', () => {
    expect(parseSystemData({look: {theme: 'dark', blur: 'paper', text: 'larger'}}).look).toEqual({
      theme: 'dark',
      text: 'larger',
    });
    expect(parseSystemData({look: {theme: 'night'}}).look).toBeUndefined();
    expect(parseSystemData({look: 'dark'}).look).toBeUndefined();
  });
});

describe('look-only (spec 41, ADR 0052)', () => {
  test('parseSystemData reads look_only as a list of ids, once each, leaving out what is not an id', () => {
    expect(parseSystemData({look_only: ['user-b', 3, '', 'user-b', null, 'user-c']}).look_only).toEqual([
      'user-b',
      'user-c',
    ]);
    expect(parseSystemData({look_only: 'user-b'}).look_only).toBeUndefined();
    expect(parseSystemData({}).look_only).toBeUndefined();
  });

  test.each([
    ['a listed person who is not an admin', {id: 'user-b', is_admin: false}, {look_only: ['user-b']}, true],
    ['a listed admin', {id: 'user-b', is_admin: true}, {look_only: ['user-b']}, false],
    ['a person not listed', {id: 'user-c', is_admin: false}, {look_only: ['user-b']}, false],
    ['a person with no id', {is_admin: false}, {look_only: ['user-b']}, false],
    ['no person', undefined, {look_only: ['user-b']}, false],
    ['a house with no list', {id: 'user-b', is_admin: false}, {}, false],
    ['a house not read yet', {id: 'user-b', is_admin: false}, null, false],
  ])('lookOnly: %s', (_name, user, data, expected) => {
    expect(lookOnly(user, data)).toBe(expected);
  });

  test('withLookOnly adds an id once and takes it out, keeping the others and leaving its argument be', () => {
    const raw: PanelSystemData = {look_only: ['user-a'], dock: {order: ['home'], hidden: []}};
    expect(withLookOnly(raw, 'user-b', true)).toEqual({look_only: ['user-a', 'user-b']});
    expect(withLookOnly({look_only: ['user-a', 'user-b']}, 'user-b', true)).toEqual({look_only: ['user-a', 'user-b']});
    expect(withLookOnly(raw, 'user-a', false)).toEqual({look_only: []});
    expect(withLookOnly(null, 'user-b', true)).toEqual({look_only: ['user-b']});
    expect(raw).toEqual({look_only: ['user-a'], dock: {order: ['home'], hidden: []}});
  });
});

describe('welcomed (spec 42, Install 14)', () => {
  test('is the version the welcome sheet was closed at: read when it is text, dropped otherwise', () => {
    expect(parseSystemData({welcomed: '3.3.0'}).welcomed).toBe('3.3.0');
    expect(parseSystemData({welcomed: ''})).toEqual({});
    expect(parseSystemData({welcomed: true})).toEqual({});
    expect(parseSystemData({dock: {order: [], hidden: []}, welcomed: '3.3.0'}).welcomed).toBe('3.3.0');
  });
});

describe('hide sensitive (spec 41, D16)', () => {
  test('is read when it is a boolean, dropped otherwise', () => {
    expect(parseSystemData({hide_sensitive: true}).hide_sensitive).toBe(true);
    expect(parseSystemData({hide_sensitive: false}).hide_sensitive).toBe(false);
    expect(parseSystemData({hide_sensitive: 'yes'})).toEqual({});
  });

  test.each([
    ['a person who is not an admin, with it on', {is_admin: false}, {hide_sensitive: true}, true],
    ['an admin, with it on', {is_admin: true}, {hide_sensitive: true}, false],
    ['a person who is not an admin, with it off', {is_admin: false}, {hide_sensitive: false}, false],
    ['a person who is not an admin, the house unread', {is_admin: false}, null, false],
    ['nobody yet', null, {hide_sensitive: true}, false],
  ])('%s', (_name, user, data, expected) => {
    expect(hidesSensitive(user, data)).toBe(expected);
  });
});
