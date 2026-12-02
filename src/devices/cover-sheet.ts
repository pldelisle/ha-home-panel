// <hp-cover-sheet>: one cover's sheet: its state, Open, Stop and Close, a position slider and a tilt slider, each only when the cover has it. A page that has the cover's history slots it as `history`, which then leads the sheet and the actions follow it;
// a page that opens it under an id of its own (`sheetId`) is the one it tells to close it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `coverSheet`, the pure view; `CoverAsker` runs the commands and asks before a garage door opens (ADR 0023, ADR 0036).
// The sliders are the kit's <hp-slider>, which sends on `slider-change` (a finger lifted, a key); the actions are glass buttons.
// It listens to its cover itself, since it is open over any tab while the pane behind it is paused (as the lock's sheet does), and exists only while it is open.
// Must not: read an entity but through `readCovers`, open a garage door before the dialog's button, or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {CoverAsker} from './cover-ask.ts';
import {coverIds, coverSheet, familyOf, readCovers, type CoverInputs} from './covers.ts';
import {COVER_SHEET} from './sheets.ts';
import askCss from './ask.css?inline';
import sheetCss from './sheet.css?inline';
import own from './cover-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import type {HpSlider, SliderDetail} from '../ui/slider.ts';
import '../ui/slider.ts'; // defines <hp-slider>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

/** The slider ticks under a finger every ten percent of a cover's travel, and at each end. */
const COVER_DETENT = 10;

export class CoverSheet extends LitElement {
  static override properties = {coverId: {}, sheetId: {}};
  /** Which cover: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare coverId: string | undefined;
  /** The id of the sheet this one is, which its close asks the host to close: the Devices sheet's unless the page opens the cover under its own (the Security page's garage door). */
  declare sheetId: string;

  static override styles = [
    common,
    button,
    unsafeCSS(forShadow(askCss)),
    unsafeCSS(forShadow(sheetCss)),
    unsafeCSS(forShadow(own)),
  ];

  private readonly storeController = new StoreController(this, {
    ids: store => {
      const cover = this.find(store);
      return cover ? coverIds([cover]) : [];
    },
  });
  private readonly asker = new CoverAsker(this, () => this.storeController.store.t);
  private cover: CoverInputs | undefined;

  constructor() {
    super();
    // the design and `glass` as host attributes, which the kit's glass buttons and the Material action block test (button.css, sheet.css)
    new AppearanceConsumer(this);
    this.coverId = undefined;
    this.sheetId = COVER_SHEET;
  }

  private find({hass, config, names}: PanelStore): CoverInputs | undefined {
    if (!this.coverId || !hass) return undefined;
    return readCovers(hass, config, names).find(cover => cover.id === this.coverId);
  }

  protected override willUpdate(): void {
    this.cover = this.find(this.storeController.store);
    this.asker.checkCovers(this.cover ? [this.cover] : []);
  }

  protected override render() {
    const {cover} = this;
    if (!cover) return nothing;
    const {t} = this.storeController.store;
    const view = coverSheet(cover, this.asker.overlay, t);
    const gated = familyOf(cover.deviceClass) === 'gated';
    return html`<hp-sheet
        .open=${true}
        .icon=${gated ? 'door' : 'sun'}
        .color=${gated ? 'var(--m-purple)' : 'var(--m-blue)'}
        .heading=${view.heading}
        .closeLabel=${t('devices.close')}
        @sheet-close=${this.dismiss}
      >
        <div slot="sub">${view.state}</div>
        <slot name="history"></slot>
        <div class="dacts">
          ${repeat(
            view.actions,
            a => a.action,
            a =>
              html`<button
                type="button"
                class="btn-clear"
                data-action=${a.action}
                ?disabled=${!a.enabled}
                @click=${() => this.asker.act(cover, a.action)}
              >
                ${a.label}
              </button>`,
          )}
        </div>
        ${
          view.position
            ? html`<div class="dslide" data-slider="position">
                <span>${view.position.label}<b>${view.position.value} %</b></span>
                <hp-slider
                  .value=${view.position.value}
                  .detents=${COVER_DETENT}
                  .label=${view.position.label}
                  .valueText=${`${view.position.value} %`}
                  ?disabled=${!view.position.enabled}
                  @slider-change=${(e: CustomEvent<SliderDetail>) => this.slide(e, cover, view.position?.value ?? 0)}
                ></hp-slider>
              </div>`
            : nothing
        }
        ${
          view.tilt
            ? html`<div class="dslide" data-slider="tilt">
                <span>${view.tilt.label}<b>${view.tilt.value} %</b></span>
                <hp-slider
                  .value=${view.tilt.value}
                  .detents=${COVER_DETENT}
                  .label=${view.tilt.label}
                  .valueText=${`${view.tilt.value} %`}
                  ?disabled=${!view.tilt.enabled}
                  @slider-change=${(e: CustomEvent<SliderDetail>) => this.asker.tilt(cover, Number(e.detail.value))}
                ></hp-slider>
              </div>`
            : nothing
        }
      </hp-sheet>
      ${this.asker.render()}`;
  }

  protected override updated(): void {
    // a cover Home Assistant no longer lists has no sheet to show: the host is asked to close it
    if (!this.cover && this.coverId && this.storeController.store.hass) this.dismiss();
  }

  /** A slide to a position; when it asks first, the slider goes back to where the cover is, and moves only if the question is answered Open. */
  private slide(event: CustomEvent<SliderDetail>, cover: CoverInputs, shown: number): void {
    if (this.asker.position(cover, Number(event.detail.value))) (event.target as HpSlider).value = shown;
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(this.sheetId));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-cover-sheet': CoverSheet;
  }
}

if (!customElements.get('hp-cover-sheet')) customElements.define('hp-cover-sheet', CoverSheet);
