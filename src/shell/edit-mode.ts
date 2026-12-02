// Edit mode's state: whether the page is being viewed, edited or has an item under a finger, and the three minutes without a touch that end it. A transition table (`nextEdit`, pure) inside a
// Lit reactive controller that owns the one timer and the touch listeners; spec 40, "Edit mode" (`library` is the state while the library sheet is open). It also keeps Undo's stack, the saved layouts before each change (the last twenty), and empties it when the page is left.
// Pattern: State, in its table form (Gamma et al., Design Patterns), as `idle-timer.ts` holds its own; reactive controller (Lit docs, Reactive Controllers). The three minutes are this controller's own
// timer: the idle timer's five minutes count a pointer as a touch for the clock, and this one counts it for the editor, so neither knows the other.
// Must not: touch the DOM beyond its listeners, know what the shell draws, save a layout (it only keeps what the page says it saved), or decide whether a hold may enter (the owner sends `hold` only for an admin on an arrangeable page).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {LayoutSnapshot} from '../core/arrange.ts';
import type {DockSnapshot} from './dock.ts';
import {UndoStack} from './undo-stack.ts';

/** What Undo can give back: a saved layout of a page, or the saved dock. */
export type UndoEntry = LayoutSnapshot | DockSnapshot;

export type EditState = 'viewing' | 'editing' | 'dragging' | 'library';

const EVENTS = [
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
] as const;

/**
 * What can happen to the page: a hold (800 ms, a right click, the menu key) or the Settings popup's "Edit this page" enters; Done, Escape, a change of section (`leave`), the panel going
 * idle and three minutes without a touch (`timeout`) leave; an item lifted and put down are `dragStart` and `drop`; the library sheet opening and closing are `openLibrary` and `closeLibrary`.
 */
export type EditEvent = (typeof EVENTS)[number];

/**
 * The transition table: a state, then the state each event leads to. Nothing is discarded by leaving: every change was saved as it was made.
 *
 * | State      | hold     | menuEdit | done    | escape  | leave   | idle    | timeout  | dragStart | drop    | openLibrary | closeLibrary |
 * | ---------- | -------- | -------- | ------- | ------- | ------- | ------- | -------- | --------- | ------- | ----------- | ------------ |
 * | `viewing`  | editing  | editing  | viewing | viewing | viewing | viewing | viewing  | viewing   | viewing | viewing     | viewing      |
 * | `editing`  | editing  | editing  | viewing | viewing | viewing | viewing | viewing  | dragging  | editing | library     | editing      |
 * | `dragging` | dragging | dragging | viewing | viewing | viewing | viewing | dragging | dragging  | editing | dragging    | dragging     |
 * | `library`  | library  | library  | viewing | viewing | viewing | viewing | viewing  | library   | library | library     | editing      |
 *
 * A finger that is down is a touch, so `timeout` leaves a drag in progress alone (the drop starts the three minutes over). `dragStart` and `drop` in `viewing` are stale events of a drag that
 * outlived the mode: nothing. The library is a sheet over the page, so nothing is dragged while it is open, and a touch in it counts: the three minutes end edit mode, the sheet with it.
 * The library opens from `editing` only: a request in any other state is a stale one, and a `closeLibrary` outside `library` is the sheet's close that came after something else ended it.
 */
const TABLE: Readonly<Record<EditState, Readonly<Record<EditEvent, EditState>>>> = {
  viewing: row('viewing', {hold: 'editing', menuEdit: 'editing'}),
  editing: row('editing', {
    done: 'viewing',
    escape: 'viewing',
    leave: 'viewing',
    idle: 'viewing',
    timeout: 'viewing',
    dragStart: 'dragging',
    openLibrary: 'library',
  }),
  dragging: row('dragging', {done: 'viewing', escape: 'viewing', leave: 'viewing', idle: 'viewing', drop: 'editing'}),
  library: row('library', {
    done: 'viewing',
    escape: 'viewing',
    leave: 'viewing',
    idle: 'viewing',
    timeout: 'viewing',
    closeLibrary: 'editing',
  }),
};

/** A row of the table: the state it stays in for every event, but those it names. */
function row(stay: EditState, changes: Partial<Record<EditEvent, EditState>>): Record<EditEvent, EditState> {
  return Object.fromEntries(EVENTS.map(event => [event, changes[event] ?? stay])) as Record<EditEvent, EditState>;
}

export const nextEdit = (state: EditState, event: EditEvent): EditState => TABLE[state][event];

/** Timers behind a seam so a test needs no fake clock; at runtime the page's globals, read when called, so a faked clock applies. */
export interface Timers {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

const pageTimers: Timers = {
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
};

const TOUCHES = ['pointerdown', 'wheel', 'keydown'] as const;

export interface EditModeOptions {
  /** Without a touch for this long, edit mode ends (3 minutes). */
  delayMs: number;
  /** The state changed (never called for a stay), with the state it left; the shell draws it and says it. */
  onChange: (state: EditState, before: EditState) => void;
  /** Defaults to the page's timers. */
  timers?: Timers;
}

/** The host: a Lit element, whose render root hears the touches. */
export type EditModeHost = ReactiveControllerHost & {readonly renderRoot: EventTarget};

export class EditMode implements ReactiveController {
  private current: EditState = 'viewing';
  private timer: unknown;
  private readonly undoStack = new UndoStack<UndoEntry>();
  private readonly timers: Timers;

  constructor(
    private readonly host: EditModeHost,
    private readonly options: EditModeOptions,
  ) {
    this.timers = options.timers ?? pageTimers;
    host.addController(this);
  }

  get state(): EditState {
    return this.current;
  }

  /** The page is being arranged: editing, or an item is lifted. */
  get editing(): boolean {
    return this.current !== 'viewing';
  }

  /** Something can be taken back: Undo is enabled. */
  get canUndo(): boolean {
    return this.undoStack.size > 0;
  }

  /** The newest change that can be taken back, left in place. */
  peekUndo(): UndoEntry | undefined {
    return this.undoStack.peek();
  }

  /** A change was saved: `before` is what was saved before it. Nothing is kept while the page is not being edited. */
  record(before: UndoEntry): void {
    if (!this.editing) return;
    this.undoStack.push(before);
    this.host.requestUpdate();
  }

  /** The newest change to take back, off the stack; undefined when none. The owner saves it, and `putBack` returns it if the save was refused. */
  takeUndo(): UndoEntry | undefined {
    const entry = this.undoStack.pop();
    this.host.requestUpdate();
    return entry;
  }

  /** Drops the entries `test` names (what was changed on a page that is gone): Undo is disabled if none is left. */
  forget(test: (entry: UndoEntry) => boolean): void {
    if (this.undoStack.drop(test)) this.host.requestUpdate();
  }

  /** An entry `takeUndo` gave that could not be saved goes back on top; once edit mode has ended nothing is kept. */
  putBack(entry: UndoEntry): void {
    if (!this.editing) return;
    this.undoStack.push(entry);
    this.host.requestUpdate();
  }

  send(event: EditEvent): void {
    const before = this.current;
    const next = nextEdit(before, event);
    this.current = next;
    // the three minutes run while the page is edited; a touch, a drop or an entry starts them over
    if (next === 'viewing') {
      this.stop();
      this.undoStack.clear();
    } else if (before !== next || event === 'drop') this.start();
    if (next !== before) {
      this.host.requestUpdate();
      this.options.onChange(next, before);
    }
  }

  hostConnected(): void {
    const {renderRoot} = this.host;
    for (const type of TOUCHES) renderRoot.addEventListener(type, this.touched, {passive: true});
    window.addEventListener('scroll', this.touched, {passive: true, capture: true});
  }

  // the page left the document: edit mode ends with it, and nothing is said
  hostDisconnected(): void {
    const {renderRoot} = this.host;
    for (const type of TOUCHES) renderRoot.removeEventListener(type, this.touched);
    window.removeEventListener('scroll', this.touched, {capture: true});
    this.stop();
    this.undoStack.clear();
    this.current = 'viewing';
  }

  private readonly touched = (): void => {
    if (this.current === 'editing' || this.current === 'library') this.start();
  };

  private start(): void {
    this.stop();
    this.timer = this.timers.setTimeout(() => {
      this.timer = undefined;
      this.send('timeout');
    }, this.options.delayMs);
  }

  private stop(): void {
    if (this.timer !== undefined) this.timers.clearTimeout(this.timer);
    this.timer = undefined;
  }
}
