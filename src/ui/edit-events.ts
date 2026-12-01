// The events edit mode's page sends up to the shell, which owns the edit state and its one live region.
// Pattern: events up, properties down (Lit docs, Events), as `src/ui/events.ts` does for the kit: an arranged page (Home and Lights both) dispatches one from itself and the panel, listening on its frame, sends the edit state its
// event or puts the words in the live region. Spec 40, "Edit mode: Announcements".
// Must not: carry state the shell has to hand back, or be dispatched with `composed: false`: they cross shadow roots.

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

declare global {
  interface HTMLElementEventMap {
    'edit-drag': EditDragEvent;
    'edit-announce': EditAnnounceEvent;
  }
}
