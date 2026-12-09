// <hp-network-map>: the map item of the Network dashboard (spec 27, "Geometry"): how the equipment connects, the gateway at the top and what hangs off it below, on a glass card.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over pure geometry (`mapLayout`, as <hp-sankey> is over `sankeyLayout`): inline SVG in the drawing's own units (`viewBox`), the kit's tokens for every colour, a keyed set of
// lines and boxes (Lit docs, repeat). A store controller on `mapIds` (ADR 0012), only while the page is on screen. A screen reader hears the one sentence `mapSentence` says, as the drawing is an image (`role="img"`).
// The drawing opens nothing, so it is no button and no Tab stop; its box scrolls sideways when the drawing is wider than the card allows, and is then a Tab stop, so the keyboard can reach what is off screen.
// The card has one button, Whole house (spec 54), drawn only while the connection model is `known` (three devices classed): it asks the shell for the `network.connections` sheet. The model is classed with the manifests of the API client (`manifestLoaderFor`),
// and the button waits for the first read of the house; the card has no store controller on the devices, as the button needs the registries only.
// Must not: compute a position or a word (the layout, the sentence and the catalog do), read an entity but through `inputs.ts` (`networkOf`), send a command, open any sheet but the connection map's, or draw with a diagramming library.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, svg, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {PanelApi} from '../../core/api.ts';
import {ResizeController} from '../../ui/controllers/resize.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {apiContext} from '../../ui/contexts.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {ICONS, ico, type IconName} from '../../ui/icons.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {common, glass} from '../../ui/styles/index.ts';
import type {UnifiKind} from '../../providers/unifi-network.ts';
import {connectionTreeOf, manifestLoaderFor, type ManifestLoader} from './connections/source.ts';
import {mapIds} from './ids.ts';
import {networkOf} from './inputs.ts';
import {MAP_NODE, edgePath, mapSentence, type MapGeometry, type MapNode} from './map.ts';
import {networkModel} from './model.ts';
import ownCss from './network-map.element.css?inline';
import {CONNECTIONS_SHEET} from './sheets.ts';

/** The icon of each kind of equipment, on its box. */
const ICON: Record<UnifiKind, IconName> = {gateway: 'router', switch: 'switch', ap: 'ap'};

// a box's inner places, in the drawing's units: the icon (24 drawn at 20) and the clip of the name beside it
const ICON_AT = {x: 12, y: (MAP_NODE.height - 20) / 2, scale: 20 / 24};
const NAME_AT = 40;
const NAME_ROOM = MAP_NODE.width - NAME_AT - 16;

export class NetworkMapElement extends LitElement {
  static override properties = {active: {type: Boolean}};
  /** The page is on screen: a hidden one listens to no entity and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, the card, the drawing's size and the boxes' look, are in network-map.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(ownCss))];

  private readonly storeController = new StoreController(this, {ids: store => mapIds(store)});
  // reflects the design, the theme and the glass onto the host, which the card's recipe reads
  private readonly appearance = new AppearanceConsumer(this);
  // the box's width, which the drawing is wider than or not (the box scrolls sideways then)
  private readonly size = new ResizeController(this, () => this.renderRoot.querySelector('.scroll'));
  private geometry: MapGeometry | null = null;
  /** The house has three devices the connection map classes: the Whole house button is drawn. */
  private known = false;
  private loader: ManifestLoader | undefined;
  // the api arrives with the connection; the manifests are asked for once it has, and the button redraws when they arrive
  private readonly apiConsumer = new ContextConsumer(this, {
    context: apiContext,
    subscribe: false,
    callback: (api: PanelApi) => {
      this.loader = manifestLoaderFor(api);
      this.requestUpdate();
    },
  });
  private heading = '';
  private label = '';

  constructor() {
    super();
    this.active = false;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const inputs = networkOf(store);
    this.geometry = inputs
      ? (networkModel(inputs, {t: store.t, fmt: store.fmt, now: Date.now(), isAdmin: store.isAdmin}).equipment?.map ??
        null)
      : null;
    this.known = connectionTreeOf(store, this.loader?.get(this) ?? null)?.known ?? false;
    this.heading = store.t('network.map.title');
    this.label = this.geometry ? mapSentence(this.geometry, store.t, store.fmt) : '';
  }

  protected override updated(): void {
    // a box that scrolls is a Tab stop, so that the keyboard reaches what is out of sight; one that does not is not
    const scroller = this.renderRoot.querySelector('.scroll');
    if (!scroller) return;
    if (this.size.width && scroller.scrollWidth > scroller.clientWidth) scroller.setAttribute('tabindex', '0');
    else scroller.removeAttribute('tabindex');
  }

  protected override render() {
    const map = this.geometry;
    if (!map) return nothing;
    const nodes = new Map(map.nodes.map(node => [node.id, node]));
    return html`<section class="map-card hp-glass" aria-label=${this.heading}>
      <header class="top">
        <h2 class="title">${this.heading}</h2>
        ${
          this.known
            ? html`<button type="button" class="whole" @click=${this.openWhole}>
                ${ico('more', 20)}${this.storeController.store.t('network.connections.whole')}${ico('chev', 18)}
              </button>`
            : nothing
        }
      </header>
      <div class="scroll" data-no-swipe>
        <svg viewBox="0 0 ${map.width} ${map.height}" style="--map-w: ${map.width}" role="img" aria-label=${this.label}>
          ${repeat(
            map.edges,
            edge => `${edge.from}>${edge.to}`,
            edge =>
              svg`<path class=${edge.dashed ? 'edge dashed' : 'edge'} d=${edgePath(nodes.get(edge.from)!, nodes.get(edge.to)!)} />`,
          )}
          ${repeat(map.nodes, node => node.id, this.node)}
        </svg>
      </div>
    </section>`;
  }

  // Whole house: the connection map's sheet
  private readonly openWhole = (): void => {
    this.dispatchEvent(new SheetRequestEvent(CONNECTIONS_SHEET));
  };

  override disconnectedCallback(): void {
    this.loader?.leave(this);
    super.disconnectedCallback();
  }

  private readonly node = (node: MapNode) => {
    const offline = node.state === 'offline';
    return svg`<g class=${offline ? 'node offline' : 'node'}>
      <rect class="box" x=${node.x} y=${node.y} width=${MAP_NODE.width} height=${MAP_NODE.height} rx="14" />
      <g
        class="icon"
        transform="translate(${node.x + ICON_AT.x} ${node.y + ICON_AT.y}) scale(${ICON_AT.scale})"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${ICONS[ICON[node.kind]]}
      </g>
      <svg x=${node.x + NAME_AT} y=${node.y} width=${NAME_ROOM} height=${MAP_NODE.height}>
        <text x="0" y=${MAP_NODE.height / 2} dominant-baseline="central">${node.label}</text>
      </svg>
      ${
        offline
          ? svg`<g class="cross" transform="translate(${node.x + MAP_NODE.width - 10} ${node.y + 10})">
            <circle r="8" />
            <path d="M-3 -3l6 6M3 -3l-6 6" />
          </g>`
          : nothing
      }
    </g>`;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-network-map': NetworkMapElement;
  }
}

if (!customElements.get('hp-network-map')) customElements.define('hp-network-map', NetworkMapElement);
