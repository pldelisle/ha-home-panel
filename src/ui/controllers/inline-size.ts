// A reactive controller for the inline size of its host: `atLeast` is whether the host is wide, from `enterPx` and until it is narrower than `leavePx`, and the host updates when the answer changes.
// The two are apart so that a width that hovers at the line does not flip the answer back and forth. The shell may name a room the page gives up on the left (the side dock's, `isAtLeast(inset)`):
// the answer is then about the pane, which is what is left of the host's width, and the hysteresis holds for it.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) over a `FrameResizeObserver` (a ResizeObserver that tells in the next frame, never in the delivery: #988; MDN), in the form of `MediaQueryController` beside it, but measuring the element, not the window:
// Home Assistant's sidebar takes room from the panel without the window moving, and a media query would not hear of it.
// Must not: observe anything but its host, tell the host of a width that changes without the answer changing, or touch the host's DOM.
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {FrameResizeObserver} from './frame-resize.ts';

export class InlineSizeController implements ReactiveController {
  private observer: FrameResizeObserver | undefined;
  private matched = false;
  // no answer has been given since the host connected: the first one is the entering line's, not the leaving one's, with the room the caller gives up
  private decided = false;
  private width = 0;
  private inset = 0;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly enterPx: number,
    private readonly leavePx: number = enterPx,
  ) {
    host.addController(this);
  }

  /** Whether the host is wide: at least `enterPx` since it was narrow, and not yet under `leavePx` since; false before the host is connected. */
  get atLeast(): boolean {
    return this.isAtLeast(this.inset);
  }

  /** Whether the pane is wide when `inset` pixels of the host's width are taken by something beside it, at the width last measured; the room is kept for the next resize. Tells nobody: the caller is drawing. */
  isAtLeast(inset: number): boolean {
    this.inset = inset;
    this.matched = this.decide();
    this.decided = true;
    return this.matched;
  }

  private decide(): boolean {
    const room = this.width - this.inset;
    return this.decided && this.matched ? room >= this.leavePx : room >= this.enterPx;
  }

  private readonly onResize = (entries: ResizeObserverEntry[]): void => {
    const entry = entries[entries.length - 1];
    if (entry) this.update(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
  };

  private update(width: number): void {
    this.width = width;
    if (!this.decided) return; // nothing was asked yet: the first `isAtLeast` answers, with the room it gives up
    const next = this.decide();
    if (next === this.matched) return;
    this.matched = next;
    this.host.requestUpdate();
  }

  hostConnected(): void {
    // measured at once, so the first draw is right; the observer then tells of every later change
    this.width = this.host.getBoundingClientRect().width;
    this.matched = false;
    this.decided = false;
    if (typeof ResizeObserver === 'undefined') return;
    this.observer = new FrameResizeObserver(this.onResize);
    this.observer.observe(this.host);
  }

  hostDisconnected(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }
}
