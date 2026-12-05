// <hp-page-grid>: the kit's grid of sized items (spec 40 ticket C4): 2, 4 or 6 equal columns, each slotted child spanning by its `data-size` (`s` 1 × 1, `w` 2 × 1, `t` 1 × 2,
// `l` 2 × 2, `x` three columns and `row` the whole width, those two at the height of their content), in the order of the DOM, never packed back into a hole.
// Pattern: slotted component over a CSS grid (Lit docs, Shadow DOM: slots; CSS Grid Layout 1, `grid-auto-flow: row`; CSS Containment 3, container query units
// for the square): the children stay in the owner's light DOM, so the owner's styles and `repeat` keys keep working; the list roles are set on the children (WAI-ARIA 1.2, list and listitem).
// Must not: size a child by its own aspect ratio, know a layout, edit mode, the store, a subject or the house, import anything but Lit and the kit's styles, or reorder, pack (`dense`) or draw a child.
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

  protected override updated(): void {
    this.roles();
  }

  protected override render() {
    const columns = COLUMNS.includes(this.columns) ? this.columns : FALLBACK;
    return html`<div class="grid" style="--cols:${columns}"><slot @slotchange=${this.roles}></slot></div>`;
  }

  // Each child with no role of its own is a listitem, and the grid is a list, unless the owner says `plain`, gave the grid a role, or gave a child a role
  // other than listitem (a list of buttons is not a list of listitems). The grid takes back only the roles it set itself.
  private readonly roles = (): void => {
    const children = [...this.children];
    for (const child of children) {
      if (this.plain) {
        if (given.delete(child) && child.getAttribute('role') === 'listitem') child.removeAttribute('role');
      } else if (!child.hasAttribute('role')) {
        child.setAttribute('role', 'listitem');
        given.add(child);
      }
    }
    const list = !this.plain && children.every(c => !c.hasAttribute('role') || c.getAttribute('role') === 'listitem');
    if (list && !this.hasAttribute('role')) {
      this.setAttribute('role', 'list');
      this.setsRole = true;
    } else if (!list && this.setsRole) {
      this.removeAttribute('role');
      this.setsRole = false;
    }
  };
  // whether the host's `role` is the grid's own
  private setsRole = false;
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-page-grid': HpPageGrid;
  }
}

if (!customElements.get('hp-page-grid')) customElements.define('hp-page-grid', HpPageGrid);
