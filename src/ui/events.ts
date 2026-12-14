// The events an element sends up: a request to open a sheet, a change to one option of the saved config (`config-edit`), to close one, a tab or a room view to show, a message for the toast, `hp-empty`, an element with nothing to show, `bar-change`, a card that read what its page's bar says, `alert-change`, a tab's alert that reads more than the states, and `ask-about`, a sensor to open the Ask sheet on (spec 36).
// Pattern: events up, properties down (Lit docs, Events): an element never imports the shell, it dispatches one of these
// from itself, and the shell, listening on its root, calls the sheet host or draws the toast; whoever composed the element hears `hp-empty` (the idle screen, since #276).
// Must not: carry state the shell has to hand back, or be dispatched with `composed: false`: they cross shadow roots.
import type {Size} from '../core/layout.ts';
import type {FeatureKey} from './feature.ts';
import type {ToastActionOffer} from './toast-schedule.ts';

export interface SheetRequestDetail {
  /** `<owner>.<name>` for an element's sheet (`lights.room`), the element's id for a legacy one (none is left since #262) */
  id: string;
  /** what the sheet is asked to show, which the element and the sheet agree on */
  detail: unknown;
}

/** An element asks for a sheet to open: the shell's host closes the one open and opens this. */
export class SheetRequestEvent extends CustomEvent<SheetRequestDetail> {
  constructor(id: string, detail?: unknown) {
    super('sheet-request', {bubbles: true, composed: true, detail: {id, detail}});
  }
}

/** The kinds a catalog entry has, as Ask about names one: a sensor that is both a power and a meter (the car's charger) is asked about as the one the surface shows. */
export type AskAboutKind = 'binary' | 'measure' | 'meter';

/** The ranges a surface shows, as Ask about passes one: the opening comparison is over the matching period. */
export type AskAboutRange = 'day' | 'week' | 'month' | 'year';

/** What a surface asks about (spec 36, "How a feature asks"): an entity, the name it shows, and optionally a kind and the range it shows. */
export interface AskAboutDetail {
  entity: string;
  name: string;
  kind?: AskAboutKind;
  range?: AskAboutRange;
}

/** An element asks the shell to open the Ask sheet on a sensor (spec 36, ADR 0057): the shell opens it through the sheet host, with the detail as its scope. */
export class AskAboutEvent extends CustomEvent<AskAboutDetail> {
  constructor(detail: AskAboutDetail) {
    super('ask-about', {bubbles: true, composed: true, detail});
  }
}

/** An element's sheet is to close: its Close button, its backdrop or its swipe. The host closes it only if it is the sheet open. */
export class SheetDismissEvent extends CustomEvent<{id: string}> {
  constructor(id: string) {
    super('sheet-dismiss', {bubbles: true, composed: true, detail: {id}});
  }
}

/**
 * The door view's Hide (spec 32): the Home card asks the shell to end the door view, which its controller holds; the shell's frame hears it, as it hears a
 * sheet's dismissal, and nothing else ends a view by event.
 */
export class DoorViewDismissEvent extends CustomEvent<null> {
  constructor() {
    super('door-view-dismiss', {bubbles: true, composed: true, detail: null});
  }
}

/** What to show: a section, a room view by its area (ADR 0039) or a custom page by its id (spec 40); a request names one and never more. */
export type TabSelectDetail = {key: FeatureKey} | {room: string} | {page: string};

/**
 * An element asks the shell for a tab: a tile of the More page, the Home card's header. The shell's frame hears it from anywhere inside
 * it (ADR 0026), shows the tab (the More page gives way to it).
 */
export class TabSelectEvent extends CustomEvent<TabSelectDetail> {
  constructor(target: FeatureKey | {room: string} | {page: string}) {
    super('tab-select', {bubbles: true, composed: true, detail: typeof target === 'string' ? {key: target} : target});
  }
}

export interface ToastDetail {
  message: string;
  /** stays until it is tapped, where a plain one goes after a few seconds */
  sticky: boolean;
  /** a button on the toast (Undo): its label, already in the panel's language, and what a tap runs */
  action?: ToastActionOffer;
}

/** An element has a short message for the household, with a button on it when it offers `action`. */
export class ToastEvent extends CustomEvent<ToastDetail> {
  constructor(message: string, sticky = false, action?: ToastActionOffer) {
    super('toast', {bubbles: true, composed: true, detail: {message, sticky, ...(action && {action})}});
  }
}

export interface EmptyDetail {
  /** the element has nothing to show, and its container hides */
  empty: boolean;
}

/**
 * An element has nothing to show, or something again: its container toggles its `hidden`, as the legacy panel did when it drew the
 * markup. The Home pane hears it from the stack and the scenes row (#268), and the idle screen from its stack (#276).
 */
export class EmptyEvent extends CustomEvent<EmptyDetail> {
  constructor(empty: boolean) {
    super('hp-empty', {bubbles: true, composed: true, detail: {empty}});
  }
}

/**
 * A card read something its page's header bar says (the runs Automations' bar counts, the next one it names), and it has just changed: the dashboard pane draws the bar again. A dashboard whose bar reads only
 * entities needs none: the pane is told of those (`Dashboard.ids`).
 */
export class BarChangeEvent extends CustomEvent<null> {
  constructor() {
    super('bar-change', {bubbles: true, composed: true, detail: null});
  }
}

/**
 * Something a tab's `alert` reads outside the house's states has just changed (the Review's "new" dot, once the tab is opened): the shell asks the descriptors' alerts again. An alert that reads only
 * entities needs none: the shell asks on every change of state.
 */
export class AlertChangeEvent extends CustomEvent<null> {
  constructor() {
    super('alert-change', {bubbles: true, composed: true, detail: null});
  }
}

/** What an item's controls ask for: a size (the handle's tap, or one chosen in the menu), a move one place, or its removal. */
export type ItemAction = 'resize' | 'earlier' | 'later' | 'remove';

/** A press on an item's controls: `resize` carries the size chosen in the menu, and none for a tap on the handle (the next one). */
export class ItemControlEvent extends CustomEvent<{key: string; action: ItemAction; size?: Size}> {
  constructor(key: string, action: ItemAction, size?: Size) {
    super('item-control', {bubbles: true, composed: true, detail: {key, action, size}});
  }
}

/** A change to one option of the saved config an admin makes outside House settings (spec 56: naming a border router): the option's place (`network.thread.names.3a1f...`) and its value. */
export interface ConfigEditDetail {
  path: string;
  value: unknown;
}

/**
 * An element asks the shell to write one option of the saved config, as House settings does (ADR 0079: written as it is made, the key read first so a change made elsewhere is not written over). The shell checks nothing but the write itself:
 * Home Assistant refuses it for a person who is not an admin, and an element offers the control to admins only.
 */
export class ConfigEditEvent extends CustomEvent<ConfigEditDetail> {
  constructor(path: string, value: unknown) {
    super('config-edit', {bubbles: true, composed: true, detail: {path, value}});
  }
}

declare global {
  interface HTMLElementEventMap {
    'config-edit': ConfigEditEvent;
    'item-control': ItemControlEvent;
    'sheet-request': SheetRequestEvent;
    'sheet-dismiss': SheetDismissEvent;
    'door-view-dismiss': DoorViewDismissEvent;
    'tab-select': TabSelectEvent;
    toast: ToastEvent;
    'hp-empty': EmptyEvent;
    'bar-change': BarChangeEvent;
    'alert-change': AlertChangeEvent;
    'ask-about': AskAboutEvent;
  }
}
