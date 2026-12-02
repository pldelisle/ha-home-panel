// Edit mode's state (src/shell/edit-mode.ts): the transition table cell by cell, then the controller around it with a stub host and a scripted clock.
// The table below is written out from spec 40 ("Edit mode"), not computed from the code: every state against every event.
import {afterEach, describe, expect, test, vi} from 'vitest';
import {EditMode, nextEdit, type EditEvent, type EditState} from '../../../src/shell/edit-mode.ts';

const EVENTS: EditEvent[] = [
  'hold',
  'menuEdit',
  'done',
  'escape',
  'leave',
  'idle',
  'timeout',
  'dragStart',
  'drop',
  'openLibrary',
  'closeLibrary',
];

// state -> the state each event leads to, in EVENTS' order
const TABLE: Record<EditState, EditState[]> = {
  //            hold        menuEdit    done       escape     leave      idle       timeout    dragStart   drop       openLibrary  closeLibrary
  viewing: [
    'editing',
    'editing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
  ],
  editing: [
    'editing',
    'editing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'dragging',
    'editing',
    'library',
    'editing',
  ],
  dragging: [
    'dragging',
    'dragging',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'dragging',
    'dragging',
    'editing',
    'dragging',
    'dragging',
  ],
  library: [
    'library',
    'library',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'viewing',
    'library',
    'library',
    'library',
    'editing',
  ],
};

describe('nextEdit: every state against every event', () => {
  const cells = (Object.keys(TABLE) as EditState[]).flatMap(state =>
    EVENTS.map((event, i): [EditState, EditEvent, EditState] => [state, event, TABLE[state][i]]),
  );
  test.each(cells)('%s + %s -> %s', (state, event, expected) => {
    expect(nextEdit(state, event)).toBe(expected);
  });
  test('the table is whole: 4 states by 11 events', () => {
    expect(cells).toHaveLength(44);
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

  test('the library is a state of its own: the three minutes still run in it, a touch starts them over, and closing returns to editing', () => {
    const {edit, time, listeners, changes} = setup();
    edit.send('hold');
    edit.send('openLibrary');
    expect(edit.state).toBe('library');
    expect(edit.editing).toBe(true);
    time.advance(179_000);
    listeners.get('pointerdown')!();
    time.advance(179_000);
    expect(edit.state).toBe('library');
    edit.send('closeLibrary');
    expect(edit.state).toBe('editing');
    expect(changes).toEqual([
      ['viewing', 'editing'],
      ['editing', 'library'],
      ['library', 'editing'],
    ]);
    edit.send('openLibrary');
    time.advance(181_000);
    expect(edit.state).toBe('viewing');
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

  test('with no timers given it runs on the page’s own, and the three minutes end it there too', () => {
    vi.useFakeTimers();
    try {
      const host = {
        addController: vi.fn(),
        requestUpdate: vi.fn(),
        renderRoot: {addEventListener: vi.fn(), removeEventListener: vi.fn()},
      };
      vi.stubGlobal('window', {addEventListener: vi.fn(), removeEventListener: vi.fn()});
      const edit = new EditMode(host as never, {delayMs: 180_000, onChange: vi.fn()});
      edit.send('hold');
      vi.advanceTimersByTime(179_000);
      expect(edit.editing).toBe(true);
      vi.advanceTimersByTime(2_000);
      expect(edit.editing).toBe(false);
      // leaving by hand clears the page's timer rather than leaving it to run
      edit.send('hold');
      edit.send('done');
      vi.advanceTimersByTime(1_000_000);
      expect(edit.editing).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('the undo stack', () => {
    const before = (n: number) => ({
      cls: 'tablet' as const,
      layout: {items: [{key: `k${n}`, size: 's' as const}], hidden: []},
    });

    test('records only while the page is edited, and says so to the host so Undo can enable', () => {
      const {edit, host} = setup();
      edit.record(before(1));
      expect(edit.canUndo).toBe(false);
      edit.send('hold');
      host.requestUpdate.mockClear();
      edit.record(before(1));
      expect(edit.canUndo).toBe(true);
      expect(host.requestUpdate).toHaveBeenCalled();
    });

    test('undo hands back the newest first and is disabled once empty', () => {
      const {edit} = setup();
      edit.send('hold');
      edit.record(before(1));
      edit.record(before(2));
      expect(edit.takeUndo()).toEqual(before(2));
      expect(edit.takeUndo()).toEqual(before(1));
      expect(edit.canUndo).toBe(false);
      expect(edit.takeUndo()).toBeUndefined();
    });

    test('forget drops the entries a test names, tells the host only when one went, and leaves Undo disabled when none is left', () => {
      const {edit, host} = setup();
      edit.send('hold');
      edit.record(before(1));
      edit.record(before(2));
      host.requestUpdate.mockClear();
      edit.forget(() => false);
      expect(host.requestUpdate).not.toHaveBeenCalled();
      edit.forget(entry => 'layout' in entry && entry.layout.items[0]?.key === 'k2');
      expect(host.requestUpdate).toHaveBeenCalled();
      expect(edit.peekUndo()).toEqual(before(1));
      edit.forget(() => true);
      expect(edit.canUndo).toBe(false);
    });

    test('a failed undo puts the entry back where it was', () => {
      const {edit} = setup();
      edit.send('hold');
      edit.record(before(1));
      edit.record(before(2));
      const entry = edit.takeUndo()!;
      edit.putBack(entry);
      expect(edit.peekUndo()).toBe(entry);
    });

    test('an entry put back after edit mode ended is not kept', () => {
      const {edit} = setup();
      edit.send('hold');
      edit.record(before(1));
      const entry = edit.takeUndo()!;
      edit.send('done');
      edit.putBack(entry);
      expect(edit.canUndo).toBe(false);
    });

    test.each(['done', 'escape', 'leave', 'idle', 'timeout'] as const)('%s clears it', event => {
      const {edit} = setup();
      edit.send('hold');
      edit.record(before(1));
      edit.send(event);
      expect(edit.canUndo).toBe(false);
      edit.send('hold');
      expect(edit.canUndo).toBe(false);
    });

    test('a drag in progress keeps it, and the page leaving the document clears it', () => {
      const {edit} = setup();
      edit.send('hold');
      edit.record(before(1));
      edit.send('dragStart');
      edit.send('drop');
      expect(edit.canUndo).toBe(true);
      edit.hostDisconnected();
      expect(edit.canUndo).toBe(false);
    });

    test('keeps the last twenty', () => {
      const {edit} = setup();
      edit.send('hold');
      for (let i = 1; i <= 25; i++) edit.record(before(i));
      let n = 0;
      while (edit.takeUndo()) n++;
      expect(n).toBe(20);
    });
  });
});
