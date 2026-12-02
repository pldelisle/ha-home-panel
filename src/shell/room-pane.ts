// <hp-room-pane>: a room view: the room's name and icon, a row of readings, then one section per subject that has tiles in the room (ADR 0039).
// Pattern: composite over the registry (Gamma et al., Composite, and Fowler's Plugin): the shell hands it the descriptors, and each one's `room`
// part draws its own tiles; humble object (Meszaros): the pane lists which subjects take part, in registry order, and decides nothing the parts decide.
// It reads the store only to draw again when the house changes (a part's tiles may come and go), for the catalog's words and for the room's picture
// (`roomPicture`, the room card's rule: the config's, else the area's in Home Assistant): a room that has one opens with it behind its name and readings,
// on the card's veil (spec 30, A13); a room with none, or whose picture does not load, opens with the kit's pane header.
// What it draws below the header is the page's to say (`<hp-room-page>`, slotted as `grid`, spec 40 C12): the subjects under their headings while nothing is saved for the room, the page's grid once an admin arranged it or while it is edited, and nothing while
// the house's layout is awaited, so the headings do not flash before the grid. The shell always slots the page.
// On a phone a Back button above the header (chevron and "Home") returns to Home; a tablet leaves a room by the dock (#511).
// Must not: know a subject, read an entity, offer Arrange or any control of its own (the page's), or import a feature (ADR 0017).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {repeat} from 'lit/directives/repeat.js';
import {roomPicture} from '../core/room-picture.ts';
import {registriesOf} from '../core/registry.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {PageLayoutEvent, PageLayoutState} from '../ui/edit-events.ts';
import {TabSelectEvent} from '../ui/events.ts';
import type {FeatureDescriptor, FeatureEnv} from '../ui/feature.ts';
import {ico} from '../ui/icons.ts';
import '../ui/pane-header.ts'; // defines <hp-pane-header>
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
    layout: {state: true},
  };
  /** The area of the room shown. */
  declare areaId: string;
  /** The room's display name, from the resolver. */
  declare name: string;
  /** The registry's descriptors, in rail order: the sections follow it. */
  declare features: readonly FeatureDescriptor[];
  /** What a descriptor may read, with `room` set to this room's area. */
  declare env: FeatureEnv | undefined;
  /** The picture that could not be loaded, if one: the room is then drawn as if it had none, until it has another. */
  declare private failed: string | null;
  /** What the slotted page says is below the header (`page-layout`). */
  declare private layout: PageLayoutState;

  // The element's own rules, its `:host` and what only its tree has, are in room-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(roomPaneOwn))];

  // the parts draw their own tiles and listen for their own entities; the pane listens to every change to know which parts still have tiles here
  private readonly store = new StoreController(this, {ids: () => '*'});
  private readonly appearance = new AppearanceConsumer(this);

  /** Moves focus to the room's heading: the shell calls it after a tap of Home's Rooms row, of More's or of Back took the person here (WCAG 2.4.3). */
  focusHeading(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLElement>('h2')?.focus(options);
  }

  // The room is drawn as if it had no picture from now on; the heading is another element then, so a person who was on it is put on the new one (WCAG 2.4.3).
  private pictureFailed(picture: string): void {
    const hadFocus = this.renderRoot.querySelector('h2') === (this.renderRoot as ShadowRoot).activeElement;
    this.failed = picture;
    if (hadFocus) void this.updateComplete.then(() => this.focusHeading());
  }

  private readonly back = (): void => {
    this.dispatchEvent(new TabSelectEvent('home'));
  };

  private readonly onLayout = (e: PageLayoutEvent): void => {
    this.layout = e.detail.state;
  };

  constructor() {
    super();
    this.layout = 'pending';
    this.addEventListener('page-layout', this.onLayout);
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
    const taking = subjectsOf(this.features, env, areaId);
    const chips = taking.map(f => f.room?.chip?.(env, areaId)).filter((chip): chip is string => !!chip);
    const picture = hass ? roomPicture(areaId, config.rooms, registriesOf(hass)) : null;
    const readings = chips.length
      ? html`<ul class="readings" slot=${ifDefined(picture ? undefined : 'sub')}>
          ${repeat(
            chips,
            chip => chip,
            chip => html`<li>${chip}</li>`,
          )}
        </ul>`
      : nothing;
    return html`${
        this.appearance.value?.compact
          ? html`<button type="button" class="back" @click=${this.back}>
              ${ico('chevl', 20)}<span>${t('room.back')}</span>
            </button>`
          : nothing
      }${
        picture && picture !== this.failed
          ? // The picture is decoration (`alt=""`): the name and the readings are text and say the room. White text on a photograph has the card's veil.
            html`<div class="roomhead">
              <img
                class="photo"
                src=${picture}
                alt=""
                decoding="async"
                draggable="false"
                @error=${() => this.pictureFailed(picture)}
              />
              <div class="text">
                <span class="veil" aria-hidden="true"></span>
                <h2 tabindex="-1">${this.name}</h2>
                ${readings}
              </div>
            </div>`
          : html`<hp-pane-header .icon=${roomIcon(this.name)} .color=${roomColor(this.features)}>
              <h2 slot="title" tabindex="-1">${this.name}</h2>
              ${readings}
            </hp-pane-header>`
      }
      ${
        this.layout === 'sections'
          ? repeat(
              taking,
              f => f.key,
              f =>
                html`<section class="subject" data-subject=${f.key} aria-labelledby="h-${f.key}">
                  <h3 id="h-${f.key}">${t(f.title)}</h3>
                  ${f.room!.part(env, areaId)}
                </section>`,
            )
          : nothing
      }<slot name="grid"></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-pane': RoomPane;
  }
}

if (!customElements.get('hp-room-pane')) customElements.define('hp-room-pane', RoomPane);
