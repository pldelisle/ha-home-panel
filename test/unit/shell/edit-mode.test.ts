// Edit mode's state (src/shell/edit-mode.ts): the transition table cell by cell, then the controller around it with a stub host and a scripted clock.
// The table below is written out from spec 40 ("Edit mode"), not computed from the code: every state against every event.
import {afterEach, describe, expect, test, vi} from 'vitest';
import {EditMode, nextEdit, type EditEvent, type EditState} from '../../../src/shell/edit-mode.ts';

const EVENTS: EditEvent[] = ['hold', 'menuEdit', 'done', 'escape', 'leave', 'idle', 'timeout', 'dragStart', 'drop'];

// state -> the state each event leads to, in EVENTS' order
const TABLE: Record<EditState, EditState[]> = {
  //            hold        menuEdit    done       escape     leave      idle       timeout    dragStart   drop
  viewing: ['editing', 'editing', 'viewing', 'viewing', 'viewing', 'viewing', 'viewing', 'viewing', 'viewing'],
  editing: ['editing', 'editing', 'viewing', 'viewing', 'viewing', 'viewing', 'viewing', 'dragging', 'editing'],
  dragging: ['dragging', 'dragging', 'viewing', 'viewing', 'viewing', 'viewing', 'dragging', 'dragging', 'editing'],
};

describe('nextEdit: every state against every event', () => {
  const cells = (Object.keys(TABLE) as EditState[]).flatMap(state =>
    EVENTS.map((event, i): [EditState, EditEvent, EditState] => [state, event, TABLE[state][i]]),
  );
  test.each(cells)('%s + %s -> %s', (state, event, expected) => {
    expect(nextEdit(state, event)).toBe(expected);
  });
  test('the table is whole: 3 states by 9 events', () => {
    expect(cells).toHaveLength(27);
  });
});

/** A scripted clock: timers wait in a list until the test advances it. */
function clock() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, {at: number; run: () => void}>();
  return {
    timers: {
      setTimeout(run: () => void, ms: number) {
        const id = nextId++;
        pending.set(id, {at: now + ms, run});
        return id;
      },
      clearTimeout(id: unknown) {
        pending.delete(id as number);
      },
    },
    advance(ms: number) {
      const to = now + ms;
      for (;;) {
        const due = [...pending].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].run();
      }
      now = to;
    },
  };
}

function setup() {
  const listeners = new Map<string, () => void>();
  const windowListeners = new Map<string, () => void>();
  const host = {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
    renderRoot: {
      addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    },
  };
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: () => void) => windowListeners.set(type, fn),
    removeEventListener: (type: string) => windowListeners.delete(type),
  });
  const time = clock();
  const changes: Array<[EditState, EditState]> = [];
  const edit = new EditMode(host, {
    delayMs: 180_000,
    onChange: (state, before) => changes.push([before, state]),
    timers: time.timers,
  });
  edit.hostConnected();
  return {edit, host, time, changes, listeners, windowListeners};
}

describe('EditMode', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('a hold enters, Done leaves, and each change is told once with the state it left', () => {
    const {edit, changes, host} = setup();
    expect(edit.state).toBe('viewing');
    edit.send('hold');
    edit.send('hold');
    expect(edit.editing).toBe(true);
    edit.send('done');
    expect(edit.editing).toBe(false);
    expect(changes).toEqual([
      ['viewing', 'editing'],
      ['editing', 'viewing'],
    ]);
    expect(host.requestUpdate).toHaveBeenCalledTimes(2);
  });

  test('three minutes without a touch end it, and a touch starts the three minutes over', () => {
    const {edit, time, listeners} = setup();
    edit.send('menuEdit');
    time.advance(179_000);
    expect(edit.editing).toBe(true);
    listeners.get('pointerdown')!();
    time.advance(179_000);
    expect(edit.editing).toBe(true);
    time.advance(2_000);
    expect(edit.editing).toBe(false);
  });

  test('a key, a wheel turn and a scroll count as a touch', () => {
    const {edit, time, listeners, windowListeners} = setup();
    edit.send('hold');
    for (const touch of [listeners.get('keydown'), listeners.get('wheel'), windowListeners.get('scroll')]) {
      time.advance(170_000);
      touch!();
    }
    expect(edit.editing).toBe(true);
  });

  test('nothing runs while viewing: no timer to end, and a touch starts none', () => {
    const {edit, time, listeners, changes} = setup();
    listeners.get('pointerdown')!();
    time.advance(1_000_000);
    expect(edit.editing).toBe(false);
    expect(changes).toEqual([]);
  });

  test('a drag in progress is not a timeout, and the drop starts the three minutes over', () => {
    const {edit, time} = setup();
    edit.send('hold');
    edit.send('dragStart');
    time.advance(200_000);
    expect(edit.state).toBe('dragging');
    edit.send('drop');
    expect(edit.state).toBe('editing');
    time.advance(179_000);
    expect(edit.editing).toBe(true);
    time.advance(2_000);
    expect(edit.editing).toBe(false);
  });

  test('leaving stops the timer, so a later entry has the full three minutes', () => {
    const {edit, time} = setup();
    edit.send('hold');
    time.advance(170_000);
    edit.send('escape');
    edit.send('hold');
    time.advance(179_000);
    expect(edit.editing).toBe(true);
  });

  test('the host leaving the page ends it quietly: no change is told', () => {
    const {edit, changes, time} = setup();
    edit.send('hold');
    edit.hostDisconnected();
    time.advance(1_000_000);
    expect(edit.state).toBe('viewing');
    expect(changes).toEqual([['viewing', 'editing']]);
  });
});
