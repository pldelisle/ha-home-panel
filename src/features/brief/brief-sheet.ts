// <hp-brief-sheet>: the Morning brief (spec 34, ADR 0062): the kit's <hp-sheet> titled "Morning brief", with Today's lines and While you slept as two headed lists of the kit's status rows.
// It closes itself `BRIEF_CLOSE_MS` after it opens, unless a pointer or a key goes down inside it, or the focus moves inside it after the sheet's own first focus on Close: then it stays until closed.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `readBrief` and `briefModel`, composing <hp-sheet> for its chrome; a store controller on `briefIds` (ADR 0012), the shell's daily
// forecast by context (ADR 0030); the close is a timer behind the core's `Timers` seam, so a test moves a clock instead of waiting. Properties down (`open`), events up (`sheet-close`).
// Must not: decide when the brief is due or remember that it was shown (the shell does), act on anything, word a line (the rules do), listen for Escape (the sheet host does), or call the API client.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import ownCss from './brief-sheet.element.css?inline';
import {briefIds} from './ids.ts';
import {readBrief, sleptSubjects} from './inputs.ts';
import {BriefHistory} from './loader.ts';
import {briefModel, type BriefModel} from './model.ts';
import type {BriefLine} from './today.ts';
import type {ForecastEntry} from '../../core/ha.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {registriesOf} from '../../core/registry.ts';
import {PLATFORM_TIMERS, type Timers} from '../../core/timing.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {forecastContext, statisticsCacheContext} from '../../ui/contexts.ts';
import {ico} from '../../ui/icons.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common, list} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** The brief leaves by itself this long after it opens, unless it was touched: long enough to read the night's list. */
export const BRIEF_CLOSE_MS = 30_000;

/** Each line's tint, by the rule that made it: the colour of its subject elsewhere in the panel. */
const TINT: Readonly<Record<string, string>> = {
  weather: 'var(--c-home)',
  temperatures: 'var(--c-heat)',
  car: 'var(--c-ev)',
  challenge: 'var(--warn)',
  events: 'var(--m-purple)',
  sunset: 'var(--m-amber)',
  doors: 'var(--c-home)',
  people: 'var(--m-teal)',
  water: 'var(--c-wh)',
  low: 'var(--m-blue)',
};

export class BriefSheet extends LitElement {
  static override properties = {open: {type: Boolean, reflect: true}};
  /** On screen: the shell binds it to the sheet host's `isOpen`. Opening starts the close's timer. */
  declare open: boolean;

  static override styles = [common, list, unsafeCSS(forShadow(ownCss))];

  /** The clock the close runs on; a test passes its own. */
  timers: Timers = PLATFORM_TIMERS;

  private readonly storeController = new StoreController(this, {ids: store => briefIds(store)});
  // `design`, `glass` and `compact` as host attributes, which the kit's list rules and the element's own test
  private readonly appearance = new AppearanceConsumer(this);
  private forecast: readonly ForecastEntry[] = [];
  private cache: StatisticsCache | undefined;
  private readonly history: BriefHistory;
  private model: BriefModel | null = null;
  private closing: unknown = null;
  /** The sheet's own first focus (Close, as every sheet's) is not the person's: it does not keep the brief. */
  private ownFocus = true;

  constructor() {
    super();
    this.open = false;
    // the panel's one cache (ADR 0028), asked for before the history's controller so its first update finds it
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    this.history = new BriefHistory(
      this,
      () => {
        const {store} = this.storeController;
        return {cache: this.cache as StatisticsCache, store, fmt: store.fmt};
      },
      () => {
        const {hass, config, names} = this.storeController.store;
        return hass ? sleptSubjects(hass.states, registriesOf(hass), config, names) : [];
      },
    );
    new ContextConsumer(this, {
      context: forecastContext,
      subscribe: true,
      callback: forecast => {
        this.forecast = forecast;
        this.requestUpdate();
      },
    });
    this.addEventListener('pointerdown', this.hold);
    this.addEventListener('keydown', this.hold);
    this.addEventListener('focusin', this.focused);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stopClosing();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open')) {
      this.stopClosing();
      if (this.open) {
        this.ownFocus = true;
        this.closing = this.timers.set(() => {
          this.closing = null;
          this.dispatchEvent(new CustomEvent('sheet-close', {bubbles: true, composed: true}));
        }, BRIEF_CLOSE_MS);
      }
    }
    const {hass, config, names, fmt, t} = this.storeController.store;
    if (!this.open || !hass) {
      this.model = null;
      return;
    }
    const inputs = readBrief(hass.states, registriesOf(hass), config, names, {
      now: Date.now(),
      fmt,
      location: hass.config,
      forecast: this.forecast,
    });
    this.model = briefModel(
      inputs,
      {history: this.history.data, failed: this.history.failed, sleepFrom: config.brief.sleepFrom},
      {t, fmt},
    );
  }

  /** The history is read while the brief is on screen. */
  get active(): boolean {
    return this.open;
  }

  protected override render() {
    const {t} = this.storeController.store;
    return html`<hp-sheet
      .open=${this.open}
      .icon=${'sunup'}
      .color=${'var(--c-home)'}
      .heading=${t('brief.title')}
      .closeLabel=${t('brief.close')}
    >
      ${this.model ? this.renderBody(this.model) : nothing}
    </hp-sheet>`;
  }

  private renderBody({today, slept, quiet}: BriefModel) {
    const {t} = this.storeController.store;
    return html`<div class="body">
      <section class="part" aria-labelledby="brief-today">
        <h3 class="part-heading" id="brief-today">${t('brief.today')}</h3>
        <ul class="att lines">
          ${today.map(line => this.row(line))}
        </ul>
      </section>
      <section class="part" aria-labelledby="brief-slept" aria-busy=${'loading' in slept ? 'true' : 'false'}>
        <h3 class="part-heading" id="brief-slept">${t('brief.slept')}</h3>
        ${
          'lines' in slept && !quiet
            ? html`<ul class="att lines">
                ${slept.lines.map(line => this.row(line))}
              </ul>`
            : html`<p class="message" data-slept=${quiet ? 'quiet' : 'loading' in slept ? 'loading' : 'unavailable'}>
                ${t(quiet ? 'brief.quiet' : 'loading' in slept ? 'brief.slept.loading' : 'brief.unavailable')}
              </p>`
        }
      </section>
    </div>`;
  }

  private row({key, icon, label, value, note}: BriefLine) {
    return html`<li class="arow" data-line=${key}>
      <span class="ic acc" style="--acc:${TINT[key.split(':')[0]] ?? 'var(--fg2)'}">${ico(icon, 18)}</span>
      <div><span class="k">${label}</span><b class="v">${value}</b>${note ? html`<span>${note}</span>` : nothing}</div>
    </li>`;
  }

  // a touch or a key inside the sheet keeps it until it is closed
  private readonly hold = (): void => this.stopClosing();

  // the focus moving inside the sheet keeps it too, except the sheet's own first focus on Close, which every sheet gives
  private readonly focused = (): void => {
    if (this.ownFocus) this.ownFocus = false;
    else this.stopClosing();
  };

  private stopClosing(): void {
    if (this.closing !== null) this.timers.clear(this.closing);
    this.closing = null;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-brief-sheet': BriefSheet;
  }
}

if (!customElements.get('hp-brief-sheet')) customElements.define('hp-brief-sheet', BriefSheet);
