// <hp-status-popup>: the Status popup under the header: one card per running activity, then the Status block (the checks' rows and the phrases of what is fine).
// Pattern: humble object (Meszaros, xUnit Test Patterns) placing `liveModel`'s popup in the legacy `renderAttention()`'s markup; an item with a page of Home Assistant's is a link, in the top window, as the Security page's Add UniFi Protect is (`camera-card.ts`); it is the shell's popup box
// (`.pop`, the shell opens and closes it as the popup `live.status`, before the settings in Escape's order) and wears `la` while it holds cards, as the legacy box did.
// An item that carries a `go` (the network's, spec 28) is a button: it asks the shell to close the popup (`SheetDismissEvent`, as an activity card's Open does) and then for the tab (`TabSelectEvent`, ADR 0017: the feature asks, it never imports the shell).
// Must not: read an entity or the clock but through `LiveReading`, word a string, import the shell, or open or close itself (the shell binds `open` and `hidden`).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import './activity-card.ts'; // defines <hp-activity-card>
import type {CheckItem} from './checks.ts';
import {INITIAL_LIVE_STATE} from './done.ts';
import type {LiveViewModel} from './model.ts';
import {LiveReading} from './reading.ts';
import ownCss from './status-popup.element.css?inline';
import {STATUS_SHEET} from './sheets.ts';
import {SheetDismissEvent, TabSelectEvent} from '../../ui/events.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {ico} from '../../ui/icons.ts';
import {common, list} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class StatusPopup extends LitElement {
  static override properties = {open: {type: Boolean}};
  /** Bound by the shell to whether it keeps the Status checks open: closed, it draws nothing and asks for no history. */
  declare open: boolean;

  static override styles = [common, list, unsafeCSS(forShadow(ownCss))];

  private readonly appearance = new AppearanceConsumer(this);
  private readonly reading = new LiveReading(this, {active: () => this.open});
  private popup: LiveViewModel['popup'] | null = null;

  constructor() {
    super();
    this.open = false;
  }

  // the popup draws no pill, so it reads from the first state: its cards and checks do not depend on what the pill kept
  protected override willUpdate(): void {
    this.popup = this.open
      ? (this.reading.model(INITIAL_LIVE_STATE, this.appearance.value?.compact === true)?.popup ?? null)
      : null;
    this.classList.toggle('la', !!this.popup?.activities.length);
  }

  protected override render() {
    const {popup} = this;
    if (!popup) return nothing;
    const {activities, status} = popup;
    return html`<div class="list">
      ${repeat(
        activities,
        card => card.key,
        card => html`<hp-activity-card .view=${card} .ring=${card.ring}></hp-activity-card>`,
      )}
      <div class="lstat">
        <div class="top"><span class="lbl">${status.label}</span><span class="right">${status.right}</span></div>
        ${
          status.empty === null
            ? html`<div class="att">${status.items.map(item => this.row(item))}</div>`
            : html`<div class="muted" style="font-size:14px">${status.empty}</div>`
        }
        <div class="clear">${status.clear.map(phrase => html`<span>${phrase}</span>`)}</div>
      </div>
    </div>`;
  }

  // a row that leads to a page of Home Assistant's own is a link (spec 49), one that asks for a tab is a button (spec 28), the rest is words only
  private row({level, title, line, href, go}: CheckItem) {
    const body = html`<span class="ic acc ${level}" style="--acc:var(--${level})">!</span>
      <div><b>${title}</b><span>${line}</span></div>`;
    if (href)
      return html`<a class="arow link" href=${href} target="_top">
        ${body}
        <span class="go">${ico('chev', 18)}</span>
      </a>`;
    if (!go) return html`<div class="arow">${body}</div>`;
    return html`<button type="button" class="arow" data-go=${go.tab} @click=${() => this.onGo(go.tab)}>
      ${body}
    </button>`;
  }

  // the popup closes first, as the shell's popup does for a sheet or a tab it hands the screen to; then the shell shows the tab and puts the focus in its view (WCAG 2.4.3)
  private onGo(tab: NonNullable<CheckItem['go']>['tab']): void {
    this.dispatchEvent(new SheetDismissEvent(STATUS_SHEET));
    this.dispatchEvent(new TabSelectEvent(tab));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-status-popup': StatusPopup;
  }
}

if (!customElements.get('hp-status-popup')) customElements.define('hp-status-popup', StatusPopup);
