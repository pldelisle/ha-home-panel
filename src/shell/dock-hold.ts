// `DockHold`: a dock button's hold (spec 50, ADR 0071): half a second with a finger or a mouse button, a right click, or the menu key or Shift+F10 on a button whose page has dock actions.
// Pattern: composition over the kit's `PressHold` (spec 40) inside a Lit reactive controller, as `AskAboutPress` (ask-about-press.ts) is, at that one's 500 ms; the shell binds its handlers on the tablist
// outside edit mode and says, through `actionsOf`, what a button's page offers. It records the button at the press, since the event's path is empty once the timer fires.
// Must not: open a menu itself (the shell's `onHold` does), read a feature, draw, or prevent any event on a button that has no actions.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {isMenuKey} from '../ui/controllers/ask-about-press.ts';
import {PressHold} from '../ui/controllers/press-hold.ts';
import type {DockAction} from '../ui/feature.ts';
import {haptic} from '../ui/haptics.ts';

/** How long a press lasts before it opens the menu: Ask about's length, as a dock button has no 800 ms meaning (edit mode's hold is on the page). */
export const DOCK_HOLD_MS = 500;

export interface DockHoldOptions {
  /** The dock actions of the page a button (by its `data-tab`) opens: empty for a page that offers none. */
  actionsOf(key: string): readonly DockAction[];
  /** Whether a hold may start now: not editing, the panel active, no sheet open, the screen not look-only. */
  allowed(): boolean;
  /** A hold completed on `button`, which has these actions: the shell opens the menu there. */
  onHold(button: HTMLElement, actions: readonly DockAction[]): void;
}

/** The dock button an event is on, from its path (the path is read when the event is sent: it is empty later). */
const buttonOf = (e: Event): HTMLElement | null =>
  e.composedPath().find((n): n is HTMLElement => n instanceof HTMLElement && n.matches('.rtab[data-tab]')) ?? null;

export class DockHold implements ReactiveController {
  private readonly hold: PressHold;
  private button: HTMLElement | null = null;
  private actions: readonly DockAction[] = [];
  /** Whether the hold in progress began with a pointer (a hold of the finger or of the mouse gets a haptic; a right click or a key does not). */
  private byPointer = false;

  constructor(
    host: ReactiveControllerHost,
    private readonly options: DockHoldOptions,
  ) {
    this.hold = new PressHold(host, {
      ms: DOCK_HOLD_MS,
      enabled: () => this.options.allowed() && this.actions.length > 0,
      onHold: () => this.fire(),
    });
    host.addController(this);
  }

  hostDisconnected(): void {
    this.button = null;
    this.actions = [];
  }

  private record(e: Event): void {
    this.button = buttonOf(e);
    this.actions = this.button ? this.options.actionsOf(this.button.dataset.tab as string) : [];
  }

  private fire(): void {
    // the hold fires only when `enabled` found a button with actions
    if (this.byPointer) haptic('medium');
    this.options.onHold(this.button as HTMLElement, this.actions);
  }

  readonly onPointerDown = (e: PointerEvent): void => {
    this.record(e);
    // a mouse's right button is a right click, which gets no haptic
    this.byPointer = e.pointerType !== 'mouse' || e.button === 0;
    this.hold.onPointerDown(e);
  };

  /** Whether a button has dock actions now: the shell says so on the button (`aria-haspopup`). */
  hasActions(key: string): boolean {
    return this.options.actionsOf(key).length > 0;
  }

  readonly onPointerMove = (e: PointerEvent): void => this.hold.onPointerMove(e);

  /** Also for `pointercancel`. */
  readonly onPointerUp = (e: PointerEvent): void => this.hold.onPointerUp(e);

  /** A right click opens the menu at once; a touch's own long-press menu is kept away while a hold may start. A button with no actions keeps the browser's own. */
  readonly onContextMenu = (e: MouseEvent): void => {
    this.record(e);
    this.hold.onContextMenu(e);
  };

  /** The menu key and Shift+F10 on a focused button with actions open its menu at once; true when it did. */
  readonly onKeyDown = (e: KeyboardEvent): boolean => {
    if (!isMenuKey(e)) return false;
    this.record(e);
    if (!this.options.allowed() || this.actions.length === 0) return false;
    this.byPointer = false;
    this.hold.onKeyDown(e);
    return true;
  };

  /** Capturing, on the tablist: the click after a completed hold goes no further, once. */
  get onClickCapture(): PressHold['onClickCapture'] {
    return this.hold.onClickCapture;
  }
}
