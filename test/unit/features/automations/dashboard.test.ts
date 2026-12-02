// The Automations page as a dashboard (spec 44, Dashboards 12): its default layout for the three classes, the `auto:` kind of item (three full-row cards, a phone without the flow), and the bar the descriptor draws.
// Pattern: table tests at the descriptor, over the real item registry and the test house (ADR 0005).
// Must not: draw anything, or name a real room, person or device.
import {describe, expect, test, vi} from 'vitest';
import {automationsFeature} from '../../../../src/features/automations/index.ts';
import {hubFor} from '../../../../src/features/automations/hub.ts';
import {dashboardDefaults, pageLayout} from '../../../../src/shell/page-layout.ts';
import {itemKind, itemKnown, itemName} from '../../../../src/shell/items.ts';
import type {EmptyEvent} from '../../../../src/ui/events.ts';
import type {FeatureEnv, ItemContext} from '../../../../src/ui/feature.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [automationsFeature]}) as unknown as FeatureEnv;
const env = envOf(storeOf(fullHouse, {}));
const dashboard = automationsFeature.dashboard!;
const row = (key: string) => ({key, size: 'row'});

describe('the default layout', () => {
  test('is Today, Last completed and Every automation, one to a row, on a tablet and a wide screen', () => {
    for (const cls of ['tablet', 'wide'] as const)
      expect(dashboardDefaults(automationsFeature, env, cls)).toEqual([
        row('auto:today'),
        row('auto:flow'),
        row('auto:list'),
      ]);
  });

  test('has no Last completed card on a phone, whose flow is a sheet’s', () => {
    expect(dashboardDefaults(automationsFeature, env, 'phone')).toEqual([row('auto:today'), row('auto:list')]);
  });

  test('is what an admin’s saved order sits on: the list moved first, the rest after it', () => {
    const defaults = dashboardDefaults(automationsFeature, env, 'tablet');
    const saved = {items: [{key: 'auto:list', size: 'row' as const}], hidden: []};
    expect(pageLayout(defaults, {tablet: saved}, env, 'tablet').items.map(i => i.key)).toEqual([
      'auto:list',
      'auto:today',
      'auto:flow',
    ]);
  });

  test('is listening to the automations and the sun, not to the whole house', () => {
    expect(dashboard.ids!(env.store)).toContain('sun.sun');
    expect(dashboard.ids!(env.store).some(id => id.startsWith('automation.'))).toBe(true);
  });
});

describe('the auto kind of item', () => {
  const kind = itemKind('auto:today', env)!;

  test('is a full row and nothing else, a card of the library', () => {
    expect(kind).toMatchObject({prefix: 'auto:', group: 'cards', sizes: ['row'], default: 'row'});
  });

  test('lists the cards the screen has: all three, and on a phone not the flow', () => {
    expect(kind.keys(env, 'tablet')).toEqual(['auto:today', 'auto:flow', 'auto:list']);
    expect(kind.keys(env, 'phone')).toEqual(['auto:today', 'auto:list']);
  });

  test('knows its three cards and no other, and a phone does not know the flow', () => {
    const tablet = itemKnown(env, 'tablet');
    expect(tablet('auto:flow')).toEqual({sizes: ['row'], default: 'row'});
    expect(tablet('auto:list')).not.toBeNull();
    expect(tablet('auto:other')).toBeNull();
    expect(tablet('auto:')).toBeNull();
    const phone = itemKnown(env, 'phone');
    expect(phone('auto:today')).not.toBeNull();
    expect(phone('auto:flow')).toBeNull();
  });

  test('names each card by its title', () => {
    expect([itemName('auto:today', env), itemName('auto:flow', env), itemName('auto:list', env)]).toEqual([
      'Today',
      'Last completed',
      'Every automation',
    ]);
  });
});

describe('the card an item draws', () => {
  const draw = (key: string, empty: boolean, flowOpen = false) => {
    const ctx: ItemContext = {compact: false, active: true, empty: () => empty, setEmpty: vi.fn()};
    const template = itemKind(key, env)!.template(key, 'row', {...env, sheetOpen: () => flowOpen}, ctx);
    return {template, ctx};
  };

  test('is an <hp-automations-card> of its kind, on screen with the page, holding the flow sheet’s answer', () => {
    const {template} = draw('auto:list', false, true);
    expect(template.strings.join('')).toContain('<hp-automations-card');
    expect(template.values).toEqual(expect.arrayContaining(['auto:list', 'row', 'list', true]));
  });

  test('a key it does not know is drawn as the Today card, which the page never lists', () => {
    expect(draw('auto:other', false).template.values).toContain('today');
  });

  test('the flow card is hidden while it has nothing to show, and says when it has: the other cards are never hidden', () => {
    const flow = draw('auto:flow', true);
    expect(flow.template.values[5]).toBe(true); // ?hidden
    const heard = flow.template.values.find(v => typeof v === 'function') as (e: EmptyEvent) => void;
    heard({detail: {empty: false}} as EmptyEvent);
    expect(flow.ctx.setEmpty).toHaveBeenCalledWith('auto:flow', false); // eslint-disable-line @typescript-eslint/unbound-method
    expect(draw('auto:flow', false).template.values[5]).toBe(false);
    expect(draw('auto:today', true).template.values[5]).toBe(false);
    expect(draw('auto:list', true).template.values[5]).toBe(false);
  });
});

describe('the bar', () => {
  test('is the name, the line and, once the runs are read, the chips', () => {
    const store = storeOf(fullHouse, {});
    const bar = dashboard.header(envOf(store));
    expect(bar).toMatchObject({icon: 'flow', heading: 'Automations', chips: []});
    expect(bar.sub).toMatch(/^\d+ automations$/);
    // the runs arrive: the line and the chips say them
    hubFor(store).data.list = [];
    const read = dashboard.header(envOf(store));
    expect(read.sub).toMatch(/^nothing running · \d+ enabled/);
    expect(read.chips[0]).toEqual({icon: 'flow', text: '0 runs today'});
  });

  test('has no automation to count in a house not yet heard', () => {
    const store = {...storeOf(fullHouse, {}), hass: null};
    expect(dashboard.header(envOf(store)).sub).toBe('0 automations');
  });

  test('the descriptor’s page and its sheet are the same element’s sheet, bound to the sheet host’s answer', () => {
    const open = (id: string) => id === 'automations.flow';
    const template = automationsFeature.pane({...env, sheetOpen: open});
    expect(template.strings.join('')).toContain('<hp-automations-sheet');
    expect(template.values).toEqual([true]);
    expect(dashboard.sheets!({...env, sheetOpen: open}).values).toEqual([true]);
  });
});
