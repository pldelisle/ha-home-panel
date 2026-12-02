// HOUSE_DRAWING: the house's picture on the "Right now" card, as the inner markup of a 96 by 96 svg in the object set's classes (`.h` light face, `.b` and `.s` the shaded faces, `.d` and `.k` the dark details, `.g` what lights, `.sh` the ground shadow).
// Pattern: a static drawing of the panel's own (ADR 0044, "no third-party pictures"), handed to `<hp-hero-card .drawing>`: the object set has no house, and this page is the only one that draws one, so the drawing is here and not in the set's lazy chunk.
// Three quarter view and soft shading, no outlines, as the set's objects are: a gabled house, its roof, its door and two windows that light with the card's tone.
// Must not: import anything, carry a colour (a class says which tint, the card gives it), or be read from outside the Energy page.

// The house keeps to the lower right of its box (four fifths of it, its ground on the box's bottom, its gable end on the right edge): the hero's big figure sits over the picture's top left, and a house drawn to the box's top would run into its unit.
export const HOUSE_DRAWING =
  '<g transform="translate(22 18.4) scale(.8)">' +
  '<ellipse class="sh" cx="48" cy="88" rx="38" ry="4"/>' +
  '<path class="d" d="M66 46 82 40V76L66 82Z"/>' +
  '<rect class="b" x="14" y="46" width="52" height="36" rx="2"/>' +
  '<path class="s" d="M8 48 40 18 72 48Z"/>' +
  '<path class="d" d="M72 48 40 18 54 12 88 42Z" opacity=".7"/>' +
  '<path class="h" opacity=".45" d="M12 47 40 21 44 21 16 47Z"/>' +
  '<rect class="k" x="34" y="60" width="12" height="22" rx="2"/>' +
  '<rect class="g" x="19" y="54" width="10" height="10" rx="2"/>' +
  '<rect class="g" x="51" y="54" width="10" height="10" rx="2"/>' +
  '<path class="d" d="M69 53 79 49V57L69 61Z"/>' +
  '</g>';
