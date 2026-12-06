// The tour's geometry (spec 42, Install 15): the cut-out around a target and where a step's card sits beside it.
// Pattern: a pure function over boxes (Bernhardt, Functional Core, Imperative Shell): `<hp-tour>` reads the target's rectangle and the screen's size, this answers the numbers its styles take.
// A card has no height here: it hangs from the edge its target is not near (the top edge under a target in the top half, the bottom edge over one in the bottom half), so it needs no measuring.
// Must not: read the DOM or a global, or know a step's words.

/** A rectangle in the screen's pixels. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where a card hangs from: `top` (its top edge `offset` from the screen's top), `bottom` (its bottom edge `offset` from the screen's bottom) or `side` (beside a tall target, `offset` from the top). */
export interface CardPlace {
  edge: 'top' | 'bottom' | 'side';
  offset: number;
  left: number;
  width: number;
}

/** The space kept between the card and the screen's edge, and between the card and its target. */
const GAP = 12;

/** The hole in the veil: the target grown a little, so that its shadow and its focus ring are not cut. */
export const cutOut = (target: Box, margin: number): Box => ({
  left: target.left - margin,
  top: target.top - margin,
  width: target.width + 2 * margin,
  height: target.height + 2 * margin,
});

/** Where the card of a step with this target goes, on a screen this big; a `null` target (gone from the screen) puts the card a quarter of the way down, centred. */
export function cardPlace(target: Box | null, screen: {width: number; height: number}, cardWidth: number): CardPlace {
  const width = Math.min(cardWidth, screen.width - 2 * GAP);
  const centre = (box: Box) =>
    Math.min(Math.max(box.left + box.width / 2 - width / 2, GAP), screen.width - GAP - width);
  if (!target)
    return {
      edge: 'top',
      offset: screen.height / 4,
      left: centre({left: 0, top: 0, width: screen.width, height: 0}),
      width,
    };
  // a tall target (the tablet's dock) leaves no room under or over it: the card goes beside it, on the side with room
  if (target.height > screen.height / 2 && target.width < screen.width / 2) {
    const right = target.left + target.width + GAP;
    const left = right + width + GAP <= screen.width ? right : Math.max(target.left - GAP - width, GAP);
    return {edge: 'side', offset: GAP, left, width};
  }
  const middle = target.top + target.height / 2;
  if (middle < screen.height / 2)
    return {edge: 'top', offset: target.top + target.height + GAP, left: centre(target), width};
  return {edge: 'bottom', offset: screen.height - target.top + GAP, left: centre(target), width};
}
