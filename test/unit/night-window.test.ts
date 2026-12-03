// The shell's night window (src/shell/night-window.ts): whether it is night, and its one timer to the next end, driven through a stub host, a
// clock the test moves and scripted timers, so no clock is faked and no element is mounted (ADR 0005's seam: host and timers are parameters).
import {describe, expect, test} from 'vitest';
import type {ReactiveController} from 'lit';
import {NightWindow} from '../../src/shell/night-window.ts';
import type {Timers} from '../../src/shell/idle-timer.ts';

const MIN = 60_000;
// 2026-01-15 at 21:00 UTC
const NINE_PM = Date.UTC(2026, 0, 15, 21, 0);

function setup(window = {nightFrom: '22:00', nightTo: '07:00'}) {
  let now = NINE_PM;
  const pending = new Map<number, {run: () => void; at: number}>();
  let next = 0;
  const timers: Timers = {
    setTimeout: (run, ms) => {
      pending.set(++next, {run, at: now + ms});
      return next;
    },
    clearTimeout: id => void pending.delete(id as number),
  };
  const controllers: ReactiveController[] = [];
  const host = {addController: (c: ReactiveController) => void controllers.push(c)} as never;
  const edges: boolean[] = [];
  const settings = {...window};
  const night: NightWindow = new NightWindow(host, {
    window: () => settings,
    timeZone: () => 'UTC',
    onEdge: () => edges.push(night.night),
    now: () => now,
    timers,
  });
  /** the clock moves on, and the timers that come due run in their order */
  const advance = (ms: number) => {
    const until = now + ms;
    for (;;) {
      const due = [...pending].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      pending.delete(due[0]);
      now = due[1].at;
      due[1].run();
    }
    now = until;
  };
  return {night, controllers, pending, edges, settings, advance};
}

describe('NightWindow', () => {
  test('night is asked of the clock each time', () => {
    const {night, advance} = setup();
    expect(night.night).toBe(false);
    advance(60 * MIN);
    expect(night.night).toBe(true);
  });

  test('one timer, from connection to the next end, then to the one after', () => {
    const {controllers, pending, edges, advance} = setup();
    controllers[0].hostConnected?.();
    expect(pending.size).toBe(1);
    advance(59 * MIN);
    expect(edges).toEqual([]);
    advance(MIN);
    expect(edges).toEqual([true]);
    expect(pending.size).toBe(1);
    advance(9 * 60 * MIN);
    expect(edges).toEqual([true, false]);
    expect(pending.size).toBe(1);
  });

  test('a new window runs the one timer again; no window, no timer; disconnection clears it', () => {
    const {controllers, night, pending, edges, settings, advance} = setup();
    controllers[0].hostConnected?.();
    settings.nightFrom = '21:30';
    night.reschedule();
    expect(pending.size).toBe(1);
    advance(30 * MIN);
    expect(edges).toEqual([true]);
    settings.nightFrom = '';
    night.reschedule();
    expect(pending.size).toBe(0);
    settings.nightFrom = '22:00';
    night.reschedule();
    controllers[0].hostDisconnected?.();
    expect(pending.size).toBe(0);
  });
});
