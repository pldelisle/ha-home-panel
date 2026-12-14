// The events an element sends up (src/ui/events.ts): they must cross shadow roots, and carry what the shell or the guest reads.
import {expect, test} from 'vitest';
import {
  AlertChangeEvent,
  AskAboutEvent,
  BarChangeEvent,
  ConfigEditEvent,
  EmptyEvent,
  ItemControlEvent,
  DoorViewDismissEvent,
  SheetDismissEvent,
  SheetRequestEvent,
  TabSelectEvent,
  ToastEvent,
} from '../../../src/ui/events.ts';

test('a sheet request bubbles and is composed, and carries the id and the detail', () => {
  const e = new SheetRequestEvent('weather.history', {key: 'wind'});
  expect(e.type).toBe('sheet-request');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({id: 'weather.history', detail: {key: 'wind'}});
  expect(new SheetRequestEvent('sh-car').detail).toEqual({id: 'sh-car', detail: undefined});
});

test('a dismissal bubbles and is composed, and carries the id of the sheet to close', () => {
  const e = new SheetDismissEvent('air.detail');
  expect(e.type).toBe('sheet-dismiss');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({id: 'air.detail'});
});

test("the door view's Hide bubbles and is composed, and carries nothing", () => {
  const e = new DoorViewDismissEvent();
  expect(e.type).toBe('door-view-dismiss');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toBeNull();
});

test('a tab request bubbles and is composed, and carries the key of the section to show', () => {
  const e = new TabSelectEvent('cams');
  expect(e.type).toBe('tab-select');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({key: 'cams'});
  expect(e.detail).not.toHaveProperty('room');
});

test('a tab request may name a room view instead, by its area id', () => {
  const e = new TabSelectEvent({room: 'living_room'});
  expect(e.detail).toEqual({room: 'living_room'});
  expect(e.detail).not.toHaveProperty('key');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
});

test('a tab request may name a custom page instead, by its id', () => {
  const e = new TabSelectEvent({page: '3f2a9c1e'});
  expect(e.detail).toEqual({page: '3f2a9c1e'});
  expect(e.detail).not.toHaveProperty('key');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
});

test('a toast bubbles and is composed, and is not sticky unless it says so', () => {
  const e = new ToastEvent('Saved');
  expect(e.type).toBe('toast');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({message: 'Saved', sticky: false});
  expect(new ToastEvent('No', true).detail.sticky).toBe(true);
});

test('a toast can offer an action, which a toast without one does not carry', () => {
  const run = () => undefined;
  expect(new ToastEvent('Removed', false, {label: 'Undo', run}).detail).toEqual({
    message: 'Removed',
    sticky: false,
    action: {label: 'Undo', run},
  });
  expect(new ToastEvent('Saved').detail).not.toHaveProperty('action');
});

test("the Home-card bridge's hp-empty bubbles and is composed, and says whether the element has anything to show", () => {
  const e = new EmptyEvent(true);
  expect(e.type).toBe('hp-empty');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({empty: true});
  expect(new EmptyEvent(false).detail.empty).toBe(false);
});

test("an item's control event bubbles and is composed, and carries the key, the action and the size chosen, if any", () => {
  const e = new ItemControlEvent('card:weather', 'resize', 'row');
  expect(e.type).toBe('item-control');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({key: 'card:weather', action: 'resize', size: 'row'});
  expect(new ItemControlEvent('card:weather', 'earlier').detail.size).toBeUndefined();
});

test('a bar change bubbles and is composed, and carries nothing: the dashboard pane asks its bar again', () => {
  const e = new BarChangeEvent();
  expect(e.type).toBe('bar-change');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toBeNull();
});

test('an alert change bubbles and is composed, and carries nothing: the shell asks the tabs’ alerts again', () => {
  const e = new AlertChangeEvent();
  expect(e.type).toBe('alert-change');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toBeNull();
});

test('an Ask about request bubbles and is composed, and carries the entity, its name, and the kind and the range when given', () => {
  const e = new AskAboutEvent({entity: 'sensor.office_temperature', name: 'Office', kind: 'measure', range: 'week'});
  expect(e.type).toBe('ask-about');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({entity: 'sensor.office_temperature', name: 'Office', kind: 'measure', range: 'week'});
});

test('a config edit bubbles and is composed, and carries the option’s path and its new value', () => {
  const e = new ConfigEditEvent('network.thread.names', {'0011223344556677': 'Den hub'});
  expect(e.type).toBe('config-edit');
  expect([e.bubbles, e.composed]).toEqual([true, true]);
  expect(e.detail).toEqual({path: 'network.thread.names', value: {'0011223344556677': 'Den hub'}});
});
