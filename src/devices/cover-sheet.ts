// <hp-cover-sheet>: one cover's sheet: its state, Open, Stop and Close, a position slider and a tilt slider, each only when the cover has it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `coverSheet`, the pure view; `CoverAsker` runs the commands and asks before a garage door opens (ADR 0023, ADR 0036).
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
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class CoverSheet extends LitElement {
  static override properties = {coverId: {}};
  /** Which cover: the id the tile asked for, bound by the pane from the sheet host's detail. */
  declare coverId: string | undefined;

  static override styles = [
    common,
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
    this.coverId = undefined;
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
        <div class="dacts">
          ${repeat(
            view.actions,
            a => a.action,
            a =>
              html`<button
                type="button"
                class="dact"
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
            ? html`<label class="dslide" data-slider="position"
                ><span>${view.position.label}<b>${view.position.value} %</b></span
                ><input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  .value=${String(view.position.value)}
                  ?disabled=${!view.position.enabled}
                  @change=${(e: Event) => this.slide(e, cover, view.position?.value ?? 0)}
              /></label>`
            : nothing
        }
        ${
          view.tilt
            ? html`<label class="dslide" data-slider="tilt"
                ><span>${view.tilt.label}<b>${view.tilt.value} %</b></span
                ><input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  .value=${String(view.tilt.value)}
                  ?disabled=${!view.tilt.enabled}
                  @change=${(e: Event) => this.asker.tilt(cover, Number((e.target as HTMLInputElement).value))}
              /></label>`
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
  private slide(event: Event, cover: CoverInputs, shown: number): void {
    const input = event.target as HTMLInputElement;
    if (this.asker.position(cover, Number(input.value))) input.value = String(shown);
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(COVER_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-cover-sheet': CoverSheet;
  }
}

if (!customElements.get('hp-cover-sheet')) customElements.define('hp-cover-sheet', CoverSheet);
