// The events edit mode's page sends up to the shell, which owns the edit state and its one live region.
// Pattern: events up, properties down (Lit docs, Events), as `src/ui/events.ts` does for the kit: an arranged page (Home and Lights both) dispatches one from itself and the panel, listening on its frame, sends the edit state its
// event or puts the words in the live region. Spec 40, "Edit mode: Announcements".
// Must not: carry state the shell has to hand back (but `EditSavedEvent`'s layout, which Undo gives the page again), or be dispatched with `composed: false`: they cross shadow roots.
import type {LayoutSnapshot} from '../core/arrange.ts';
import type {PanelSystemData} from '../core/ha.ts';

/** An item is lifted by a finger (`start`), or put down (`drop`): the edit state is `dragging` between. */
export class EditDragEvent extends CustomEvent<{phase: 'start' | 'drop'}> {
  constructor(phase: 'start' | 'drop') {
    super('edit-drag', {bubbles: true, composed: true, detail: {phase}});
  }
}

/** The page has something to tell a screen reader that edit mode does not know: a move ("Weather, position 2 of 9"). Already worded, in the page's language. */
export class EditAnnounceEvent extends CustomEvent<{message: string}> {
  constructor(message: string) {
    super('edit-announce', {bubbles: true, composed: true, detail: {message}});
  }
}

/**
 * A change was saved: `before` is the layout that was saved before it (what Undo gives back), and `removed` is whether the change took an item off the page (the shell then offers Undo on a toast).
 * Sent only after the write was accepted.
 */
export class EditSavedEvent extends CustomEvent<{before: LayoutSnapshot; removed: boolean}> {
  constructor(before: LayoutSnapshot, removed = false) {
    super('edit-saved', {bubbles: true, composed: true, detail: {before, removed}});
  }
}

/** A save is waiting on Home Assistant (`busy`), or none is: Undo is off while one is. */
export class EditBusyEvent extends CustomEvent<{busy: boolean}> {
  constructor(busy: boolean) {
    super('edit-busy', {bubbles: true, composed: true, detail: {busy}});
  }
}

/** The empty custom page's Add: an admin asks to arrange this page and to open the library at once; the shell enters edit mode and opens it. */
export class EditStartEvent extends CustomEvent<null> {
  constructor() {
    super('edit-start', {bubbles: true, composed: true, detail: null});
  }
}

/** What a pane draws below its header while an arranged page sits in its `grid` slot: nothing while the house's layout is awaited, the page's grid, or the pane's own sections (nothing arranged yet). */
export type PageLayoutState = 'pending' | 'grid' | 'sections';

/** The arranged page in a pane's `grid` slot says what the pane draws below its header (a room view, the Devices pane): sent from the page, heard by the pane it is slotted into. Spec 40, C12. */
export class PageLayoutEvent extends CustomEvent<{state: PageLayoutState}> {
  constructor(state: PageLayoutState) {
    super('page-layout', {bubbles: true, detail: {state}});
  }
}

/**
 * A page says what it now holds of the house's system data (what it read, or what it saved): the shell keeps it, so that the next page built for a room or a subject opens from what the house has and draws from its first frame,
 * with no wait for its own read. Sent when the value changes; the value is null when the house has none. Spec 40, C12.
 */
export class SystemDataEvent extends CustomEvent<{value: PanelSystemData | null}> {
  constructor(value: PanelSystemData | null) {
    super('system-data', {bubbles: true, detail: {value}});
  }
}

/** What the shell asks of the page being edited: put a saved layout back (Undo), and reset the page to what the panel composes. A feature's pane (Home, Lights) offers both, so the shell never imports it. */
export interface ArrangedPage {
  restore(snapshot: LayoutSnapshot): Promise<boolean>;
  resetPage(): Promise<'none' | 'done' | 'failed'>;
}

declare global {
  interface HTMLElementEventMap {
    'edit-drag': EditDragEvent;
    'edit-announce': EditAnnounceEvent;
    'edit-saved': EditSavedEvent;
    'edit-busy': EditBusyEvent;
    'edit-start': EditStartEvent;
    'page-layout': PageLayoutEvent;
    'system-data': SystemDataEvent;
  }
}
