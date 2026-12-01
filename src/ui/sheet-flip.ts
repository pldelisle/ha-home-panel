// Where a sheet grows out of, and the keyframes that take it there: the FLIP transform from a tile's box to the sheet's, and the modal rise for a sheet with no tile.
// Pattern: FLIP (First, Last, Invert, Play; Lewis, "FLIP your animations", 2015) as pure functions of two boxes, and the Web Animations API's keyframe lists as data (MDN, Keyframe Formats),
// so a pixel is a measurement and never a rule of a stylesheet. Written for the panel's tokens (docs/design.md, "Shape and motion"); nothing in it is copied.
// Must not: touch the DOM or a global (the element measures and plays), read a token (the element passes the durations to the animation), or know which sheet is open.

/** A rectangle in viewport pixels, as `getBoundingClientRect()` gives it. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The element a sheet grew out of: its box and its top-left corner's radius, in pixels, when the sheet opened. `remeasure` asks again at close, and gives nothing when the element is gone. */
export interface SheetOrigin extends Box {
  radius: number;
  remeasure?: () => SheetOrigin | undefined;
}

/** The transform that puts the sheet's box on the origin's, for `transform-origin: top left`. */
export interface Flip {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
}

/** The modal rise: from this scale and this many pixels down; and the exit shrinks to this scale. */
export const RISE_SCALE = 0.94;
export const RISE_LIFT_PX = 8;
export const EXIT_SCALE = 0.96;
/** The content of a grown sheet is clear over the last two thirds: nothing until a third of the way. */
const CONTENT_FROM = 1 / 3;

const finite = (...n: number[]): boolean => n.every(Number.isFinite);

/** Whether a box is drawn at all, and, with a viewport, whether any of it is on the screen. */
function onScreen(box: Box, viewport?: {width: number; height: number}): boolean {
  if (!finite(box.x, box.y, box.width, box.height) || box.width <= 0 || box.height <= 0) return false;
  if (!viewport) return true;
  return box.x < viewport.width && box.y < viewport.height && box.x + box.width > 0 && box.y + box.height > 0;
}

/**
 * The transform that maps `target` (the sheet where it ends) onto `origin`; undefined when the origin is not drawn or is off the screen
 * (`viewport` given), meaning the sheet has nothing to grow out of and rises as a modal does.
 */
export function flipFrom(origin: Box, target: Box, viewport?: {width: number; height: number}): Flip | undefined {
  if (!onScreen(origin, viewport) || !onScreen(target)) return undefined;
  return {
    translateX: origin.x - target.x,
    translateY: origin.y - target.y,
    scaleX: origin.width / target.width,
    scaleY: origin.height / target.height,
  };
}

/** A flip as a CSS transform, for the keyframe. */
export function flipTransform(flip: Flip): string {
  return `translate(${flip.translateX}px, ${flip.translateY}px) scale(${flip.scaleX}, ${flip.scaleY})`;
}

/** The sheet grows from the origin's box and corner (`originRadius`) to its own (`sheetRadius`). */
export function growKeyframes(flip: Flip, originRadius: string, sheetRadius: string): Keyframe[] {
  return [
    {transform: flipTransform(flip), borderRadius: originRadius, transformOrigin: 'top left'},
    {transform: 'none', borderRadius: sheetRadius, transformOrigin: 'top left'},
  ];
}

/** The sheet goes back: the grow reversed, into the origin's box as it is now. */
export function shrinkIntoKeyframes(flip: Flip, originRadius: string, sheetRadius: string): Keyframe[] {
  return growKeyframes(flip, originRadius, sheetRadius).reverse();
}

/** What is inside a grown sheet fades in over its last two thirds. */
export function contentInKeyframes(): Keyframe[] {
  return [{opacity: 0}, {opacity: 0, offset: CONTENT_FROM}, {opacity: 1}];
}

/** And out over its first two thirds, as the sheet goes back. */
export function contentOutKeyframes(): Keyframe[] {
  return [{opacity: 1}, {opacity: 0, offset: 1 - CONTENT_FROM}, {opacity: 0}];
}

/** The modal rise: from a little smaller and lower, and clear. */
export function riseKeyframes(): Keyframe[] {
  return [
    {opacity: 0, transform: `translateY(${RISE_LIFT_PX}px) scale(${RISE_SCALE})`},
    {opacity: 1, transform: 'none'},
  ];
}

/** The modal's exit, and the exit of a sheet whose origin is gone: a little smaller, and clear. */
export function shrinkAwayKeyframes(): Keyframe[] {
  return [
    {opacity: 1, transform: 'none'},
    {opacity: 0, transform: `scale(${EXIT_SCALE})`},
  ];
}
