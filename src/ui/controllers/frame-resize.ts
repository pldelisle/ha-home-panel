// A ResizeObserver whose callback runs in the next animation frame, once, with the entries of every delivery since the last frame.
// Pattern: the HTML Standard's "update the rendering" order (animation frame callbacks run before the resize observation step) used as the way out of the "ResizeObserver loop completed with undelivered
// notifications" event (#988): a callback that writes in the delivery changes the size of an element another observer, or the same one, is still to be told of in the same frame, and the browser defers
// that to the next frame and raises the event. Written from a frame callback, the change is laid out and observed in the same frame's own resize step, as any other.
// Must not: call the callback in the delivery of the observer, call it after `disconnect`, or keep a frame scheduled once there is nothing to tell.
export class FrameResizeObserver {
  private readonly observer: ResizeObserver;
  private frame = 0;
  private pending: ResizeObserverEntry[] = [];

  constructor(private readonly callback: (entries: ResizeObserverEntry[]) => void) {
    this.observer = new ResizeObserver(entries => {
      this.pending.push(...entries);
      if (this.frame === 0) this.frame = requestAnimationFrame(this.deliver);
    });
  }

  observe(target: Element, options?: ResizeObserverOptions): void {
    this.observer.observe(target, options);
  }

  unobserve(target: Element): void {
    this.observer.unobserve(target);
  }

  /** Stops observing and drops what was to be told in the next frame. */
  disconnect(): void {
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.pending = [];
  }

  private readonly deliver = (): void => {
    const entries = this.pending;
    this.frame = 0;
    this.pending = [];
    this.callback(entries);
  };
}
