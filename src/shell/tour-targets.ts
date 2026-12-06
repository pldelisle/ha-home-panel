// Where each of the tour's targets is drawn, and which are on screen now (spec 42, Install 15).
// Pattern: a finder over the composed tree (the shell's root, then each element's own shadow root, as the elements are drawn in their own: ADR 0019), the imperative half of `tourSteps`: this reads the screen into the set
// `TourEnv.onScreen` holds, and `<hp-tour>` is handed `findTarget` to find the element to cut out. A target is on screen when its element has a box and the box is in the screen (a pane that is not shown is hidden, and has none).
// Must not: decide which steps there are (`tourSteps` does), draw, hold state, or reach into an element's internals beyond the one box each target names.
import {TOUR_TARGETS, type TourTarget} from './tour-steps.ts';

/** Every element under `root` that matches, in document order, through the shadow roots on the way. */
function* deepAll(root: ParentNode, selector: string): Generator<Element> {
  for (const el of root.querySelectorAll('*')) {
    if (el.matches(selector)) yield el;
    if (el.shadowRoot) yield* deepAll(el.shadowRoot, selector);
  }
}

/** The element has a box and some of it is on the screen. */
function onScreen(el: Element): boolean {
  const box = el.getBoundingClientRect();
  return (
    box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth
  );
}

const firstShown = (root: ParentNode, selector: string): Element | null => {
  for (const el of deepAll(root, selector)) if (onScreen(el)) return el;
  return null;
};

// the pill draws a button only while something runs or needs a look: without one the element is empty
const pill = (root: ParentNode): Element | null => {
  for (const host of deepAll(root, 'hp-live-pill')) {
    const button = host.shadowRoot?.querySelector('button');
    if (button && onScreen(button)) return button;
  }
  return null;
};

const FINDERS: Record<TourTarget, (root: ParentNode) => Element | null> = {
  dock: root => firstShown(root, '#rail'),
  tile: root => firstShown(root, 'hp-device-tile'),
  slider: root => firstShown(root, 'hp-device-tile[slide]'),
  pill,
  gear: root => firstShown(root, '#gear'),
};

/** The element a step points at, or null when it is not on screen. */
export const findTarget = (root: ParentNode, target: TourTarget): Element | null => FINDERS[target](root);

/** The targets on screen now. */
export const targetsOnScreen = (root: ParentNode): Set<TourTarget> =>
  new Set(TOUR_TARGETS.filter(target => findTarget(root, target) !== null));
