// What the kit's dashboard elements share: a chip (a read-only fact: a small icon and a figure, plain text), the colour a tone gives a card, and the rules they draw with.
// Pattern: shared template functions over one stylesheet (Lit docs, Templates and Composition): each element adopts `cardParts` in its own root and calls these in its own render,
// so a chip is drawn the same in the header bar, the hero card and the row card (spec 44, "New kit items").
// A chip is a read-only fact, so it is plain text with a small icon: no fill, no edge, no capsule (Apple HIG, Buttons: a filled capsule means "tap me"; docs/design.md "Surfaces").
// Must not: draw a chip as a capsule or give it a tap (what opens something is a button of its own), hold state, know a subject, word a string (the owner passes it worded), or import a feature or the shell.
import {html, nothing, unsafeCSS, type TemplateResult} from 'lit';
import {ico, type IconName} from './icons.ts';
import type {Tone} from './device-tile-view.ts';
import {forShadow} from './styles/host.ts';
import partsOwn from './card-parts.element.css?inline';

/** A chip: an icon and a figure ("19.0 °C", "2 heating"). `label` is what a screen reader hears when the drawn text alone is not enough ("Inside temperature 19.0 °C"). */
export interface Chip {
  icon: IconName;
  text: string;
  label?: string;
}

/** The rules the parts need: adopt it after `common` and `glass` in the element's own root. */
export const cardParts = unsafeCSS(forShadow(partsOwn));

/** One chip, as a list item (the `chip` part, its words the `chip-text` part, so an owner may show the icon alone). A chip with a `label` is read by it and the drawn text is hidden from the tree, so its words are not read twice. */
export const chipView = (chip: Chip): TemplateResult =>
  html`<span class="chip" part="chip" role="listitem"
    >${ico(chip.icon, 16)}${
      chip.label
        ? html`<span part="chip-text" aria-hidden="true">${chip.text}</span><span class="vh">${chip.label}</span>`
        : html`<span part="chip-text">${chip.text}</span>`
    }</span
  >`;

/** The chips as a list, or nothing when there are none; the row is the `chips` part, which an owner may lay out on one line. */
export const chipsView = (chips: readonly Chip[] | undefined): TemplateResult | typeof nothing =>
  chips?.length ? html`<div class="chiprow" part="chips" role="list">${chips.map(chipView)}</div>` : nothing;

/**
 * The custom properties a tone gives a card: `--tone` is the opaque colour (a curve, a badge), `--hp-tone` and `--hp-wash` the glass recipe's knobs for the 135 degree wash.
 * A neutral card has no colour of its own: its curve is the secondary text colour and it has no wash.
 */
export function toneStyle(tone: Tone | undefined, washed: boolean): Record<string, string> {
  if (!tone || tone === 'neutral') return {'--tone': 'var(--fg2)'};
  return {
    '--tone': `var(--tile-glow-${tone})`,
    ...(washed ? {'--hp-tone': `var(--tile-wash-${tone})`, '--hp-wash': '100%'} : {}),
  };
}
