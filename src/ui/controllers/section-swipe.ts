// A controller that turns a sideways swipe on the panes into "the next section" or "the previous section", on a phone.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) that keeps the pointer's path outside the render, as `swipe-to-close.ts` does for the
// sheet's drag; the host binds its three handlers on the panes' container, and the pure rule (`swipe.ts`) says whether the path is a swipe.
// A swipe never starts within 20 px of the left edge (Safari's back gesture), nor on an element that takes a sideways gesture of its own (spec 40, "The wide layout and the swipe"): an element opts out with
// `data-no-swipe`, and the rule below names the kit's own (a sliding tile, a chart, a range or a text field, a sheet or a dialog), any element that keeps
// the gesture with `touch-action: none` (the dials, the colour row) and any sideways scroller that has something to scroll.
// Must not: render, move focus, decide whether the screen is a phone or whether the page is being arranged (the host says), or pick the section (it asks).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {swipeBetween, swipeMayStartAt, type Point, type SwipeDirection} from '../swipe.ts';

export interface SectionSwipeOptions {
  /** Whether a swipe may start now: the phone's shape only. */
  enabled: () => boolean;
  /** Whether the page is being arranged (edit mode, spec 40): a swipe never starts then. */
  editing: () => boolean;
  /** Called once when a pointer lifts after a swipe that started on the ground or on an item with no sideways gesture. */
  swipe: (direction: SwipeDirection) => void;
}

/** Elements that take a sideways gesture, or a text cursor, for themselves. */
const TAKES_SIDEWAYS = [
  '[data-no-swipe]',
  'hp-device-tile[slide]',
  '[role="slider"]',
  'hp-chart',
  'input',
  'textarea',
  'select',
  '[contenteditable]',
  'hp-sheet',
  'hp-dialog',
  'dialog',
  '[role="dialog"]',
  '[aria-modal="true"]',
].join(',');

/** Whether `el` is a box that scrolls sideways, and has more to show than it does. */
function scrollsSideways(el: Element, style: CSSStyleDeclaration): boolean {
  return (style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth;
}

/** Whether a press whose path (the pressed element first, the panes' container last) is `path` may begin a swipe. */
export function startsSwipe(path: readonly Element[]): boolean {
  return !path.some(el => {
    if (el.matches(TAKES_SIDEWAYS)) return true;
    const style = getComputedStyle(el);
    return style.touchAction === 'none' || scrollsSideways(el, style);
  });
}

interface Press extends Point {
  id: number;
}

export class SectionSwipe implements ReactiveController {
  private press: Press | null = null;

  constructor(
    host: ReactiveControllerHost,
    private readonly options: SectionSwipeOptions,
  ) {
    host.addController(this);
  }

  hostDisconnected(): void {
    this.press = null;
  }

  readonly onPointerDown = (e: PointerEvent): void => {
    // a second finger is a pinch or a two-handed gesture: whatever began is dropped
    if (this.press && this.press.id !== e.pointerId) {
      this.press = null;
      return;
    }
    this.press = null;
    if (!this.options.enabled() || this.options.editing() || e.button || !swipeMayStartAt(e.clientX)) return;
    const container = e.currentTarget as Element;
    const path = e.composedPath();
    const inside = path.slice(0, path.indexOf(container) + 1).filter((n): n is Element => n instanceof Element);
    if (startsSwipe(inside)) this.press = {x: e.clientX, y: e.clientY, id: e.pointerId};
  };

  readonly onPointerUp = (e: PointerEvent): void => {
    const press = this.press;
    if (!press || e.pointerId !== press.id) return;
    this.press = null;
    // the mode or the shape may have changed under the finger
    if (!this.options.enabled() || this.options.editing()) return;
    const direction = swipeBetween(press, {x: e.clientX, y: e.clientY});
    if (direction) this.options.swipe(direction);
  };

  /** The browser took the gesture (a vertical scroll, a system swipe): it was never ours. */
  readonly onPointerCancel = (): void => {
    this.press = null;
  };
}
