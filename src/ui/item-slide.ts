// ItemSlide: the short slide of an arranged page's items from where they stood to where the grid puts them, after an action that reflows it (a resize, a move from the menu).
// Pattern: FLIP (First, Last, Invert, Play; Lewis, "FLIP Your Animations") over the Web Animations API: `remember` takes the places before the action, `play` runs after the next draw and slides each item that stands
// elsewhere or at another size, measured in the grid's own pixels (`offsetLeft` and friends), which a wobble or a lift does not move. The owner (the Lights pane; Home does the same inline) hands the items and the controls.
// Must not: decide what moves, save anything, touch an item that is not in the list it is handed, or slide under Reduce Motion (the grid just reflows).

/** An item's box in the grid, in pixels. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The overlay of controls, which steps aside while the items slide. */
export interface Slidable {
  sliding: boolean;
}

export interface ItemSlideOptions {
  /** The items drawn now, each carrying its key in `data-key`. */
  items: () => HTMLElement[];
  /** The page's `<hp-item-controls>`, if it has one. */
  controls: () => Slidable | null;
}

/** A reflow slides each item for this long; the slide waits at most as long again for the layout to change. */
const FLIP_MS = 240;
const FLIP_WAIT_MS = 1_000;

const boxOf = (el: HTMLElement): Box => ({x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight});

export class ItemSlide {
  private from: {boxes: Map<string, Box>; until: number} | null = null;

  constructor(private readonly options: ItemSlideOptions) {}

  /** The items' places before an action that reflows the grid, for the slide that follows the next draw. */
  remember(): void {
    const boxes = new Map<string, Box>();
    for (const el of this.options.items()) boxes.set(el.dataset.key!, boxOf(el));
    this.from = {boxes, until: Date.now() + FLIP_WAIT_MS};
  }

  /**
   * After a draw: each item that stands elsewhere, or at another size, slides from where it was. The layout may change on a later draw than the action's, so the places are kept until something moved or a second has
   * passed. The controls are gone while the items slide.
   */
  play(): void {
    const from = this.from;
    if (!from) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || Date.now() > from.until) {
      this.from = null;
      return;
    }
    const slides: Animation[] = [];
    for (const el of this.options.items()) {
      const before = from.boxes.get(el.dataset.key!);
      if (!before) continue;
      const now = boxOf(el);
      const dx = before.x - now.x;
      const dy = before.y - now.y;
      const sx = before.w / now.w;
      const sy = before.h / now.h;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      slides.push(
        el.animate(
          [
            {transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`},
            {transformOrigin: '0 0', transform: 'none'},
          ],
          {duration: FLIP_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'},
        ),
      );
    }
    if (slides.length === 0) return;
    this.from = null;
    const controls = this.options.controls();
    if (!controls) return;
    controls.sliding = true;
    void Promise.allSettled(slides.map(slide => slide.finished)).then(() => {
      controls.sliding = false;
    });
  }
}
