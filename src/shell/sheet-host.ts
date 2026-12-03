// The sheet host: the one object that knows which sheet is open, and with it Escape and where focus returns.
// Pattern: mediator (Gamma et al., Design Patterns): sheets and popups never know about each other, they register or ask; a Lit
// reactive controller (Lit docs, Reactive Controllers) on the shell, so the window's keydown listener lives as long as the connection.
// It also measures the element a sheet was opened from (the one that gets focus back, or the tile last tapped, whichever is more recent) and hands the box on as the sheet's origin (spec 43),
// so a tablet's sheet can grow out of that tile and go back into it.
// Must not: draw or animate a sheet (<hp-sheet> does, from the origin), or choose a tab other than by setTab. Its legacy half (the guest's sheets and their inline panels) went with the guest (#277).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import type {FeatureKey} from '../ui/feature.ts';
import type {SheetOrigin} from '../ui/sheet-flip.ts';

/** An element's sheet: `<owner>.<name>` (`shell.more`, `weather.history`). */
export type SheetId = string;

/** A popup that Escape dismisses after the sheets: the Status checks, the settings popup. Registered in the order Escape tries them. */
export interface Popup {
  isOpen(): boolean;
  close(): void;
}

/** What the shell and the elements may ask of the host. */
export interface SheetHost {
  /** The sheet over the page; null when there is none. */
  readonly shown: SheetId | null;
  isOpen(id: SheetId): boolean;
  /** What the sheet open was asked to show (`open`'s second argument), for an element's sheet to read; undefined for any other. */
  detail(id: SheetId): unknown;
  /** Opens a sheet and closes the one open before it; on a tablet a pane's detail shows its pane instead. */
  open(id: SheetId, detail?: unknown): void;
  /** Closes the sheet over the page; with an id, only when that sheet is the one open (an element's late `sheet-close` closes nothing else). */
  close(id?: SheetId): void;
  registerPopup(popup: Popup): () => void;
}

export interface SheetMediatorOptions {
  /** The shell's root: where focus is read. */
  root: () => ShadowRoot;
  /** The pane whose detail an element's sheet is (`air.detail`), from the registry; none for any other. */
  paneOf: (id: SheetId) => FeatureKey | undefined;
  /** Whether a detail sheet opens over the screen, whatever tab is shown (the phone, or a room view: ADR 0039), as the shell has it now. */
  overScreen: () => boolean;
  setTab: (key: FeatureKey) => void;
  /** The sheet that was open is closed, whoever closed it (its Close button, Escape, another sheet opening): the owner of a state that follows the sheet (the library's edit state) hears it. */
  onClose?: (id: SheetId) => void;
  /** Where the sheet that is opening grew out of, as it is measured now: the shell hands it to the sheets below it (a context). Undefined: opened from nowhere. */
  onOrigin: (origin: SheetOrigin | undefined) => void;
  /** Whether the page is being arranged (edit mode, #694): a tap then lifts a tile, so no sheet grows out of the tile last tapped. */
  editing?: () => boolean;
  /** Escape over a sheet that holds a draft (House settings): true when its owner asks the person first, and the sheet stays open meanwhile. */
  holdsEscape?: (id: SheetId) => boolean;
}

/** How long after a tap it still counts as what opened a sheet. */
const TAP_MS = 1000;

/** What a tap or a focus was on, and when (the event's own clock). */
export interface Touched {
  el: Element;
  at: number;
}

/**
 * The element a sheet that opens now grew out of, as the pure choice: the focused one (the element that gets focus back), unless the last tap on a tile came after it and is not stale;
 * a focus that is not there (nothing focused) leaves the tap. Undefined when neither (a deep link, a key with nothing focused).
 */
export function originElement(focus: Touched | null, tap: Touched | null, now: number): Element | undefined {
  const fresh = tap && tap.el.isConnected && now - tap.at < TAP_MS ? tap : null;
  if (focus && fresh) return fresh.at > focus.at ? fresh.el : focus.el;
  return (focus ?? fresh)?.el;
}

// a tile, a card or a row: what a sheet grows out of, rather than the small button inside it that took the tap
const isTile = (el: Element): boolean =>
  /-(tile|card|row)$/.test(el.localName) || /(^|\s)(tile|card)(\s|$)/.test(el.className.toString());

/** The tile or card that holds `el`, through shadow roots; the element itself when none does (a header button). */
export function tileOf(el: Element): Element {
  let at: Element | null = el;
  while (at) {
    if (isTile(at)) return at;
    at = at.parentElement ?? (at.getRootNode() as ShadowRoot).host ?? null;
  }
  return el;
}

/** An element's box and its top-left corner's radius, as a sheet's origin; it can be measured again at close, and is gone when the element is. */
export function measure(el: Element): SheetOrigin {
  const rect = el.getBoundingClientRect();
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    radius: Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
    remeasure: () => (el.isConnected ? measure(el) : undefined),
  };
}

// the focused element, through every shadow root down to the element itself: a tile of an element has focus two roots down
function deepActiveElement(root: ShadowRoot): HTMLElement | null {
  let el = root.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

export class SheetMediator implements SheetHost, ReactiveController {
  private current: SheetId | null = null; // the sheet over the page
  private currentDetail: unknown; // what it was asked to show
  private lastFocus: HTMLElement | null = null;
  private readonly popups: Popup[] = [];

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly options: SheetMediatorOptions,
  ) {
    host.addController(this);
  }

  // Escape is caught on the window: a redraw can drop focus out of the shell's root, so the root would miss the key
  hostConnected(): void {
    window.addEventListener('keydown', this.onKey);
    // capture, on the shell's root: the tap and the focus are seen whatever the element below does with them
    const root = this.options.root();
    root.addEventListener('pointerdown', this.onPointer, true);
    root.addEventListener('focusin', this.onFocusIn, true);
  }

  hostDisconnected(): void {
    window.removeEventListener('keydown', this.onKey);
    const root = this.options.root();
    root.removeEventListener('pointerdown', this.onPointer, true);
    root.removeEventListener('focusin', this.onFocusIn, true);
  }

  // the last tap's tile, and when focus last moved: whichever is later is what a sheet that opens now grew out of
  private tap: Touched | null = null;
  private focusedAt = 0;

  private readonly onPointer = (e: Event): void => {
    const target = e.composedPath()[0];
    this.tap = target instanceof Element ? {el: tileOf(target), at: e.timeStamp} : null;
  };

  private readonly onFocusIn = (e: Event): void => {
    this.focusedAt = e.timeStamp;
  };

  get shown(): SheetId | null {
    return this.current;
  }

  isOpen(id: SheetId): boolean {
    return this.current === id;
  }

  detail(id: SheetId): unknown {
    return this.current === id ? this.currentDetail : undefined;
  }

  open(id: SheetId, detail?: unknown): void {
    // an element's detail sheet is its pane's: a tablet shows it inline in the pane, a phone (or a room view) over the screen, whatever tab is shown
    const owner = this.options.paneOf(id);
    if (owner && !this.options.overScreen()) {
      this.options.setTab(owner);
      return;
    }
    this.closeCurrent();
    this.lastFocus = deepActiveElement(this.options.root());
    const focus = this.lastFocus ? {el: tileOf(this.lastFocus), at: this.focusedAt} : null;
    // the document's clock, the one an event's `timeStamp` is on (a test that fakes `performance.now` leaves it be)
    const tap = this.options.editing?.() ? null : this.tap;
    const from = originElement(focus, tap, Number(document.timeline.currentTime ?? performance.now()));
    this.options.onOrigin(from ? measure(from) : undefined);
    this.current = id;
    this.currentDetail = detail;
    this.host.requestUpdate(); // an element's `open` follows `isOpen` in its owner's template
  }

  close(id?: SheetId): void {
    if (id !== undefined && this.current !== id) return;
    this.closeCurrent();
  }

  /** The phone's shape changed: the sheet over the page closes. */
  compactChanged(): void {
    this.closeCurrent();
  }

  registerPopup(popup: Popup): () => void {
    this.popups.push(popup);
    return () => {
      const at = this.popups.indexOf(popup);
      if (at >= 0) this.popups.splice(at, 1);
    };
  }

  /** The sheet is gone from the page (the frame started over): it is no longer open, and focus goes nowhere. */
  forget(id: SheetId): void {
    if (this.current !== id) return;
    this.current = null;
    this.lastFocus = null;
    this.host.requestUpdate();
  }

  // Escape closes one thing: the open sheet, else the first popup that is open
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    // a sheet that asks first opens its own dialog: the key's default (the browser's close request) must not cancel that dialog as it opens
    if (this.current !== null && this.options.holdsEscape?.(this.current)) return e.preventDefault();
    if (this.current !== null) this.close();
    else this.popups.find(p => p.isOpen())?.close();
  };

  private closeCurrent(): void {
    const id = this.current;
    if (id === null) return;
    this.current = null;
    this.host.requestUpdate();
    this.lastFocus?.focus?.();
    this.options.onClose?.(id);
  }
}
