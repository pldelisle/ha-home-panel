// <hp-connection-drawing>: the connection map's picture: the lines and boxes of `connectionLayout` as inline SVG in the kit's tokens, panned and zoomed on a tablet.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over pure geometry (`connectionLayout`, `viewport.ts`: the shape of <hp-network-map> over `mapLayout`): a keyed set of lines (drawn before the boxes) and boxes, one transform on a group for the pan and zoom,
// properties down (the layout, the words, the choice, the path, the matches), one event up (`node-pick`). The type of a line is never carried by colour alone: Ethernet is solid, Wi-Fi dotted, Thread dashed, Zigbee dash-dot, Bluetooth fine dots, Cloud long
// dashes, the local network a thin grey line and a path the house does not know a thin dashed one; each box has its icon and a word. An offline box has the offline ring, its word and a cross.
// The drawing is an image with the model's sentence as its label (`role="img"`); a drag pans, the wheel and a pinch zoom about the point under them, the buttons and the keys (arrows, plus, minus, 0) do the same for a keyboard, and a tap on a box says which.
// Must not: compute a position, a path or a word (the layout, the model and the catalog do), read an entity or the store, open a sheet or send a command, or draw with a diagramming library.
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {ResizeController} from '../../ui/controllers/resize.ts';
import {ICONS, type IconName} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common} from '../../ui/styles/index.ts';
import ownCss from './connection-drawing.element.css?inline';
import linesCss from './connection-lines.element.css?inline';
import type {ConnectionLayout, LayoutEdge, LayoutNode} from './connections/layout.ts';
import type {ConnectionNode} from './connections/model.ts';
import {centreOn, fitView, panBy, sameView, zoomAt, type Viewport} from './connections/viewport.ts';
import type {NodeWords} from './connections/words.ts';

/** A tap on a box: the id of its node. */
export class NodePickEvent extends CustomEvent<{id: string}> {
  constructor(id: string) {
    super('node-pick', {detail: {id}});
  }
}

/** The CSS class of a line, by its kind. */
const EDGE_CLASS: Record<string, string> = {
  ethernet: 'eth',
  wifi: 'wifi',
  thread: 'thread',
  zigbee: 'zigbee',
  zwave: 'zwave',
  bluetooth: 'bt',
  cloud: 'cloud',
  network: 'net',
  unknown: 'unk',
};

/** The prefix of the id a hub's "hide" button says (`@fold:<hub id>`): the hub is shown open, and the button closes it. */
export const FOLD = '@fold:';

/** The size of a box's icon on a head and on a rail, in drawing units. */
const ICON = {head: 20, leaf: 16} as const;

// the width of a text in a face, measured once on a canvas, so a name too long for its box ends in an ellipsis instead of being cut
const measuring = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');

/** `text` cut to end in an ellipsis where it would be wider than `room` units in `font`; whole when it fits or when the canvas cannot measure. */
export function ellipsize(text: string, room: number, font: string): string {
  if (!measuring) return text;
  measuring.font = font;
  if (measuring.measureText(text).width <= room) return text;
  let end = text.length;
  while (end > 1 && measuring.measureText(`${text.slice(0, end).trimEnd()}…`).width > room) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** A canvas font for the drawing's text, as its stylesheet has it: a title is 700, the line under it 600. */
const face = (weight: number, size: number): string => `${weight} ${size}px Manrope, sans-serif`;

/** How far a pointer may move and still be a tap, in pixels. */
const TAP_SLOP = 5;
/** A step of the buttons and the keys, and of the wheel for each notch. */
const STEP = 1.25;
const PAN_STEP = 60;

export class ConnectionDrawingElement extends LitElement {
  static override properties = {
    layout: {attribute: false},
    nodes: {attribute: false},
    icons: {attribute: false},
    words: {attribute: false},
    captions: {attribute: false},
    selected: {},
    path: {attribute: false},
    lit: {attribute: false},
    focusId: {attribute: 'focus-id'},
    label: {},
    zoomLabels: {attribute: false},
    view: {state: true},
  };
  declare layout: ConnectionLayout | null;
  /** The nodes of the view, by id. */
  declare nodes: ReadonlyMap<string, ConnectionNode>;
  declare icons: ReadonlyMap<string, IconName>;
  declare words: ReadonlyMap<string, NodeWords>;
  /** What each caption under a column says, by its index in the layout's captions. */
  declare captions: readonly string[];
  /** The device chosen, or undefined. */
  declare selected: string | undefined;
  /** The ids on the chosen device's path to Home Assistant; empty when none is chosen. */
  declare path: ReadonlySet<string>;
  /** The ids a search matches, null while there is no search. */
  declare lit: ReadonlySet<string> | null;
  /** The node to centre (the search's first match); a new value centres it. */
  declare focusId: string | undefined;
  /** The sentence a screen reader hears for the drawing. */
  declare label: string;
  declare zoomLabels: {in: string; out: string; fit: string};
  declare private view: Viewport;

  // The lines and the link palette are in connection-lines.element.css (the legend draws them too), the boxes and the buttons in connection-drawing.element.css.
  static override styles = [common, unsafeCSS(forShadow(linesCss)), unsafeCSS(forShadow(ownCss))];

  private readonly size = new ResizeController(this, () => this.renderRoot.querySelector('.view'));
  /** The person has moved or zoomed the drawing: it is no longer fitted, and keeps its place when the box or the layout changes. */
  private moved = false;
  private fitted = '';
  private centred: string | undefined;
  private readonly pointers = new Map<number, {x: number; y: number}>();
  private tapped: {id: number; x: number; y: number; target: string | null} | null = null;
  private pinch = 0;

  constructor() {
    super();
    this.layout = null;
    this.nodes = new Map();
    this.icons = new Map();
    this.words = new Map();
    this.captions = [];
    this.selected = undefined;
    this.path = new Set();
    this.lit = null;
    this.focusId = undefined;
    this.label = '';
    this.zoomLabels = {in: '', out: '', fit: ''};
    this.view = {k: 1, x: 0, y: 0};
  }

  private box(): {width: number; height: number} {
    const el = this.renderRoot.querySelector<HTMLElement>('.view');
    return {width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0};
  }

  private content(): {width: number; height: number} {
    return {width: this.layout?.width ?? 0, height: this.layout?.height ?? 0};
  }

  // a new layout or a new box is fitted again until the person has moved the drawing; a new `focusId` centres its node
  protected override updated(changed: PropertyValues<this>): void {
    const box = this.box();
    if (!this.layout || !box.width) return;
    const key = `${this.layout.width}x${this.layout.height}@${box.width}x${box.height}`;
    if (!this.moved && key !== this.fitted) {
      this.fitted = key;
      this.set(fitView(this.content(), box));
    }
    if (changed.has('focusId') && this.focusId && this.focusId !== this.centred) {
      const node = this.layout.nodes.find(candidate => candidate.id === this.focusId);
      if (node) {
        this.centred = this.focusId;
        this.moved = true;
        this.set(centreOn(this.view, {x: node.x + node.width / 2, y: node.y + node.height / 2}, box));
      }
    }
    if (!this.focusId) this.centred = undefined;
  }

  private set(view: Viewport): void {
    if (!sameView(view, this.view)) this.view = view;
  }

  private readonly fit = (): void => {
    this.moved = false;
    this.fitted = '';
    this.set(fitView(this.content(), this.box()));
  };

  private zoom(factor: number, at?: {x: number; y: number}): void {
    const box = this.box();
    this.moved = true;
    this.set(zoomAt(this.view, factor, at ?? {x: box.width / 2, y: box.height / 2}, this.content(), box));
  }

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.zoom(e.deltaY < 0 ? STEP : 1 / STEP, {x: e.clientX - rect.left, y: e.clientY - rect.top});
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const pan: Record<string, [number, number]> = {
      ArrowLeft: [PAN_STEP, 0],
      ArrowRight: [-PAN_STEP, 0],
      ArrowUp: [0, PAN_STEP],
      ArrowDown: [0, -PAN_STEP],
    };
    if (e.key in pan) {
      this.moved = true;
      this.set(panBy(this.view, ...pan[e.key]));
    } else if (e.key === '+' || e.key === '=') this.zoom(STEP);
    else if (e.key === '-') this.zoom(1 / STEP);
    else if (e.key === '0') this.fit();
    else return;
    e.preventDefault();
  };

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const target = (e.target as Element).closest<SVGElement>('[data-id]')?.dataset.id ?? null;
    this.tapped = this.pointers.size === 1 ? {id: e.pointerId, x: e.clientX, y: e.clientY, target} : null;
    this.pinch = this.pointers.size === 2 ? this.spread() : 0;
  };

  private readonly onMove = (e: PointerEvent): void => {
    const before = this.pointers.get(e.pointerId);
    if (!before) return;
    this.pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (this.tapped && Math.hypot(e.clientX - this.tapped.x, e.clientY - this.tapped.y) > TAP_SLOP) {
      this.tapped = null;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    if (this.pointers.size === 2 && this.pinch) {
      const spread = this.spread();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const [a, b] = [...this.pointers.values()];
      this.zoom(spread / this.pinch, {x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top});
      this.pinch = spread;
    } else if (this.pointers.size === 1 && !this.tapped) {
      this.moved = true;
      this.set(panBy(this.view, e.clientX - before.x, e.clientY - before.y));
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    const tap = this.tapped;
    this.pointers.delete(e.pointerId);
    this.tapped = null;
    this.pinch = 0;
    if (tap && tap.id === e.pointerId && tap.target) this.dispatchEvent(new NodePickEvent(tap.target));
  };

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  protected override render() {
    const {layout} = this;
    if (!layout) return nothing;
    const {x, y, k} = this.view;
    const edges = [...layout.edges].sort((a, b) => Number(this.onPath(a)) - Number(this.onPath(b)));
    return html`<div
      class="view"
      tabindex="0"
      data-no-swipe
      @wheel=${this.onWheel}
      @keydown=${this.onKey}
      @pointerdown=${this.onDown}
      @pointermove=${this.onMove}
      @pointerup=${this.onUp}
      @pointercancel=${this.onUp}
    >
      <svg class=${this.selected || this.lit ? 'dim' : ''} role="img" aria-label=${this.label}>
        <g transform="translate(${x} ${y}) scale(${k})">
          ${repeat(
            edges,
            edge => `${edge.from}>${edge.to}`,
            edge => this.edge(edge),
          )}
          ${repeat(
            layout.nodes,
            node => node.id,
            node => this.node(node),
          )}
          ${layout.captions.map(
            (caption, index) =>
              svg`<text class="cap" x=${caption.x + 4} y=${caption.y}>${this.captions[index] ?? ''}</text>`,
          )}
        </g>
      </svg>
      <div class="zoom">
        <button type="button" class="zbtn" aria-label=${this.zoomLabels.in} @click=${() => this.zoom(STEP)}>+</button>
        <button type="button" class="zbtn" aria-label=${this.zoomLabels.out} @click=${() => this.zoom(1 / STEP)}>
          −
        </button>
        <button type="button" class="zbtn" aria-label=${this.zoomLabels.fit} @click=${this.fit}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
          </svg>
        </button>
      </div>
    </div>`;
  }

  /** A line is on the chosen path when both its ends are. */
  private onPath(edge: LayoutEdge): boolean {
    return this.path.has(edge.from) && this.path.has(edge.to);
  }

  private edge(edge: LayoutEdge) {
    return svg`<path class="edge ${EDGE_CLASS[edge.via]} ${edge.weak ? 'weak' : ''} ${this.onPath(edge) ? 'hit' : ''}" d=${edge.path} />`;
  }

  private node(box: LayoutNode) {
    const node = this.nodes.get(box.id);
    if (!node) return nothing;
    const words = this.words.get(box.id) ?? {title: '', sub: ''};
    const offline = node.state === 'offline';
    const icon = ICON[box.leaf ? 'leaf' : 'head'];
    const textX = box.x + (box.leaf ? 30 : 36);
    const room = box.width - (textX - box.x) - 6;
    const classes = [
      'node',
      box.leaf ? 'leaf' : '',
      node.role,
      offline ? 'offline' : '',
      this.path.has(box.id) ? 'onpath' : '',
      this.selected === box.id ? 'sel' : '',
      this.lit?.has(box.id) ? 'match' : '',
      this.lit && !this.lit.has(box.id) ? 'faint' : '',
      node.link ?? node.branch ?? '',
    ]
      .filter(Boolean)
      .join(' ');
    return svg`<g class=${classes} data-id=${box.id} data-link=${node.link ?? node.branch ?? ''}>
      <title>${words.sub ? `${words.title}, ${words.sub}` : words.title}</title>
      <rect class="box" x=${box.x} y=${box.y} width=${box.width} height=${box.height} rx=${box.leaf ? 12 : 14} />
      <g
        class="gl"
        transform="translate(${box.x + 9} ${box.y + (box.height - icon) / 2}) scale(${icon / 24})"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${ICONS[this.icons.get(box.id) ?? 'more']}
      </g>
      <svg x=${textX} y=${box.y} width=${room} height=${box.height}>
        <text class="t" x="0" y=${box.height / 2 - 2}>${ellipsize(words.title, room, face(700, node.role === 'home' ? 15.5 : box.leaf ? 12.5 : 13.5))}</text>
        <text class="s" x="0" y=${box.height / 2 + 12.5}>${ellipsize(words.sub, room, face(600, box.leaf ? 11.5 : 12))}</text>
      </svg>
      ${
        node.fold === 'open'
          ? svg`<g class="fold" data-id=${`${FOLD}${box.id}`}>
            <circle cx=${box.x + box.width - 14} cy=${box.y + box.height} r="9" /><path d="M${box.x + box.width - 18} ${box.y + box.height}h8" />
          </g>`
          : nothing
      }
      ${
        offline
          ? svg`<g class="cross" transform="translate(${box.x + box.width + 1} ${box.y - 1})">
            <circle r="8" /><path d="M-3 -3 3 3M3 -3-3 3" />
          </g>`
          : nothing
      }
    </g>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-connection-drawing': ConnectionDrawingElement;
  }
}

if (!customElements.get('hp-connection-drawing'))
  customElements.define('hp-connection-drawing', ConnectionDrawingElement);
