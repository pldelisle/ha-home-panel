// A reactive controller that keeps a segmented control's one raised thumb over the chosen option, and slides it when the choice changes.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) over one ResizeObserver; the thumb is one absolutely positioned element per group whose `translate`, `width` and
// `height` come from the chosen option's `offsetLeft`, `offsetTop`, `offsetWidth` and `offsetHeight`, so it follows a group that wraps, resizes or waits for a font (spec 43, Controls 3).
// Must not: choose an option (its owner holds the value), draw the thumb (the stylesheet does, and the transition with it), slide on the first paint or on a resize (the thumb is placed there,
// not slid in; a placement while a slide runs retargets it), or observe, measure or schedule a frame while the host is out of the tree.
import type {ReactiveController, ReactiveControllerHost} from 'lit';

/** What the controller reads from the host's tree: the group the options sit in, the thumb, and the option that is chosen now (none when the value names no option). */
export interface ThumbParts {
  group: HTMLElement;
  thumb: HTMLElement;
  chosen: HTMLElement | null;
}

export class SlidingThumb implements ReactiveController {
  private observer: ResizeObserver | undefined;
  private watched: readonly Element[] = [];
  private last: HTMLElement | null = null;
  private frame = 0;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly find: () => ThumbParts | null,
  ) {
    host.addController(this);
  }

  // back in a tree (a group that moved): observe again and place the thumb where the option is now; the observer reports its first sizes on its own
  hostConnected(): void {
    const parts = this.find();
    if (!parts) return;
    this.watch(parts);
    this.last = parts.chosen;
    this.place(parts, false);
  }

  hostDisconnected(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.watched = [];
    this.last = null;
    cancelAnimationFrame(this.frame);
  }

  // after each render: a new chosen option (one that was there before) is slid to; anything else is a placement
  hostUpdated(): void {
    // a property set on a host that is out of the tree still renders: nothing is laid out to read, and nothing is observed or scheduled until it is back
    if (!this.host.isConnected) return;
    const parts = this.find();
    if (!parts) return;
    this.watch(parts);
    const slide = this.last !== null && parts.chosen !== null && parts.chosen !== this.last;
    this.last = parts.chosen;
    this.place(parts, slide);
    // a parent that is still drawing its own part of this frame can leave the group a different size by the time it has painted, in one frame, which the observer never sees:
    // read the boxes once more when the frame comes (a slide goes on to the corrected place, a placement is redone)
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const again = this.find();
      if (again) this.place(again, slide);
    });
  }

  // the group and every option: a font that loads changes the words' widths without changing the group's
  private watch({group}: ThumbParts): void {
    const targets = [group, ...group.querySelectorAll('button')];
    if (targets.length === this.watched.length && targets.every((t, i) => t === this.watched[i])) return;
    this.observer ??= new ResizeObserver(() => {
      const parts = this.find();
      if (parts) this.place(parts, false);
    });
    this.observer.disconnect();
    for (const target of targets) this.observer.observe(target);
    this.watched = targets;
  }

  private place({thumb, chosen}: ThumbParts, newChoice: boolean): void {
    if (!chosen || chosen.offsetWidth === 0) {
      thumb.style.opacity = '0';
      return;
    }
    // a placement while a slide still runs retargets the slide instead: a choice that reflows the group (Air's Manual brings its speed beside the modes), a word that
    // turns semibold, or the owner drawing again mid-slide would otherwise cut it off and the thumb would jump
    const slide = newChoice || thumb.getAnimations().length > 0;
    // placed, not slid: the transition is off for this write and back on after it has been laid out
    if (!slide) thumb.style.transition = 'none';
    thumb.style.opacity = '';
    thumb.style.translate = `${chosen.offsetLeft}px ${chosen.offsetTop}px`;
    thumb.style.width = `${chosen.offsetWidth}px`;
    thumb.style.height = `${chosen.offsetHeight}px`;
    if (!slide) {
      void thumb.offsetWidth;
      thumb.style.transition = '';
    }
  }
}
