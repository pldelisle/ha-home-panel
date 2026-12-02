// sunArc: the sun's arc over the day as an inline SVG, the Sun card's and the Sun sheet's: a dotted arc, the part of it the sun has gone through, and the sun where it is.
// Pattern: a template function over the model's `SunView` (a humble object's drawing, Meszaros): the place of the sun and the words of its label are the model's, this only places them; the two elements that draw it share it so the card and
// the sheet cannot say two arcs.
// Must not: compute where the sun is (`sunView` does), word a string (the label is the model's) or read an entity.
import {nothing, svg, type TemplateResult} from 'lit';
import type {SunView} from './model.ts';

/** The arc, in a 300 by 150 box that the card scales; its label is what a screen reader hears of it. */
export function sunArc({cx, cy, isUp, label}: SunView): TemplateResult {
  return svg`<svg class="sunarc" viewBox="0 0 300 150" role="img" aria-label=${label}>
    <path
      d="M30 130 A120 110 0 0 1 270 130"
      fill="none"
      stroke="var(--line)"
      stroke-width="3"
      stroke-dasharray="2 6"
      stroke-linecap="round"
    />
    ${
      isUp
        ? svg`<path
            d="M30 130 A120 110 0 0 1 ${cx} ${cy}"
            fill="none"
            stroke="var(--m-amber)"
            stroke-width="3"
            stroke-linecap="round"
          />`
        : nothing
    }
    <line x1="14" y1="130" x2="286" y2="130" stroke="var(--fg3)" stroke-opacity=".5" />
    ${
      isUp
        ? svg`<circle cx=${cx} cy=${cy} r="11" fill="var(--m-amber)" /><circle
            cx=${cx}
            cy=${cy}
            r="18"
            fill="var(--m-amber)"
            opacity=".25"
          />`
        : nothing
    }
  </svg>`;
}
