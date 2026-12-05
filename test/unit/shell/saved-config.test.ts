// SavedConfig (ADR 0054): the first draw waits for the saved key, at most 1.5 seconds; a failed read says so once and is tried again when the panel is shown again.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {SAVED_CONFIG_WAIT_MS, SavedConfig} from '../../../src/shell/saved-config.ts';

interface Read {
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

function setup(waitMs?: number) {
  const reads: Read[] = [];
  const changed = vi.fn();
  const say = vi.fn();
  const saved = new SavedConfig({
    read: () => new Promise((resolve, reject) => reads.push({resolve, reject})),
    changed,
    say,
    waitMs,
  });
  return {saved, reads, changed, say};
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the wait', () => {
  test('is held from the start, and a reply ends it with the value', async () => {
    const {saved, reads, changed} = setup();
    expect(saved.held).toBe(true);
    saved.hold();
    saved.load();
    reads[0].resolve({version: 1, config: {}});
    await settle();
    expect(saved.held).toBe(false);
    expect(saved.value).toEqual({version: 1, config: {}});
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('a reply with nothing saved ends it too, and the value is null', async () => {
    const {saved, reads, changed} = setup();
    saved.hold();
    saved.load();
    reads[0].resolve(undefined);
    await settle();
    expect(saved.held).toBe(false);
    expect(saved.value).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('ends after 1.5 seconds with no reply, and a reply after that is still taken', async () => {
    const {saved, reads, changed} = setup();
    saved.hold();
    saved.load();
    await vi.advanceTimersByTimeAsync(SAVED_CONFIG_WAIT_MS - 1);
    expect(saved.held).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(saved.held).toBe(false);
    expect(changed).toHaveBeenCalledTimes(1);
    reads[0].resolve({version: 1, config: {people: ['Alex']}});
    await settle();
    expect(saved.value).toEqual({version: 1, config: {people: ['Alex']}});
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('the wait is the one asked for', async () => {
    const {saved, changed} = setup(200);
    saved.hold();
    await vi.advanceTimersByTimeAsync(200);
    expect(saved.held).toBe(false);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('holding twice starts one timer, and holding after the wait starts none', async () => {
    const {saved, changed} = setup(100);
    saved.hold();
    saved.hold();
    await vi.advanceTimersByTimeAsync(100);
    saved.hold();
    await vi.advanceTimersByTimeAsync(500);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('a read in flight is not asked again', () => {
    const {saved, reads} = setup();
    saved.load();
    saved.load();
    expect(reads).toHaveLength(1);
  });

  test('a later read of the same value tells nobody', async () => {
    const {saved, reads, changed} = setup();
    saved.hold();
    saved.load();
    reads[0].resolve(null);
    await settle();
    saved.load();
    reads[1].resolve(null);
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('a later read of another value tells the panel', async () => {
    const {saved, reads, changed} = setup();
    saved.load();
    reads[0].resolve(null);
    await settle();
    saved.load();
    reads[1].resolve({version: 1, config: {}});
    await settle();
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

describe('a failed read', () => {
  test('ends the wait, says so once and leaves no value', async () => {
    const {saved, reads, changed, say} = setup();
    saved.hold();
    saved.load();
    reads[0].reject(new Error('down'));
    await settle();
    expect(saved.held).toBe(false);
    expect(saved.value).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledExactlyOnceWith(
      'home-panel: the read of the saved config failed, so the YAML config is used',
      expect.any(Error),
    );
  });

  test('is tried again when the panel is shown again, and says nothing more', async () => {
    const {saved, reads, changed, say} = setup();
    saved.hold();
    saved.load();
    reads[0].reject(new Error('down'));
    await settle();
    saved.shown();
    expect(reads).toHaveLength(2);
    reads[1].reject(new Error('still down'));
    await settle();
    saved.shown();
    reads[2].resolve({version: 1, config: {rooms: []}});
    await settle();
    expect(say).toHaveBeenCalledTimes(1);
    expect(saved.value).toEqual({version: 1, config: {rooms: []}});
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('a read that throws at once fails as one that rejects, and can be tried again', async () => {
    const changed = vi.fn();
    const say = vi.fn();
    let calls = 0;
    const saved = new SavedConfig({
      read: () => {
        calls++;
        if (calls === 1) throw new Error('not connected');
        return Promise.resolve(null);
      },
      changed,
      say,
    });
    saved.hold();
    expect(() => saved.load()).not.toThrow();
    await settle();
    expect(saved.held).toBe(false);
    expect(say).toHaveBeenCalledTimes(1);
    saved.shown();
    await settle();
    expect(calls).toBe(2);
  });

  test('a panel shown again whose read did not fail reads nothing', async () => {
    const {saved, reads} = setup();
    saved.load();
    reads[0].resolve(null);
    await settle();
    saved.shown();
    expect(reads).toHaveLength(1);
  });
});

describe('sayOnce and stop', () => {
  test('a message is said once, each message on its own', () => {
    const {saved, say} = setup();
    saved.sayOnce('one');
    saved.sayOnce('one');
    saved.sayOnce('two', 7);
    expect(say.mock.calls).toEqual([
      ['home-panel: one', undefined],
      ['home-panel: two', 7],
    ]);
  });

  test('stop drops the timer and a reply in flight, and the panel can start again', async () => {
    const {saved, reads, changed} = setup(100);
    saved.hold();
    saved.load();
    saved.stop();
    await vi.advanceTimersByTimeAsync(500);
    reads[0].resolve({version: 1, config: {}});
    await settle();
    expect(saved.held).toBe(true);
    expect(saved.value).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    saved.hold();
    saved.load();
    reads[1].reject(new Error('x'));
    await settle();
    expect(saved.held).toBe(false);
  });

  test('a stopped read that fails is dropped too', async () => {
    const {saved, reads, say} = setup();
    saved.load();
    saved.stop();
    reads[0].reject(new Error('x'));
    await settle();
    expect(say).not.toHaveBeenCalled();
  });
});

describe('take: this screen saved the key itself (House settings)', () => {
  test('the value is the one saved at once, and a read still on its way is not taken over it', async () => {
    const {saved, reads, changed} = setup();
    saved.hold();
    saved.load();
    reads[0].resolve(null);
    await settle();
    saved.load();
    saved.take({version: 1, config: {people: ['Alex']}});
    expect(saved.value).toEqual({version: 1, config: {people: ['Alex']}});
    expect(changed).toHaveBeenCalledTimes(2);
    reads[1].resolve(null);
    await settle();
    expect(saved.value).toEqual({version: 1, config: {people: ['Alex']}});
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('the same value again changes nothing', async () => {
    const {saved, reads, changed} = setup();
    saved.hold();
    saved.load();
    reads[0].resolve({version: 1, config: {}});
    await settle();
    saved.take({version: 1, config: {}});
    expect(changed).toHaveBeenCalledTimes(1);
  });

  test('a value taken while the first draw still waits ends the wait, even when it is nothing', () => {
    const {saved, changed} = setup();
    saved.hold();
    saved.take(undefined);
    expect(saved.held).toBe(false);
    expect(saved.value).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
  });
});

describe('known: the key has been read (the welcome waits for it, spec 42, Install 14)', () => {
  test('is not known while the read is on its way, even once the wait is over, and is told when the reply comes with nothing saved', async () => {
    const {saved, reads, changed} = setup(100);
    saved.hold();
    saved.load();
    expect(saved.known).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(saved.held).toBe(false);
    expect(saved.known).toBe(false);
    expect(changed).toHaveBeenCalledTimes(1);
    reads[0].resolve(null);
    await settle();
    expect(saved.known).toBe(true);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('is not known after a read that failed, and known again once a read answers', async () => {
    const {saved, reads} = setup();
    saved.hold();
    saved.load();
    reads[0].reject(new Error('down'));
    await settle();
    expect(saved.known).toBe(false);
    saved.shown();
    reads[1].resolve(null);
    await settle();
    expect(saved.known).toBe(true);
  });

  test('is known once this screen saved the key itself', () => {
    const {saved} = setup();
    saved.take({version: 1, config: {}});
    expect(saved.known).toBe(true);
  });
});
