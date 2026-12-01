// TodoItemsController at the controller seam (ADR 0005): a fake host, store and api; no Lit element is mounted in Node.
// It follows the lists the host reads, lets go of one it stops reading, ignores a late message, unsubscribes when the stop came before the
// subscription was made, and remembers a failed subscription without retrying it on every update.
import {describe, expect, test, vi} from 'vitest';
import type {PanelApi, TodoItem} from '../../../src/core/api.ts';
import type {PanelStore} from '../../../src/core/store.ts';
import {TodoItemsController} from '../../../src/devices/todo-items.ts';
import {apiContext, storeContext} from '../../../src/ui/contexts.ts';
import {fakeHost} from '../ui/support.ts';

type Callback = (items: TodoItem[]) => void;
const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const milk: TodoItem[] = [{uid: 'a', summary: 'Milk', done: false, due: null}];

function setup(subscribe?: (id: string, cb: Callback) => Promise<() => void>) {
  const callbacks = new Map<string, Callback>();
  const unsubscribed: string[] = [];
  const subscribeTodoItems = vi.fn(
    subscribe ??
      ((id: string, cb: Callback) => {
        callbacks.set(id, cb);
        return Promise.resolve(() => void unsubscribed.push(id));
      }),
  );
  const api = {subscribeTodoItems} as unknown as PanelApi;
  const read = {ids: ['todo.a', 'todo.b']};
  const store = {hass: {connection: {}}} as unknown as PanelStore;
  const host = fakeHost([
    [storeContext, store],
    [apiContext, api],
  ]);
  const controller = new TodoItemsController(host, () => read.ids);
  host.connect();
  return {subscribeTodoItems, callbacks, unsubscribed, read, host, controller};
}

describe('TodoItemsController', () => {
  test('follows each list the host reads, and keeps what a message brings', () => {
    const {subscribeTodoItems, callbacks, host, controller} = setup();
    expect(subscribeTodoItems.mock.calls.map(c => c[0])).toEqual(['todo.a', 'todo.b']);
    expect(controller.items('todo.a')).toBeUndefined();
    const before = host.updates;
    callbacks.get('todo.a')?.(milk);
    expect(controller.items('todo.a')).toEqual(milk);
    expect(host.updates).toBe(before + 1);
  });

  test('stops a list the host drops: unsubscribes, forgets its items, ignores a message that comes after', async () => {
    const {callbacks, unsubscribed, read, host, controller} = setup();
    await tick();
    callbacks.get('todo.b')?.(milk);
    read.ids = ['todo.a'];
    controller.hostUpdate();
    await tick();
    expect(unsubscribed).toEqual(['todo.b']);
    expect(controller.items('todo.b')).toBeUndefined();
    const updates = host.updates;
    callbacks.get('todo.b')?.(milk);
    expect(controller.items('todo.b')).toBeUndefined();
    expect(host.updates).toBe(updates);
  });

  test('a stop before the subscription resolves still unsubscribes once it does', async () => {
    let resolve: (end: () => void) => void = () => {};
    const end = vi.fn();
    const {unsubscribed, read, controller} = setup(() => new Promise<() => void>(r => (resolve = r)));
    read.ids = [];
    controller.hostUpdate();
    resolve(end);
    await tick();
    expect(end).toHaveBeenCalledTimes(1);
    expect(unsubscribed).toEqual([]);
  });

  test('disconnecting lets go of every list; an unsubscribe that throws or rejects is swallowed', async () => {
    const throwing = vi.fn(() => {
      throw new Error('gone');
    });
    const rejecting = vi.fn(() => Promise.reject(new Error('gone')));
    let n = 0;
    const {host} = setup(() => Promise.resolve(n++ ? rejecting : throwing));
    await tick();
    host.disconnect();
    await tick();
    expect([throwing, rejecting].map(fn => fn.mock.calls.length)).toEqual([1, 1]);
  });

  test('a failed subscription is dropped and marked, not retried on each update, and tried again once the list is read again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const {subscribeTodoItems, read, host, controller} = setup(() => Promise.reject(new Error('no')));
    await tick();
    expect([controller.failed('todo.a'), controller.failed('todo.b')]).toEqual([true, true]);
    expect(host.updates).toBeGreaterThan(0);
    controller.hostUpdate();
    await tick();
    expect(subscribeTodoItems).toHaveBeenCalledTimes(2);
    read.ids = [];
    controller.hostUpdate();
    expect(controller.failed('todo.a')).toBe(false);
    read.ids = ['todo.a'];
    controller.hostUpdate();
    expect(subscribeTodoItems).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
