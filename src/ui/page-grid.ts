// <hp-page-grid>: the kit's grid of sized items (spec 40 ticket C4): 2, 4 or 6 equal columns, each slotted child spanning by its `data-size` (`s` 1 × 1, `w` 2 × 1,
// `l` 2 × 2, `row` the whole width at the height of its content), in the order of the DOM, never packed back into a hole.
// Pattern: slotted component over a CSS grid (Lit docs, Shadow DOM: slots; CSS Grid Layout 1, `grid-auto-flow: row`; CSS Containment 3, container query units
// for the square): the children stay in the owner's light DOM, so the owner's styles and `repeat` keys keep working; the list roles are set on the children (WAI-ARIA 1.2, list and listitem).
// Must not: know a layout, edit mode, the store, a subject or the house, import anything but Lit and the kit's styles, or reorder, pack (`dense`) or draw a child.
import {LitElement, html, unsafeCSS} from 'lit';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import pageGridOwn from './page-grid.element.css?inline';

/** The columns a grid has: a phone's, a tablet's and a wide screen's. */
export type Columns = 2 | 4 | 6;

const COLUMNS: readonly number[] = [2, 4, 6];
const FALLBACK: Columns = 4;

// the children whose role this grid set, so that a `plain` grid takes back only its own and never an owner's
const given = new WeakSet<Element>();

export class HpPageGrid extends LitElement {
  static override properties = {
    columns: {type: Number, reflect: true},
    plain: {type: Boolean, reflect: true},
  };
  /** How many equal columns: 2, 4 or 6; anything else draws the default of 4. */
  declare columns: number;
  /** The owner brings its own roles: the grid sets none, on itself or on its children. */
  declare plain: boolean;

  static override styles = [common, unsafeCSS(forShadow(pageGridOwn))];

  constructor() {
    super();
    this.columns = FALLBACK;
    this.plain = false;
  }

  protected override willUpdate(): void {
    if (this.plain) this.removeAttribute('role');
    else this.setAttribute('role', 'list');
  }

  protected override updated(): void {
    this.roles();
  }

  protected override render() {
    const columns = COLUMNS.includes(this.columns) ? this.columns : FALLBACK;
    return html`<div class="grid" style="--cols:${columns}"><slot @slotchange=${this.roles}></slot></div>`;
  }

  // each child is a listitem, unless the owner says `plain` or gave the child a role of its own
  private readonly roles = (): void => {
    for (const child of this.children) {
      if (this.plain) {
        if (given.delete(child)) child.removeAttribute('role');
      } else if (!child.hasAttribute('role')) {
        child.setAttribute('role', 'listitem');
        given.add(child);
      }
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-page-grid': HpPageGrid;
  }
}

if (!customElements.get('hp-page-grid')) customElements.define('hp-page-grid', HpPageGrid);
