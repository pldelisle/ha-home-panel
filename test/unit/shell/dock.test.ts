// The dock's rows and its three edits (src/shell/dock.ts): the saved order first, the rest in registry order, hidden sections left out, Home first and never hidden. Descriptors are stubs; keys are literals.
import {describe, expect, test} from 'vitest';
import {visibleTab} from '../../../src/shell/features.ts';
import type {FeatureDescriptor} from '../../../src/ui/feature.ts';
import {
  BAR_SIZE,
  barSize,
  dockRows,
  hiddenRows,
  hideFromDock,
  reachable,
  reorderedDock,
  rowIcon,
  rowName,
  showInDock,
  type DockPage,
} from '../../../src/shell/dock.ts';

const stub = (key: string) => ({key}) as unknown as FeatureDescriptor;
const FEATURES = ['home', 'lights', 'climate', 'weather', 'car', 'energy', 'air'].map(stub);
const PAGES: DockPage[] = [{id: 'k1', name: 'Kitchen wall', icon: 'home'}];
const keys = (rows: {key: string}[]) => rows.map(r => r.key);
const rowsOf = (dock: Parameters<typeof dockRows>[2], shown = {}, pages: DockPage[] = []) =>
  keys(dockRows(FEATURES, pages, dock, shown));

describe('dockRows', () => {
  test('with nothing saved, every shown section in registry order, Home first', () => {
    expect(rowsOf(undefined)).toEqual(['home', 'lights', 'climate', 'weather', 'car', 'energy', 'air']);
  });

  test('the saved order comes first and every other section follows in registry order', () => {
    expect(rowsOf({order: ['air', 'weather'], hidden: []})).toEqual([
      'home',
      'air',
      'weather',
      'lights',
      'climate',
      'car',
      'energy',
    ]);
  });

  test('Home is first however the saved order puts it, and a saved key twice counts once', () => {
    expect(rowsOf({order: ['car', 'home', 'car', 'lights'], hidden: []}).slice(0, 3)).toEqual([
      'home',
      'car',
      'lights',
    ]);
  });

  test('a key nothing registers is dropped', () => {
    expect(rowsOf({order: ['ghost', 'car'], hidden: ['ghost2']})).not.toContain('ghost');
    expect(rowsOf({order: ['ghost', 'car'], hidden: []})[1]).toBe('car');
  });

  test('hidden sections are left out, and Home is never hidden', () => {
    expect(rowsOf({order: [], hidden: ['air', 'home', 'weather']})).toEqual([
      'home',
      'lights',
      'climate',
      'car',
      'energy',
    ]);
  });

  test('a hidden key that is also in the order stays hidden', () => {
    expect(rowsOf({order: ['air', 'car'], hidden: ['air']})).not.toContain('air');
  });

  test('a section the house does not show is left out, and comes back where the order puts it', () => {
    expect(rowsOf({order: ['car', 'weather'], hidden: []}, {car: false})).toEqual([
      'home',
      'weather',
      'lights',
      'climate',
      'energy',
      'air',
    ]);
    expect(rowsOf({order: ['car', 'weather'], hidden: []}, {})[1]).toBe('car');
  });

  test('custom pages follow the sections in the order they were made, and the saved order moves them too', () => {
    expect(keys(dockRows(FEATURES, PAGES, undefined, {})).at(-1)).toBe('page:k1');
    expect(keys(dockRows(FEATURES, PAGES, {order: ['page:k1'], hidden: []}, {}))[1]).toBe('page:k1');
    expect(keys(dockRows(FEATURES, PAGES, {order: [], hidden: ['page:k1']}, {}))).not.toContain('page:k1');
  });

  test('the first four rows are the phone bar', () => {
    expect(BAR_SIZE).toBe(4);
    expect(rowsOf({order: ['air'], hidden: ['lights']}).slice(0, BAR_SIZE)).toEqual([
      'home',
      'air',
      'climate',
      'weather',
    ]);
  });
});

describe('hiddenRows', () => {
  test('the sections hidden, in the order they were hidden, those that exist and that the house shows', () => {
    const rows = hiddenRows(
      FEATURES,
      PAGES,
      {order: [], hidden: ['air', 'ghost', 'home', 'weather', 'car', 'page:k1']},
      {car: false},
    );
    expect(keys(rows)).toEqual(['air', 'weather', 'page:k1']);
  });

  test('nothing is hidden with nothing saved', () => {
    expect(hiddenRows(FEATURES, [], undefined, {})).toEqual([]);
  });
});

describe('reorderedDock', () => {
  test('the dragged order of the sections after Home becomes the whole order', () => {
    const next = reorderedDock(undefined, FEATURES, [], {}, ['car', 'lights', 'climate', 'weather', 'energy', 'air']);
    expect(next.order).toEqual(['home', 'car', 'lights', 'climate', 'weather', 'energy', 'air']);
    expect(next.hidden).toEqual([]);
  });

  test('a drag of the phone bar alone (the sections under More were not dragged) leaves them after it', () => {
    const next = reorderedDock(undefined, FEATURES, [], {}, ['climate', 'lights']);
    expect(next.order).toEqual(['home', 'climate', 'lights', 'weather', 'car', 'energy', 'air']);
  });

  test('what is hidden stays hidden and out of the order, and a section the house does not show keeps its place in the saved order', () => {
    const saved = {order: ['car', 'lights', 'air'], hidden: ['energy']};
    const next = reorderedDock(saved, FEATURES, [], {car: false}, ['air', 'lights']);
    expect(next.hidden).toEqual(['energy']);
    expect(next.order).not.toContain('energy');
    expect(next.order.slice(0, 3)).toEqual(['home', 'air', 'lights']);
    expect(next.order).toContain('car');
    expect(
      dockRows(FEATURES, [], next, {car: false})
        .map(r => r.key)
        .slice(0, 3),
    ).toEqual(['home', 'air', 'lights']);
  });

  test('a saved key that nothing registers is not kept', () => {
    expect(reorderedDock({order: ['ghost'], hidden: []}, FEATURES, [], {}, ['car']).order).not.toContain('ghost');
  });
});

describe('hideFromDock', () => {
  test('a section goes on the hidden list and the saved order is left alone', () => {
    const next = hideFromDock({order: ['car', 'weather'], hidden: ['air']}, FEATURES, [], {}, 'weather')!;
    expect(next.hidden).toEqual(['air', 'weather']);
    expect(next.order).toEqual(['car', 'weather']);
    expect(hideFromDock(undefined, FEATURES, [], {}, 'weather')).toEqual({order: [], hidden: ['weather']});
  });

  test('Home, and what is not a row, cannot be hidden', () => {
    expect(hideFromDock(undefined, FEATURES, [], {}, 'home')).toBeNull();
    expect(hideFromDock(undefined, FEATURES, [], {}, 'ghost')).toBeNull();
    expect(hideFromDock({order: [], hidden: ['air']}, FEATURES, [], {}, 'air')).toBeNull();
  });

  test('hiding on a tablet does not change what a phone puts on its bar: each keeps its own default order', () => {
    const f = (key: string, phoneBar: boolean) => ({key, phoneBar}) as unknown as FeatureDescriptor;
    const tablet = [
      f('home', true),
      f('lights', true),
      f('climate', true),
      f('weather', false),
      f('car', true),
      f('air', false),
    ];
    const phone = [tablet[0], tablet[1], tablet[2], tablet[4], tablet[3], tablet[5]];
    const dock = hideFromDock(undefined, tablet, [], {}, 'air')!;
    expect(keys(dockRows(tablet, [], dock, {}))).toEqual(['home', 'lights', 'climate', 'weather', 'car']);
    expect(keys(dockRows(phone, [], dock, {})).slice(0, 4)).toEqual(['home', 'lights', 'climate', 'car']);
  });

  test('a reorder on one screen writes the whole order, which both screens then follow', () => {
    const f = (key: string) => ({key}) as unknown as FeatureDescriptor;
    const tablet = ['home', 'lights', 'climate', 'weather', 'car'].map(f);
    const phone = ['home', 'lights', 'climate', 'car', 'weather'].map(f);
    const dock = reorderedDock(undefined, tablet, [], {}, ['weather', 'lights']);
    expect(keys(dockRows(tablet, [], dock, {}))).toEqual(['home', 'weather', 'lights', 'climate', 'car']);
    expect(keys(dockRows(phone, [], dock, {}))).toEqual(['home', 'weather', 'lights', 'climate', 'car']);
  });
});

describe('showInDock', () => {
  test('a hidden section comes off the list and returns where the saved order, else the registry, puts it', () => {
    const next = showInDock({order: ['car'], hidden: ['lights', 'air']}, FEATURES, [], {}, 'lights')!;
    expect(next.hidden).toEqual(['air']);
    expect(next.order).toEqual(['car']);
    expect(keys(dockRows(FEATURES, [], next, {}))).toEqual(['home', 'car', 'lights', 'climate', 'weather', 'energy']);
  });

  test('a section that is not hidden is not shown again', () => {
    expect(showInDock({order: [], hidden: []}, FEATURES, [], {}, 'lights')).toBeNull();
  });
});

describe('reachable', () => {
  test('a hidden section is not shown, so a `tab` that names it shows Home', () => {
    const shown = reachable({car: false}, {order: [], hidden: ['air', 'home']});
    expect(shown).toEqual({car: false, air: false});
    expect(visibleTab('air', shown)).toBe('home');
    expect(visibleTab('lights', shown)).toBe('lights');
    expect(visibleTab('home', shown)).toBe('home');
  });

  test('with nothing saved nothing changes', () => {
    expect(reachable({car: false}, undefined)).toEqual({car: false});
  });
});

describe('barSize', () => {
  const bar = (key: string, phoneBar: boolean) => ({key, phoneBar}) as unknown as FeatureDescriptor;
  // the phone's registry order: the bar's four, then the rest
  const PHONE = [
    bar('home', true),
    bar('lights', true),
    bar('climate', true),
    bar('car', true),
    bar('weather', false),
    bar('air', false),
  ];

  test('with nothing arranged the bar is the bar sections the house shows, as it always was', () => {
    expect(barSize(dockRows(PHONE, [], undefined, {}), undefined)).toBe(4);
    expect(barSize(dockRows(PHONE, [], undefined, {car: false, climate: false}), undefined)).toBe(2);
    expect(barSize(dockRows(PHONE, [], {order: [], hidden: []}, {car: false}), {order: [], hidden: []})).toBe(3);
  });

  test('once the dock is arranged the bar is the first four rows, so the order chooses it', () => {
    const dock = {order: ['air'], hidden: []};
    expect(barSize(dockRows(PHONE, [], dock, {car: false, climate: false}), dock)).toBe(4);
    const hid = {order: [], hidden: ['lights']};
    expect(keys(dockRows(PHONE, [], hid, {}).slice(0, barSize(dockRows(PHONE, [], hid, {}), hid)))).toEqual([
      'home',
      'climate',
      'car',
      'weather',
    ]);
  });

  test('a house with fewer rows than the bar has no more than it has', () => {
    const rows = dockRows(PHONE.slice(0, 2), [], {order: ['lights'], hidden: []}, {});
    expect(barSize(rows, {order: ['lights'], hidden: []})).toBe(2);
  });
});

describe('rowName and rowIcon', () => {
  const feature = {
    kind: 'feature' as const,
    key: 'lights' as const,
    feature: {title: 'lights.title', icon: 'bulb'} as unknown as FeatureDescriptor,
  };
  const page = (icon: string) => ({
    kind: 'page' as const,
    key: 'page:k1',
    page: {id: 'k1', name: 'Kitchen wall', icon},
  });
  const t = ((key: string) => `<${key}>`) as unknown as Parameters<typeof rowName>[1];

  test('a section is named by its title in the house’s language and a page by its own name', () => {
    expect(rowName(feature, t)).toBe('<lights.title>');
    expect(rowName(page('desk'), t)).toBe('Kitchen wall');
  });

  test('a section has its own icon and a page the one it chose, or the default when the grid has no such icon', () => {
    expect(rowIcon(feature)).toBe('bulb');
    expect(rowIcon(page('desk'))).toBe('desk');
    expect(rowIcon(page('from-another-version'))).toBe('sofa');
  });
});
