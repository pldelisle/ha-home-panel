// <hp-time-wheel>: the kit's time of day as a wheel, as iOS's picker and Ford's own app draw "Depart by": a column for the hour, one for the minutes in steps, and on a 12-hour clock
// one for the half of the day, each a scroller whose rows snap to the band in the middle. A finger scrolls or taps a row; with the keyboard each column is a spin button (WAI-ARIA Authoring
// Practices, Spinbutton: the arrows step it, Home and End go to its ends, Page Up and Page Down jump three rows).
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): `value` (`HH:MM`) down, `change` up with the time the wheel settled on; `time-wheel-math.ts` does
// the arithmetic. The owner holds the value and sets it back, and a value set from outside scrolls the columns to it without saying `change`; `reveal()` scrolls them again once the wheel is on
// screen (a closed dialog's columns have no box, so a scroll there is lost).
// Must not: hold a draft or a time anywhere but `value`, word a string (the owner gives the columns' names and the halves of the day), round a time it was given, or read the clock.
import {LitElement, html, unsafeCSS} from 'lit';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {haptic} from './haptics.ts';
import {common} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import wheelOwn from './time-wheel.element.css?inline';
import {clampRow, indexesOf, timeAt, wheelColumns, type WheelIndexes} from './time-wheel-math.ts';

/** What the wheel says when it settles on a time a person chose. */
export interface TimeWheelChangeDetail {
  value: string;
}

/** The names a screen reader hears: each column's, and the two halves of the day. */
export interface TimeWheelWords {
  hour: string;
  minute: string;
  period: string;
  am: string;
  pm: string;
}

type Column = keyof WheelIndexes;

/** One row's height in pixels, which time-wheel.element.css draws too (`--row`). */
const ROW = 40;
/** How long a column stays still before the wheel reads where it settled. */
const SETTLE_MS = 120;

export class HpTimeWheel extends LitElement {
  static override properties = {
    value: {},
    twelve: {type: Boolean},
    step: {type: Number},
    disabled: {type: Boolean, reflect: true},
    words: {attribute: false},
  };
  /** `HH:MM`, 24 hours, as a time field holds it. */
  declare value: string;
  /** Draw a 12-hour clock with a column for the halves of the day. */
  declare twelve: boolean;
  /** The minutes' step: Ford takes five. */
  declare step: number;
  declare disabled: boolean;
  declare words: TimeWheelWords;

  static override styles = [common, unsafeCSS(forShadow(wheelOwn))];

  private readonly timers = new Map<Column, number>();
  // the time the columns were last scrolled to, so a render scrolls only when the value changed
  private shownValue: string | null = null;

  constructor() {
    super();
    this.value = '08:00';
    this.twelve = false;
    this.step = 5;
    this.disabled = false;
    this.words = {hour: '', minute: '', period: '', am: 'AM', pm: 'PM'};
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.shownValue = null;
  }

  /** Scrolls the columns to the value again: an owner calls it once the wheel is on screen (a column in a closed dialog has no box to scroll). */
  reveal(): void {
    this.shownValue = null;
    this.requestUpdate();
  }

  private get columns() {
    return wheelColumns(this.twelve, this.step);
  }

  private get indexes(): WheelIndexes {
    return indexesOf(this.value, this.columns, this.step);
  }

  protected override render() {
    const columns = this.columns;
    const at = this.indexes;
    const periods = [this.words.am, this.words.pm];
    return html`<div class="wheel" ?data-twelve=${this.twelve}>
      <div class="band" aria-hidden="true"></div>
      ${this.renderColumn(
        'hour',
        columns.hours.map(h => h.label),
        at.hour,
        this.words.hour,
      )}${this.renderColumn(
        'minute',
        columns.minutes.map(m => m.label),
        at.minute,
        this.words.minute,
      )}${this.twelve ? this.renderColumn('period', periods, at.period, this.words.period) : null}
    </div>`;
  }

  private renderColumn(column: Column, labels: string[], row: number, name: string) {
    return html`<div
      class="col"
      data-col=${column}
      role="spinbutton"
      tabindex=${this.disabled ? '-1' : '0'}
      aria-label=${name}
      aria-valuemin="0"
      aria-valuemax=${labels.length - 1}
      aria-valuenow=${row}
      aria-valuetext=${labels[row] ?? ''}
      aria-disabled=${this.disabled ? 'true' : 'false'}
      @scroll=${() => this.onScroll(column)}
      @keydown=${(e: KeyboardEvent) => this.onKey(e, column, labels.length)}
    >
      ${labels.map(
        (label, i) =>
          html`<div class="it" aria-hidden="true" ?data-on=${i === row} @click=${() => this.choose(column, i)}>
            ${label}
          </div>`,
      )}
    </div>`;
  }

  // a value from outside (the owner's draft) scrolls each column to its row, at once
  protected override updated(): void {
    if (this.shownValue === this.value) return;
    this.shownValue = this.value;
    const at = this.indexes;
    for (const col of this.renderRoot.querySelectorAll<HTMLElement>('.col')) {
      const row = at[col.dataset['col'] as Column];
      col.scrollTo({top: row * ROW, behavior: 'instant'});
    }
  }

  // a column a finger moved: once it is still, the row at the band is the choice
  private onScroll(column: Column): void {
    if (this.disabled) return;
    clearTimeout(this.timers.get(column));
    this.timers.set(
      column,
      window.setTimeout(() => {
        this.timers.delete(column);
        const col = this.columnEl(column);
        if (!col) return;
        const length = col.querySelectorAll('.it').length;
        this.settle(column, clampRow(Math.round(col.scrollTop / ROW), length), false);
      }, SETTLE_MS),
    );
  }

  private onKey(e: KeyboardEvent, column: Column, length: number): void {
    if (this.disabled) return;
    const row = this.indexes[column];
    const next =
      e.key === 'ArrowUp'
        ? row - 1
        : e.key === 'ArrowDown'
          ? row + 1
          : e.key === 'PageUp'
            ? row - 3
            : e.key === 'PageDown'
              ? row + 3
              : e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? length - 1
                  : null;
    if (next === null) return;
    e.preventDefault();
    this.choose(column, clampRow(next, length));
  }

  // a tap on a row or a key: the column scrolls to the row, and the time is said
  private choose(column: Column, row: number): void {
    if (this.disabled) return;
    this.settle(column, row, true);
  }

  private settle(column: Column, row: number, scroll: boolean): void {
    const at = {...this.indexes, [column]: row};
    const value = timeAt(at, this.columns);
    if (scroll) this.columnEl(column)?.scrollTo({top: row * ROW});
    if (value === this.value) return;
    this.value = value;
    this.shownValue = value;
    haptic('selection');
    this.dispatchEvent(
      new CustomEvent<TimeWheelChangeDetail>('change', {detail: {value}, bubbles: true, composed: true}),
    );
  }

  private columnEl(column: Column): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.col[data-col="${column}"]`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-time-wheel': HpTimeWheel;
  }
}

if (!customElements.get('hp-time-wheel')) customElements.define('hp-time-wheel', HpTimeWheel);
