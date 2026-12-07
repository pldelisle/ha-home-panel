// <hp-room-pane>: a room view as a dashboard (spec 44, Dashboards 13, ADR 0039): the room's header bar (`<hp-header-bar>`: its icon and name, the readings its subjects give as chips, its picture behind a scrim when it has one) over the room's page grid.
// Pattern: composite over the registry (Gamma et al., Composite, and Fowler's Plugin): the shell hands it the descriptors, and each one's `room.reading` gives a chip of the bar; humble object (Meszaros): the pane lists which subjects take
// part, in registry order, and decides nothing the parts decide. What is below the bar is the page's to say (`<hp-room-page>`, slotted as `grid`, spec 40 C12): the room's items in the order of the room's slots, or what an admin arranged.
// It reads the store only to draw again when the house changes (a subject's readings may come and go), for the catalog's words and for the room's picture (`roomPicture`, the room card's rule: the config's, else the area's in Home
// Assistant): a room that has one opens with it in the bar behind a scrim, and one with none, or whose picture does not load, with the glass bar. The shell's header row is folded into the bar as a dashboard's is (spec 44): its parts are
// slotted `chips`, `end` and `popups` in this element and passed on to the bar, so the clock and Settings are at the bar's end and its popups hang from its foot.
// On a phone a Back button above the bar (chevron and "Home") returns to Home; a tablet leaves a room by the dock (#511).
// Must not: know a subject, read an entity, offer Arrange or any control of its own (the page's), or import a feature (ADR 0017).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {registriesOf} from '../core/registry.ts';
import {roomPicture} from '../core/room-picture.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {TabSelectEvent} from '../ui/events.ts';
import type {Chip} from '../ui/card-parts.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import {ico} from '../ui/icons.ts';
import '../ui/header-bar.ts'; // defines <hp-header-bar>
import type {HpHeaderBar} from '../ui/header-bar.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import {roomColor, roomIcon} from './rooms.ts';
import {subjectsOf} from './room.ts';
import roomPaneOwn from './room-pane.element.css?inline';

export class RoomPane extends LitElement {
  static override properties = {
    areaId: {},
    name: {},
    features: {attribute: false},
    env: {attribute: false},
    failed: {state: true},
  };
  /** The area of the room shown. */
  declare areaId: string;
  /** The room's display name, from the resolver. */
  declare name: string;
  /** The registry's descriptors, in rail order: the chips follow it. */
  declare features: readonly FeatureDescriptor[];
  /** What a descriptor may read, with `room` set to this room's area. */
  declare env: FeatureEnv | undefined;
  /** The picture that could not be loaded, if one: the bar is then drawn as if the room had none, until it has another. */
  declare private failed: string | null;

  // The element's own rules, its `:host`, the bar and the Back button, are in room-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(roomPaneOwn))];

  // the parts draw their own tiles and listen for their own entities; the pane listens to every change to know which subjects still have a reading here
  private readonly store = new StoreController(this, {ids: () => '*'});
  private readonly appearance = new AppearanceConsumer(this);

  /** Moves focus to the room's heading: the shell calls it after a tap of Home's Rooms row, of More's or of Back took the person here (WCAG 2.4.3). */
  async focusHeading(options?: FocusOptions): Promise<void> {
    const bar = this.renderRoot.querySelector<HpHeaderBar>('hp-header-bar');
    await bar?.updateComplete; // the bar is drawn by this pane's render, and has its own first draw to make
    bar?.focusHeading(options);
  }

  // The bar is drawn as if the room had no picture from now on; it is the same bar, so a person on its heading stays on it (WCAG 2.4.3).
  private pictureFailed(picture: string | null): void {
    this.failed = picture;
  }

  private readonly back = (): void => {
    this.dispatchEvent(new TabSelectEvent('home'));
  };

  constructor() {
    super();
    this.areaId = '';
    this.name = '';
    this.features = [];
    this.env = undefined;
    this.failed = null;
  }

  protected override render() {
    const {env, areaId} = this;
    if (!env) return nothing;
    const {t, hass, config} = this.store.store;
    const chips = subjectsOf(this.features, env, areaId)
      .map(f => f.room?.reading?.(env, areaId))
      .filter((chip): chip is Chip => !!chip);
    const found = hass ? roomPicture(areaId, config.rooms, registriesOf(hass)) : null;
    // the picture is decoration (`alt=""`): the name and the readings are text and say the room
    const photo = found && found !== this.failed ? found : undefined;
    return html`${
        this.appearance.value?.compact
          ? html`<button type="button" class="back" @click=${this.back}>
              ${ico('chevl', 20)}<span>${t('room.back')}</span>
            </button>`
          : nothing
      }<hp-header-bar
        .icon=${roomIcon(this.name)}
        .color=${roomColor(this.features)}
        .heading=${this.name}
        .chips=${chips}
        .chipsLabel=${t('bar.chips')}
        .photo=${photo}
        @photo-error=${() => this.pictureFailed(found)}
        ><slot name="chips" slot="chips"></slot><slot name="end" slot="end"></slot
        ><slot name="popups" slot="popups"></slot></hp-header-bar
      ><slot name="grid"></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-pane': RoomPane;
  }
}

if (!customElements.get('hp-room-pane')) customElements.define('hp-room-pane', RoomPane);
