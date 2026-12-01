// <hp-calendar-sheet>: the house's agenda: today and the next six days, each calendar's events under its name and the day they fall on. Read only.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `calendarSheet`, the pure view; `AgendaController` asks each calendar once when the sheet opens and
// again when its entity changes (and all of them when the week moves on past midnight: a minute's tick looks), and the sheet draws what it holds.
// It listens to the calendars itself, since it is open over any tab while the pane behind it is paused, and exists only while it is open.
// Must not: read an entity but through `readCalendars`, ask Home Assistant itself, send a command (creating an event is out of scope), or open or close a sheet itself.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {AgendaController} from './calendar-agenda.ts';
import {calendarIds, calendarSheet, readCalendars, type CalendarInputs} from './calendars.ts';
import {CALENDAR_SHEET} from './sheets.ts';
import sheetCss from './sheet.css?inline';
import own from './calendar-sheet.element.css?inline';
import type {PanelStore} from '../core/store.ts';
import {TickController} from '../ui/controllers/tick.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../ui/events.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';

export class CalendarSheet extends LitElement {
  static override styles = [common, unsafeCSS(forShadow(sheetCss)), unsafeCSS(forShadow(own))];

  private readonly storeController = new StoreController(this, {
    ids: store => calendarIds(this.calendarsOf(store)),
    onChange: change => this.agenda.changed(change),
  });
  private readonly agenda = new AgendaController(this, store => this.calendarsOf(store));

  constructor() {
    super();
    // each minute the clock moves on: past midnight the week starts a day later, and the calendars are asked again
    new TickController(this, 60_000);
  }

  private calendarsOf({hass, config, names}: PanelStore): CalendarInputs[] {
    return hass ? readCalendars(hass, config, names) : [];
  }

  protected override willUpdate(): void {
    this.agenda.rolled(Date.now());
  }

  protected override render() {
    const {store} = this.storeController;
    const calendars = this.calendarsOf(store);
    if (!calendars.length) return nothing;
    const {t, fmt} = store;
    const view = calendarSheet(calendars, this.agenda.answers, Date.now(), fmt, t);
    return html`<hp-sheet
      .open=${true}
      .icon=${'cal'}
      .color=${'var(--m-blue)'}
      .heading=${view.heading}
      .closeLabel=${t('devices.close')}
      @sheet-close=${this.dismiss}
    >
      <div slot="sub">${view.range}</div>
      ${repeat(
        view.calendars,
        calendar => calendar.id,
        calendar =>
          html`<section class="cal" data-calendar=${calendar.id} aria-busy=${calendar.loading ? 'true' : 'false'}>
            <h3 class="cname">${calendar.name}</h3>
            ${calendar.line ? html`<p class="dnote cline">${calendar.line}</p>` : nothing}
            ${repeat(
              calendar.days,
              day => day.key,
              day =>
                html`<div class="cday" data-day=${day.key}>
                  <h4 class="cdayh">
                    ${day.label}${day.date ? html` <span class="cdate">${day.date}</span>` : nothing}
                  </h4>
                  <ul class="cevents">
                    ${repeat(
                      day.rows,
                      row => row.key,
                      row =>
                        html`<li class="cevent">
                          <span class="ctitle">${row.title}</span>
                          <span class="cwhen">${row.when}</span>
                          ${row.place ? html`<span class="cplace">${row.place}</span>` : nothing}
                        </li>`,
                    )}
                  </ul>
                </div>`,
            )}
          </section>`,
      )}
    </hp-sheet>`;
  }

  protected override updated(): void {
    // a house with no calendar left has no agenda to show: the host is asked to close the sheet
    if (this.storeController.store.hass && !this.calendarsOf(this.storeController.store).length) this.dismiss();
  }

  private readonly dismiss = (event?: Event): void => {
    event?.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(CALENDAR_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-calendar-sheet': CalendarSheet;
  }
}

if (!customElements.get('hp-calendar-sheet')) customElements.define('hp-calendar-sheet', CalendarSheet);
