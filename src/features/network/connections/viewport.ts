// The pan and zoom of the connection map on a tablet (spec 54, ticket 3): where the drawing sits in its box, as a scale and an offset, and the steps that change it.
// Pattern: pure geometry over a value (a view transform: Foley and van Dam's window-to-viewport mapping, kept to a scale and a translation); the element holds the value and applies it, the steps return a new one.
// Source: the interaction of any map: a pinch or the wheel zooms about the point under the finger, a drag pans, "fit" shows the whole drawing, a search centres its first match.
// Must not: import Lit or the DOM, read the clock or the pointer, or draw.

/** The drawing's scale and where its origin is, in the box's own pixels: a point `p` of the drawing is at `(x + p.x * k, y + p.y * k)`. */
export interface Viewport {
  k: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The most a person can zoom in, and the least (a drawing that does not fit at that scale is shown whole by `fitView`, which may go below it). */
export const K_MAX = 2.5;
export const K_MIN = 0.4;

/** The room kept round a drawing that is fitted, in pixels. */
const PAD = 8;

/** The whole drawing in the box, at its own size when it fits and smaller when it does not, centred. */
export function fitView(content: Size, box: Size): Viewport {
  if (!content.width || !content.height || !box.width || !box.height) return {k: 1, x: 0, y: 0};
  const k = Math.min(1, (box.width - 2 * PAD) / content.width, (box.height - 2 * PAD) / content.height);
  return {k, x: (box.width - content.width * k) / 2, y: Math.max(PAD, (box.height - content.height * k) / 2)};
}

/** The scale a step may reach at least: the fitted scale when the drawing needs a smaller one than `K_MIN`. */
const floor = (content: Size, box: Size): number => Math.min(K_MIN, fitView(content, box).k);

/** The view after a zoom by `factor` about the point `(px, py)` of the box: that point stays where it is. The scale stays between the floor and `K_MAX`. */
export function zoomAt(view: Viewport, factor: number, at: {x: number; y: number}, content: Size, box: Size): Viewport {
  const k = Math.min(K_MAX, Math.max(floor(content, box), view.k * factor));
  const ratio = k / view.k;
  return {k, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio};
}

/** The view after a drag of `(dx, dy)` pixels. */
export const panBy = (view: Viewport, dx: number, dy: number): Viewport => ({...view, x: view.x + dx, y: view.y + dy});

/** The view that puts the point `p` of the drawing at the middle of the box, at the same scale. */
export const centreOn = (view: Viewport, p: {x: number; y: number}, box: Size): Viewport => ({
  ...view,
  x: box.width / 2 - p.x * view.k,
  y: box.height / 2 - p.y * view.k,
});

/** Whether two views are the same one, to the pixel (a redraw is spared when nothing moved). */
export const sameView = (a: Viewport, b: Viewport): boolean =>
  Math.abs(a.k - b.k) < 1e-6 && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
