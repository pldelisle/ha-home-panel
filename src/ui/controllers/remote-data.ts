// RemoteDataController: one key of a value Home Assistant keeps for the frontend, read when its host is shown or the config changes and written through;
// the body that the house's system data (`SystemDataController`) and the person's user data (`UserDataController`) share, each a thin export over a port.
// Pattern: a Lit reactive controller over the API client (Lit, "Reactive controllers"), write-through as in Fowler's PoEAA caching notes:
// the value changes at once and is put back if Home Assistant refuses it. The value is the same under every config, so a reply is never stale.
// A save reads first (a stale or empty value would otherwise wipe keys this screen never saw), and the saves go to Home Assistant one at a time, in the order they were made (one promise chain), so that
// two quick saves never read the same fresh value and the later one never loses the earlier's keys; the value still changes at once for each.
// A value that another reader of the key already has can be adopted (`adopt`), so that a page built after the panel has read the key draws from its first frame.
// The generic body is a template parameterised by a port (Gamma et al., Strategy): which message reads, which writes and how the raw value is parsed.
// Must not: toast, word or draw anything (the caller says "Couldn't save"), keep a reply that arrives after its host left, hold a value per config, or name a message.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {PanelStore} from '../../core/store.ts';

/** What a save changes: the keys to set, or a function of the freshly read raw value that gives them. */
export type RemoteDataPatch<T> = Partial<T> | ((fresh: T | null) => Partial<T>);

/** What the controller needs of its host: Lit's, and whether the pane is shown (another screen may have rearranged while it was not). */
export type RemoteDataHost = ReactiveControllerHost & {active: boolean};

/** What every port's dependencies hold: the store, whose config generation says when to read again. */
export interface RemoteDataDeps {
  store: Pick<PanelStore, 'generation'>;
}

/** Which value: how it is read (never stale) and written, and how its raw value is read by this panel. */
export interface RemoteDataPort<T, D> {
  get(deps: D, key: string): Promise<T | null>;
  put(deps: D, key: string, value: T): Promise<void>;
  parse(raw: T | null): T;
}

export class RemoteDataController<T extends object, D extends RemoteDataDeps> implements ReactiveController {
  /** The key's raw value, as Home Assistant has it (what a save merges into, so a newer panel's keys survive); null until the first reply, and when it has none. */
  value: T | null = null;
  /** True once the first read has answered or failed (or a save was made): what is drawn from `value` is then the house's, not the default. */
  settled = false;
  /** The last read failed (no connection, or Home Assistant refused it): `value` is not what Home Assistant holds. A later read that answers clears it. */
  failed = false;
  private parsedOf: {from: T | null; data: T} | null = null;

  /** The value as this panel reads it: tolerant-parsed, empty when there is none. Read it; write through `set`. */
  get parsed(): T {
    if (!this.parsedOf || this.parsedOf.from !== this.value)
      this.parsedOf = {from: this.value, data: this.port.parse(this.value)};
    return this.parsedOf.data;
  }
  /** The generation of the config the value was read under, and whether the host was shown then: a change of either reads again. */
  private generation = -1;
  private shown = false;
  // the saves in flight or waiting, and the chain they wait on: a save starts its fresh read when the one before it has finished, whether it was accepted or refused
  private writing = 0;
  private tail: Promise<void> = Promise.resolve();
  /** Each read takes a ticket; a reply whose ticket is not the latest, or that arrives after the host left, is dropped. */
  private ticket = 0;

  constructor(
    private readonly host: RemoteDataHost,
    private readonly deps: () => D | null,
    private readonly key: string,
    private readonly port: RemoteDataPort<T, D>,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.read();
  }

  hostUpdate(): void {
    this.read();
  }

  hostDisconnected(): void {
    this.ticket++;
    this.shown = false;
    this.settled = false;
  }

  /**
   * Takes a value another reader of the same key has (the shell's, which read it when the panel connected, or what a pane saved since): this host is settled from its first draw, with no wait for its own read, whose answer
   * still follows and replaces it if the house says otherwise. A value equal to the one held changes nothing.
   */
  adopt(value: T | null): void {
    if (this.settled && JSON.stringify(value) === JSON.stringify(this.value)) return;
    this.value = value;
    this.settled = true;
    this.host.requestUpdate();
  }

  /** A save is in flight or waiting its turn. */
  get busy(): boolean {
    return this.writing > 0;
  }

  /**
   * Saves a patch merged into what Home Assistant has NOW: the value is shown changed at once, then a fresh read is awaited and the patch (or what `patch` makes of that fresh raw value) is merged into
   * it and written, so a value this screen never read, or read long ago, is not overwritten. A refused read or write puts the old value back and rejects with the reason, and a read that fails writes nothing.
   */
  async set(patch: RemoteDataPatch<T>): Promise<void> {
    const deps = this.deps();
    if (!deps) throw new Error('The panel is not connected to Home Assistant yet');
    const before = this.value;
    const shown = {...before, ...(typeof patch === 'function' ? patch(before) : patch)} as T;
    this.value = shown;
    ++this.ticket; // a read in flight is older than this write
    this.settled = true;
    this.host.requestUpdate();
    const turn = this.tail;
    let done!: () => void;
    this.tail = new Promise<void>(resolve => (done = resolve));
    this.writing++;
    try {
      // the write before this one is finished first (a promise that is already settled is not waited for: no tick is lost to it)
      if (this.writing > 1) await turn;
      const fresh = await this.port.get(deps, this.key);
      const next = {...fresh, ...(typeof patch === 'function' ? patch(fresh) : patch)} as T;
      await this.port.put(deps, this.key, next);
      if (this.value === shown) {
        // a read asked while this save was in flight may answer from before it: the save's own value is the newest, and that read is dropped
        this.ticket++;
        this.value = next;
        this.host.requestUpdate();
      }
    } catch (error) {
      if (this.value === shown) {
        this.value = before;
        this.host.requestUpdate();
      }
      throw error;
    } finally {
      this.writing--;
      done();
    }
  }

  /** Reads when the config changed, or when the host has just been shown. */
  private read(): void {
    const deps = this.deps();
    const shown = this.host.active;
    if (!deps || (deps.store.generation === this.generation && (!shown || this.shown))) {
      this.shown = shown;
      return;
    }
    this.generation = deps.store.generation;
    this.shown = shown;
    const ticket = ++this.ticket;
    this.port.get(deps, this.key).then(
      value => {
        // a save in flight wrote after this read was asked, or will: its own answer is the value, so an older read never puts back what it replaced
        if (ticket !== this.ticket || this.writing > 0) return;
        const was = this.settled;
        this.settled = true;
        this.failed = false;
        if (JSON.stringify(value) === JSON.stringify(this.value)) {
          if (!was) this.host.requestUpdate();
          return;
        }
        this.value = value;
        this.host.requestUpdate();
      },
      () => {
        // nothing saved yet, or no connection: the tiles keep the order by area
        if (ticket !== this.ticket || this.settled) return;
        this.settled = true;
        this.failed = true;
        this.host.requestUpdate();
      },
    );
  }
}
