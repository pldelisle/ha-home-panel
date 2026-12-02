// A bounded last-in, first-out stack of what edit mode can take back: the saved layouts before each change, the last twenty.
// Pattern: the Memento's history (Gamma et al., Design Patterns, Memento), as a plain stack; the edit controller (`edit-mode.ts`) owns the one and empties it when edit mode ends (spec 40, "Undo").
// Must not: know what an entry is, save or draw anything, touch the DOM or a global, or hand out its own array.

/** How many changes Undo can walk back. */
export const UNDO_LIMIT = 20;

export class UndoStack<T> {
  private entries: T[] = [];

  /** How many changes can be taken back. */
  get size(): number {
    return this.entries.length;
  }

  /** The newest entry, or undefined when there is none. */
  peek(): T | undefined {
    return this.entries.at(-1);
  }

  /** Puts an entry on top; past the limit the oldest goes. */
  push(entry: T): void {
    this.entries.push(entry);
    if (this.entries.length > UNDO_LIMIT) this.entries.shift();
  }

  /** Takes the newest entry off, or undefined when there is none. */
  pop(): T | undefined {
    return this.entries.pop();
  }

  /** Takes out every entry `test` says yes to, wherever it stands; the rest keep their order. Whether any went. */
  drop(test: (entry: T) => boolean): boolean {
    const kept = this.entries.filter(entry => !test(entry));
    const dropped = kept.length < this.entries.length;
    this.entries = kept;
    return dropped;
  }

  clear(): void {
    this.entries = [];
  }
}
