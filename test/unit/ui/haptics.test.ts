// haptic: fires Home Assistant's `haptic` event on window (the companion apps play it) and vibrates a plain browser only outside the app; it never throws.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {haptic, hapticOnDetent, type HapticKind} from '../../../src/ui/haptics.ts';

type Fake = {
  dispatchEvent: ReturnType<typeof vi.fn>;
  externalApp?: unknown;
  webkit?: {messageHandlers?: {externalBus?: unknown}};
};

let win: Fake;
let vibrate: ReturnType<typeof vi.fn>;

beforeEach(() => {
  win = {dispatchEvent: vi.fn(() => true)};
  vibrate = vi.fn(() => true);
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', {vibrate});
});
afterEach(() => vi.unstubAllGlobals());

const KINDS: HapticKind[] = ['selection', 'light', 'medium', 'heavy', 'success', 'warning', 'failure'];

describe('haptic', () => {
  test.each(KINDS)('%s fires a `haptic` event on window carrying the kind', kind => {
    haptic(kind);
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
    const event = win.dispatchEvent.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('haptic');
    expect(event.detail).toBe(kind);
  });

  test.each<[HapticKind, number]>([
    ['selection', 8],
    ['light', 8],
    ['medium', 20],
    ['heavy', 20],
    ['success', 20],
    ['warning', 20],
    ['failure', 20],
  ])('%s vibrates %i ms on a standalone page', (kind, ms) => {
    haptic(kind);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(ms);
  });

  test('inside the Android companion app (window.externalApp) the event fires and nothing vibrates', () => {
    win.externalApp = {};
    haptic('selection');
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  test("inside the iOS companion app (webkit's externalBus handler) the event fires and nothing vibrates", () => {
    win.webkit = {messageHandlers: {externalBus: {}}};
    haptic('medium');
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  test("inside Home Assistant's frontend (a home-assistant element) the event fires and nothing vibrates: the frontend vibrates by the person's own setting", () => {
    const querySelector = vi.fn((selector: string) => (selector === 'home-assistant' ? {} : null));
    vi.stubGlobal('document', {querySelector});
    haptic('selection');
    expect(querySelector).toHaveBeenCalledWith('home-assistant');
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  test('a page with no home-assistant element is standalone and vibrates', () => {
    vi.stubGlobal('document', {querySelector: () => null});
    haptic('selection');
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  test("another webkit message handler is not the companion app's", () => {
    win.webkit = {messageHandlers: {}};
    haptic('light');
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  test('a browser with no vibrate, no navigator or no window is left silent and never throws', () => {
    vi.stubGlobal('navigator', {});
    expect(() => haptic('light')).not.toThrow();
    vi.stubGlobal('navigator', undefined);
    expect(() => haptic('light')).not.toThrow();
    vi.stubGlobal('window', undefined);
    expect(() => haptic('light')).not.toThrow();
  });

  test('a browser that refuses the vibration, or a listener that throws, never reaches the caller', () => {
    vibrate.mockImplementation(() => {
      throw new Error('a vibration needs a user gesture');
    });
    expect(() => haptic('selection')).not.toThrow();
    win.dispatchEvent.mockImplementation(() => {
      throw new Error('a listener threw');
    });
    expect(() => haptic('selection')).not.toThrow();
  });

  test('does not take Reduce Motion for a reason to stay still: a haptic is not motion', () => {
    vi.stubGlobal('matchMedia', () => ({matches: true}));
    haptic('light');
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe('hapticOnDetent', () => {
  const range = {min: 0, max: 100, step: 10};

  test('ticks once per boundary crossed, never per pointer move', () => {
    const path = [3, 5, 8, 12, 14, 19, 21, 25, 31, 36, 36, 39];
    const crossed = path.slice(1).filter((to, index) => hapticOnDetent(path[index], to, range));
    expect(crossed).toEqual([12, 21, 31]);
    expect(win.dispatchEvent).toHaveBeenCalledTimes(3);
    expect(vibrate).toHaveBeenCalledTimes(3);
    expect(vibrate).toHaveBeenCalledWith(8);
  });

  test('ticks on reaching an end, and says whether it did', () => {
    expect(hapticOnDetent(96, 100, range)).toBe(true);
    expect(hapticOnDetent(100, 100, range)).toBe(false);
    expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  test('asks for the kind it is given', () => {
    hapticOnDetent(0, 50, range, 'light');
    expect((win.dispatchEvent.mock.calls[0][0] as CustomEvent).detail).toBe('light');
  });
});
