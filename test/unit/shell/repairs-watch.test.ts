// RepairsWatch: an admin's panel holds one repairs subscription and hands the list down; a non-admin's never asks (spec 49, ADR 0070).
import {describe, expect, test, vi} from 'vitest';
import {RepairsWatch} from '../../../src/shell/repairs-watch.ts';

function setup(admin: boolean, subscribe?: (cb: (issues: unknown[]) => void) => Promise<() => void>) {
  const connection = {};
  const state = {admin, hass: {connection} as {connection: object} | null};
  const off = vi.fn();
  const subscribeRepairs = vi.fn(subscribe ?? (() => Promise.resolve(off)));
  const values: unknown[] = [];
  const store = {
    get hass() {
      return state.hass;
    },
    get isAdmin() {
      return state.admin;
    },
  };
  const host = {addController: vi.fn()};
  const watch = new RepairsWatch(host as never, {subscribeRepairs}, store as never, {
    setValue: (v: unknown) => values.push(v),
  });
  return {watch, state, subscribeRepairs, off, values};
}

describe('RepairsWatch', () => {
  test('an admin subscribes once over several updates and hands the list down', () => {
    const {watch, subscribeRepairs, values} = setup(true);
    watch.hostConnected();
    watch.hostUpdate();
    watch.hostUpdate();
    expect(subscribeRepairs).toHaveBeenCalledTimes(1);
    const cb = subscribeRepairs.mock.calls[0][0];
    cb([{id: 'a'}]);
    expect(values).toEqual([[{id: 'a'}]]);
  });

  test('a non-admin never asks', () => {
    const {watch, subscribeRepairs, values} = setup(false);
    watch.hostConnected();
    watch.hostUpdate();
    expect(subscribeRepairs).not.toHaveBeenCalled();
    expect(values).toEqual([]);
  });

  test('an admin who stops being one lets go and the value is null', async () => {
    const {watch, state, off, values} = setup(true);
    watch.hostConnected();
    await Promise.resolve();
    state.admin = false;
    watch.hostUpdate();
    expect(off).toHaveBeenCalledTimes(1);
    expect(values).toEqual([null]);
  });

  test('does nothing without a connection, and subscribes when it comes', () => {
    const {watch, state, subscribeRepairs} = setup(true);
    state.hass = null;
    watch.hostConnected();
    expect(subscribeRepairs).not.toHaveBeenCalled();
    state.hass = {connection: {}};
    watch.hostUpdate();
    expect(subscribeRepairs).toHaveBeenCalledTimes(1);
  });

  test('a refused subscription sets null and is not tried again until the connection changes', async () => {
    const {watch, state, subscribeRepairs, values} = setup(true, () => Promise.reject(new Error('refused')));
    watch.hostConnected();
    await vi.waitFor(() => expect(values).toEqual([null]));
    watch.hostUpdate();
    expect(subscribeRepairs).toHaveBeenCalledTimes(1);
    state.hass = {connection: {}};
    watch.hostUpdate();
    expect(subscribeRepairs).toHaveBeenCalledTimes(2);
  });

  test('a subscription that settles after the host left is let go of; leaving lets go', async () => {
    let settle: (off: () => void) => void = () => undefined;
    const late = vi.fn();
    const {watch, subscribeRepairs} = setup(true, () => new Promise(resolve => (settle = resolve)));
    watch.hostConnected();
    watch.hostDisconnected();
    settle(late);
    await Promise.resolve();
    await Promise.resolve();
    expect(late).toHaveBeenCalledTimes(1);
    expect(subscribeRepairs).toHaveBeenCalledTimes(1);
  });

  test('leaving after it settled lets go once', async () => {
    const {watch, off} = setup(true);
    watch.hostConnected();
    await Promise.resolve();
    await Promise.resolve();
    watch.hostDisconnected();
    expect(off).toHaveBeenCalledTimes(1);
  });
});
