// SavedConfig: the saved config's read for the shell (key `home_panel_config`, ADR 0054), and the short wait that keeps a house with saved options from ever drawing its YAML ones.
// Pattern: a small state holder over a read it is given (a promise-returning function) and a timer (Fowler, "Gateway"; the wait is a deadline on the read, as `SystemDataController`'s `settled` is, but it
// holds the whole first draw); a failed read falls back to the YAML source, says so once, and is tried again when the panel is shown again.
// Must not: draw or word anything, call a hass method itself, keep a reply that is not the latest, or decide the source (the core's `configSource` does).
/** How long the first draw waits for the key, at most. */
export const SAVED_CONFIG_WAIT_MS = 1500;

export interface SavedConfigOptions {
  /** Reads the key's raw value: null or undefined when nothing is saved. */
  read: () => Promise<unknown>;
  /** Told when `value` or `held` changed. */
  changed: () => void;
  /** Says a thing to the console (the shell gives `console.warn`). */
  say: (message: string, detail?: unknown) => void;
  /** How long the first draw waits, in milliseconds. */
  waitMs?: number;
}

export class SavedConfig {
  /** The key's raw value as last read; null until the first reply, and when nothing is saved. */
  value: unknown = null;
  /** True from `hold` until the key has been read or the wait is over: the first draw does not happen while it is. */
  held = true;
  private failed = false;
  // a read has answered, or this screen saved the key itself: `value` is what Home Assistant holds (a wait that ran out says nothing of it)
  private answered = false;
  /**
   * The key has been read and the last read did not fail: `value` is what Home Assistant holds. False while the read is on its way, even once the wait is over and the YAML options are drawn,
   * and after a read that failed: the saved options may then exist and be unread.
   */
  get known(): boolean {
    return this.answered && !this.failed;
  }
  private reading = false;
  private said = new Set<string>();
  private ticket = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly opts: SavedConfigOptions) {}

  /** Starts the wait, once: when it is over the draw goes on with whatever is known, and a reply that comes later is taken when it comes. */
  hold(): void {
    if (!this.held || this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      // the timer is cleared by every other way out, so it fires only while the wait is on
      this.release();
      this.opts.changed();
    }, this.opts.waitMs ?? SAVED_CONFIG_WAIT_MS);
  }

  /** Reads the key (the first time, or the time before it failed), and ends the wait when it answers. */
  load(): void {
    if (this.reading) return;
    this.reading = true;
    const ticket = ++this.ticket;
    // a read that throws before it returns a promise fails as one that rejects, so `reading` never stays on and the wait still ends
    new Promise<unknown>(resolve => resolve(this.opts.read())).then(
      value => {
        if (ticket !== this.ticket) return;
        const was = this.known;
        this.reading = false;
        this.failed = false;
        this.answered = true;
        const next = value ?? null;
        const moved = JSON.stringify(next) !== JSON.stringify(this.value);
        this.value = next;
        // a house that has nothing saved has nothing to wait for: the same value, the draw goes on; a value that is known at last is said even when it is the same (the welcome waits for it)
        if (this.release() || moved || !was) this.opts.changed();
      },
      (error: unknown) => {
        if (ticket !== this.ticket) return;
        this.reading = false;
        this.failed = true;
        this.sayOnce('the read of the saved config failed, so the YAML config is used', error);
        if (this.release()) this.opts.changed();
      },
    );
  }

  /** This screen saved `value` itself (House settings): it is the key's value from now, at once, and a read still on its way is not taken over it. */
  take(value: unknown): void {
    this.ticket++;
    const was = this.known;
    this.reading = false;
    this.failed = false;
    this.answered = true;
    const moved = JSON.stringify(value ?? null) !== JSON.stringify(this.value);
    this.value = value ?? null;
    if (this.release() || moved || !was) this.opts.changed();
  }

  /** The panel is shown again: a read that failed is tried again. */
  shown(): void {
    if (this.failed) this.load();
  }

  /** Says a thing once for each message, however many times the same thing is found. */
  sayOnce(message: string, detail?: unknown): void {
    if (this.said.has(message)) return;
    this.said.add(message);
    this.opts.say(`home-panel: ${message}`, detail);
  }

  /** The panel left the page: no reply after this is taken, and no timer runs. */
  stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.ticket++;
    this.reading = false;
  }

  /** Ends the wait; whether there was one. */
  private release(): boolean {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.held) return false;
    this.held = false;
    return true;
  }
}
