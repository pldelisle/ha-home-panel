// A helper that keeps keyboard focus inside a modal sheet while it is open, and gives it back to what opened the sheet when it closes.
// Pattern: the modal dialog of the WAI-ARIA Authoring Practices ("Dialog (Modal)": Tab and Shift+Tab wrap inside, nothing behind is reachable, focus returns to the opener), done with the HTML Living Standard's `inert`
// on what is behind (every sibling of the sheet's ancestors, through the shadow roots, so one sheet that sits deep in an element's tree still covers the whole panel), and a Lit reactive controller (Lit docs, Reactive Controllers)
// that the sheet composes. A sheet with the platform's `<dialog>` (ADR 0036) has all of this from the browser and does not use it.
// It goes no higher than the panel's own frame, the element that says `data-modal-scope` (the panel runs inside Home Assistant's page, whose sidebar and other nodes are never its to touch), and leaves out what says
// `data-modal-keep`: the toast and its action, the live region, the idle overlay and the menus and dialogs a sheet opens over itself, which the panel draws beside the sheet, not in it.
// Must not: decide that the sheet is open (its owner says so, by `active`), close the sheet, listen for Escape (the sheet host does, ADR 0021), or touch a node that is not behind the sheet: the sheet's own tree is never made inert,
// nor anything outside the scope (a sheet with no scope above it holds only the keyboard's wrap).
import type {ReactiveController, ReactiveControllerHost} from 'lit';

/** What a sheet tells the controller. */
export interface FocusContainmentOptions {
  /** Whether the sheet is a modal on screen now (open, not inline, not leaving). Read at every update of the host. */
  active: () => boolean;
}

// the attribute of the panel's frame, the highest node whose children a sheet may make inert
const MODAL_SCOPE = 'data-modal-scope';
// the attribute of a node behind a sheet that stays live: the toast, the live region, the idle overlay, the menus and dialogs a sheet opens
const MODAL_KEEP = 'data-modal-keep';

// the sheets that hold the page now, for `sheetsDrawn`
const holders = new Set<ReactiveControllerHost & HTMLElement>();

// Several sheets can hold the same node (a sheet opens while the one before it is still leaving): the node is made inert once, and restored to what it was by the last one to let go.
const held = new Map<Element, {count: number; wasInert: boolean}>();

function acquire(el: Element): void {
  const entry = held.get(el);
  if (entry) {
    entry.count++;
    return;
  }
  held.set(el, {count: 1, wasInert: el.hasAttribute('inert')});
  el.setAttribute('inert', '');
}

function release(el: Element): void {
  const entry = held.get(el);
  if (!entry) return;
  if (--entry.count > 0) return;
  held.delete(el);
  if (!entry.wasInert) el.removeAttribute('inert');
}

/** The element's parent in the composed tree: the slot it is assigned to, else its parent or the host of its shadow root; null at the top. */
function composedParent(el: Element): Element | null {
  if (el.assignedSlot) return el.assignedSlot;
  const parent = el.parentNode;
  if (parent instanceof ShadowRoot) return parent.host;
  return parent instanceof Element ? parent : null;
}

/**
 * What is behind `host`: every sibling of it and of each of its ancestors, in the composed tree, up to the children of the scope (the nearest ancestor that says `data-modal-scope`), with the nodes whose
 * children were read, which a sibling added later is seen through. A sibling that says `data-modal-keep` is left out. With no scope above it, nothing is behind: no node outside the panel is touched.
 */
export function behind(host: Element): {siblings: Set<Element>; parents: Set<Node>} {
  const siblings = new Set<Element>();
  const parents = new Set<Node>();
  for (let el: Element | null = host; el; el = composedParent(el)) {
    const parent = el.parentNode;
    if (!parent) break;
    parents.add(parent);
    for (const sibling of Array.from(parent.children))
      if (sibling !== el && !sibling.hasAttribute(MODAL_KEEP)) siblings.add(sibling);
    if (parent instanceof Element && parent.hasAttribute(MODAL_SCOPE)) return {siblings, parents};
  }
  return {siblings: new Set(), parents: new Set()};
}

/** The focused element, through every shadow root down to the element itself. */
export function deepActive(root: Document | ShadowRoot = document): HTMLElement | null {
  let el = root.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/** Whether `node` is `ancestor` or below it, in the composed tree (through slots and shadow roots). */
function within(ancestor: Node, node: Node | null): boolean {
  for (
    let at: Node | null = node;
    at;
    at = (at as Element).assignedSlot ?? at.parentNode ?? (at as ShadowRoot).host ?? null
  )
    if (at === ancestor) return true;
  return false;
}

const FOCUSABLE =
  'a[href],area[href],button,input:not([type="hidden"]),select,textarea,summary,[tabindex],[contenteditable]';

function isTabStop(el: HTMLElement): boolean {
  if (!el.matches(FOCUSABLE)) return false;
  if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled) return false;
  // no box (`display: none`, a closed `<details>`) is not a stop; the old name of the option is the one an older browser knows
  return el.checkVisibility?.({visibilityProperty: true, checkVisibilityCSS: true}) ?? true;
}

/** What Tab reaches inside `root`, in order, through slots and shadow roots (a positive `tabindex` is read as 0: no sheet uses one). */
export function tabStops(root: Node, out: HTMLElement[] = []): HTMLElement[] {
  if (root instanceof HTMLElement) {
    if (root.inert) return out;
    if (isTabStop(root)) out.push(root);
  }
  if (root instanceof HTMLSlotElement) {
    for (const node of root.assignedNodes({flatten: true})) tabStops(node, out);
    return out;
  }
  const inner = root instanceof Element && root.shadowRoot ? root.shadowRoot : root;
  for (const child of Array.from(inner.childNodes)) tabStops(child, out);
  return out;
}

/**
 * Resolves once every sheet that holds the page now has drawn what its owners last gave it (each element along its way down, outermost first, as a Lit element's update asks the next one's):
 * a sheet that was just closed has then let the page go. A focus meant for the page behind a sheet that closes waits for this, or it lands on an inert element and goes nowhere.
 */
export async function sheetsDrawn(): Promise<void> {
  for (const host of [...holders]) {
    const chain: Element[] = [];
    for (let el: Element | null = host; el; el = composedParent(el)) chain.unshift(el);
    for (const el of chain) if ('updateComplete' in el) await (el as unknown as ReactiveControllerHost).updateComplete;
  }
}

export class FocusContainment implements ReactiveController {
  private holding = new Set<Element>();
  private opener: HTMLElement | null = null;
  private readonly observer = new MutationObserver(() => this.cover());
  private on = false;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly options: FocusContainmentOptions,
  ) {
    host.addController(this);
  }

  // before the host draws: the focus is still where the opener left it, and the sheet's own focus (its Close, its field) has not been taken yet
  hostUpdate(): void {
    const active = this.options.active() && this.host.isConnected;
    if (active && !this.on) this.hold();
    else if (!active && this.on) this.letGo();
  }

  // a sheet moved while open (its pane drawn again) is held again where it is now
  hostConnected(): void {
    if (!this.on && this.options.active()) this.hold();
  }

  hostDisconnected(): void {
    if (this.on) this.letGo();
  }

  /** The sheet's Tab handler, on its panel: from the last stop Tab goes to the first, from the first Shift+Tab to the last. Every other press is the browser's, and what is behind cannot be reached. */
  readonly onKeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'Tab' || e.defaultPrevented || !this.on) return;
    const panel = e.currentTarget as Element | null;
    const stops = panel ? tabStops(panel) : [];
    const edge = stops[e.shiftKey ? 0 : stops.length - 1];
    if (stops.length > 0 && deepActive() !== edge) return;
    e.preventDefault();
    stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
  };

  private hold(): void {
    this.on = true;
    holders.add(this.host);
    const focused = deepActive();
    this.opener = focused && focused !== document.body && !within(this.host, focused) ? focused : null;
    this.cover();
  }

  // what is behind, now: run again whenever a node comes or goes along the way (a tile added by a state change while the sheet is open is no way round it)
  private cover(): void {
    const {siblings, parents} = behind(this.host);
    for (const el of this.holding) if (!siblings.has(el)) release(el);
    for (const el of siblings) if (!this.holding.has(el)) acquire(el);
    this.holding = siblings;
    this.observer.disconnect();
    for (const parent of parents) this.observer.observe(parent, {childList: true});
  }

  private letGo(): void {
    this.on = false;
    holders.delete(this.host);
    this.observer.disconnect();
    for (const el of this.holding) release(el);
    this.holding.clear();
    const {opener} = this;
    this.opener = null;
    // the sheet host asks for the opener's focus at once, while it is still behind the sheet and cannot take it: this is the one that works. Focus that moved on (to a sheet that opens next, to a field) is left where it is.
    const focused = deepActive();
    if (opener?.isConnected && (!focused || focused === document.body || within(this.host, focused))) opener.focus();
  }
}
