// DeadlineController: after each update, one timer to the host's next deadline (and a little past it), none when there is none, cleared on disconnect.
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {DEADLINE_SLACK_MS, DeadlineController} from '../../../src/ui/controllers/deadline.ts';
import {fakeHost} from './support.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

describe('DeadlineController', () => {
  test('asks for one update just after the deadline', () => {
    const host = fakeHost();
    const deadline = new DeadlineController(host, () => 1_000_000 + 10_000);
    host.connect();
    deadline.hostUpdated();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(host.updates).toBe(0);
    vi.advanceTimersByTime(DEADLINE_SLACK_MS);
    expect(host.updates).toBe(1);
  });

  test('holds one timer at a time, moved when the deadline moves', () => {
    const host = fakeHost();
    let at: number | null = 1_000_000 + 10_000;
    const deadline = new DeadlineController(host, () => at);
    host.connect();
    deadline.hostUpdated();
    at = 1_000_000 + 3_000;
    deadline.hostUpdated();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(3_000 + DEADLINE_SLACK_MS);
    expect(host.updates).toBe(1);
    vi.advanceTimersByTime(20_000);
    expect(host.updates).toBe(1);
  });

  test('no deadline, or one already past: no timer', () => {
    const host = fakeHost();
    let at: number | null = null;
    const deadline = new DeadlineController(host, () => at);
    host.connect();
    deadline.hostUpdated();
    expect(vi.getTimerCount()).toBe(0);
    at = 1_000_000 - 1;
    deadline.hostUpdated();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('a deadline that goes away clears its timer', () => {
    const host = fakeHost();
    let at: number | null = 1_000_000 + 5_000;
    const deadline = new DeadlineController(host, () => at);
    host.connect();
    deadline.hostUpdated();
    at = null;
    deadline.hostUpdated();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('cleared on disconnect', () => {
    const host = fakeHost();
    const deadline = new DeadlineController(host, () => 1_000_000 + 5_000);
    host.connect();
    deadline.hostUpdated();
    host.disconnect();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(host.updates).toBe(0);
  });
});
