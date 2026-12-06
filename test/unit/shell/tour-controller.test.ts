// The tour's own record (spec 42, Install 15): due once the person's data has been read and says no tour yet, two seconds after that (not on a first frame); `done` is written on the last step or on Skip.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {PanelUserData} from '../../../src/core/ha.ts';
import type {UserDataController, UserDataDeps} from '../../../src/ui/controllers/user-data.ts';
import {TOUR_WAIT_MS, TourController} from '../../../src/shell/tour-controller.ts';

/** a person's user data as the controller reads it, and the saves it was asked for */
function person(parsed: PanelUserData, state = {settled: true, failed: false}) {
  const saved: unknown[] = [];
  const user = {
    parsed,
    ...state,
    set: (patch: unknown) => (saved.push(patch), Promise.resolve()),
  } as unknown as UserDataController;
  return {user, saved};
}

function setup(parsed: PanelUserData, state?: {settled: boolean; failed: boolean}, connected = true) {
  const {user, saved} = person(parsed, state);
  const host = {updates: 0, controllers: [] as {hostUpdate?(): void; hostDisconnected?(): void}[]} as never as {
    updates: number;
    controllers: {hostUpdate?(): void; hostDisconnected?(): void}[];
    addController(c: object): void;
    requestUpdate(): void;
    active: boolean;
  };
  host.addController = c => host.controllers.push(c);
  host.requestUpdate = () => host.updates++;
  host.active = true;
  const tour = new TourController(host, {user, deps: () => (connected ? ({} as UserDataDeps) : null)});
  const update = () => host.controllers.forEach(c => c.hostUpdate?.());
  return {tour, host, saved, update};
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('when the tour is due', () => {
  test('not at the first frame: it waits two seconds after the person’s data has been read', () => {
    const {tour, update, host} = setup({});
    update();
    expect(tour.due).toBe(false);
    vi.advanceTimersByTime(TOUR_WAIT_MS - 1);
    expect(tour.due).toBe(false);
    vi.advanceTimersByTime(1);
    expect(tour.due).toBe(true);
    expect(host.updates, 'the shell is asked to draw when the wait is over').toBe(1);
  });

  test('two seconds is the wait', () => {
    expect(TOUR_WAIT_MS).toBe(2000);
  });

  test('not for a person who has been through it', () => {
    const {tour, update} = setup({tour: 'done'});
    update();
    vi.advanceTimersByTime(5000);
    expect(tour.due).toBe(false);
  });

  test.each([
    ['data not read yet', {settled: false, failed: false}, true],
    ['a read that failed', {settled: true, failed: true}, true],
    ['the panel not yet connected to Home Assistant', {settled: true, failed: false}, false],
  ])('not on %s: a failed read is no answer', (_, state, connected) => {
    const {tour, update} = setup({}, state, connected);
    update();
    vi.advanceTimersByTime(5000);
    expect(tour.due).toBe(false);
  });

  test('the wait does not begin before the data is known, and begins once', () => {
    const {tour, update, host} = setup({});
    update();
    update();
    vi.advanceTimersByTime(TOUR_WAIT_MS);
    expect(tour.due).toBe(true);
    expect(host.updates).toBe(1);
  });
});

describe('writing it', () => {
  test('`done` is written to the person’s user data', () => {
    const {tour, update, saved} = setup({});
    update();
    vi.advanceTimersByTime(TOUR_WAIT_MS);
    tour.markDone();
    expect(saved).toEqual([{tour: 'done'}]);
  });
});
