// <hp-car-departure>: the Car's departure sheet (owner, 2026-12-08 and 2026-12-09: set the times as Ford's app does, the Apple way). The switch for all departure times leads; while it is on, the week
// as a small calendar (each day and the times that leave on it), each time Ford saved as a row (the time, its days, a chevron) that opens its editor, and a row that adds one; off, a line says what
// turning it on does (HIG, Toggles: what a switch governs shows while it is on). The editor is the Clock app's alarm editor: a sheet with Cancel and Save, the time as an inline wheel, Repeat (a row
// that opens the days as a checkmark list on a page of the same sheet, with Back), Cabin as a pop-up menu, and Delete departure as the last row while another time is left. It starts from values
// that save (weekdays, the cabin picked last or Medium), so Save works from the first tap; only a time with no day waits, and says so.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `departureControls` and `departureEditor`, the model's pure views; the draft is its state, edited locally, validated and sent once
// (a form draft: Fowler's Unit of Work in miniature), begun when a row or Add opens the editor and dropped when it closes; the cabin picked last is kept, since Ford does not report it.
// The editor is a native `<dialog>` (ADR 0036): Cancel, Save or Escape close it (Escape on the Repeat page goes Back), never a tap on the backdrop, which would drop the draft.
// Must not: read an entity or the clock (the inputs and the model did), build a command by hand (commands.ts does), send a draft that `validate` refuses, or keep the draft anywhere else.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {createRef, ref, type Ref} from 'lit/directives/ref.js';
import {repeat} from 'lit/directives/repeat.js';
import ownCss from './car-departure.element.css?inline';
import {deleteDeparture, saveSchedule, toggleDeparture} from './commands.ts';
import {departureControls, departureEditor, type DepartureEditorView, type DepartureView} from './controls.ts';
import dialogCss from './dialog.css?inline';
import type {CarFeatureInputs} from './inputs.ts';
import {
  DEFAULT_CABIN,
  draftFromDeparture,
  newDraft,
  toggleDay,
  validate,
  withFiveMinutes,
  type CabinTemperature,
  type ScheduleDraft,
} from './schedule.ts';
import type {Command} from '../../core/commands.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {dialogLook, stopEscape} from '../../ui/dialogs.ts';
import {ico} from '../../ui/icons.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {SwitchChangeDetail} from '../../ui/switch.ts';
import type {TimeWheelChangeDetail} from '../../ui/time-wheel.ts';
import '../../ui/switch.ts'; // defines <hp-switch>
import '../../ui/time-wheel.ts'; // defines <hp-time-wheel>

/** A time with its am or pm on a breakable space, so a narrow calendar column wraps it there and not inside the digits (formatters join them with a no-break space). */
const breakable = (time: string): string => time.replace(/[\u00a0\u202f]/g, ' ');

export class CarDeparture extends LitElement {
  static override properties = {inputs: {attribute: false}};
  /** What the pane read: the car, the charger and the car's entities. */
  declare inputs: CarFeatureInputs | undefined;

  static override styles = [common, dialogLook, unsafeCSS(forShadow(dialogCss)), unsafeCSS(forShadow(ownCss))];

  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private readonly editor: Ref<HTMLDialogElement> = createRef();
  // The draft: what the person edits and has not sent, begun when the editor opens; `editing` is the row it began from (null for a new time).
  private draft: ScheduleDraft | null = null;
  private editing: number | null = null;
  // the editor's page: the time, Repeat and Cabin, or the days of Repeat
  private page: 'main' | 'repeat' = 'main';
  // the cabin picked last: Ford does not report a saved time's, so the next editor starts from it
  private lastTemp: CabinTemperature | null = null;
  private view: DepartureView | null = null;

  constructor() {
    super();
    this.inputs = undefined;
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.draft = null;
    this.editing = null;
  }

  protected override willUpdate(): void {
    const {inputs} = this;
    const {t, fmt} = this.storeController.store;
    this.view = inputs ? departureControls(inputs, {t, fmt, overlay: this.overlay}) : null;
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {all} = view;
    return html`<div class="list">
        <div class="lrow">
          <span class="lbl">${all.label}</span>
          <hp-switch
            .checked=${all.on}
            .disabled=${all.disabled}
            .label=${all.label}
            @change=${(e: CustomEvent<SwitchChangeDetail>) =>
              this.ask(toggleDeparture(view.car, e.detail.checked), e.detail.checked)}
          ></hp-switch>
        </div>
      </div>
      ${view.showTimes ? this.renderTimes(view) : html`<p class="foot">${view.offFoot}</p>`}
      <dialog class="dsheet" ${ref(this.editor)} aria-labelledby="dt" @cancel=${this.cancel} @keydown=${stopEscape}>
        ${this.draft ? this.renderEditor(this.draft) : nothing}
      </dialog>`;
  }

  // while the switch is on: the week as a calendar, then the times and Add
  private renderTimes(view: DepartureView) {
    return html`${
        view.times.length
          ? html`<div class="week" role="list">
              ${view.week.map(
                ({day, name, times}) =>
                  html`<div class="wday" role="listitem" ?data-on=${times.length > 0} data-day=${day}>
                    <span class="wname">${name}</span>
                    ${times.length ? times.map(time => html`<span class="wtime">${breakable(time)}</span>`) : html`<span class="wnone" aria-hidden="true">–</span>`}
                  </div>`,
              )}
            </div>`
          : nothing
      }
      <div class="list">
        ${repeat(
          view.times,
          ({index}) => index,
          row =>
            html`<button
              type="button"
              class="lrow time"
              aria-haspopup="dialog"
              aria-label=${row.label}
              @click=${() => this.openEditor(row.index)}
            >
              <span class="mark" aria-hidden="true"></span>
              <span class="tx"><b>${row.time}</b><small>${row.days}</small></span>
              <span class="chev" aria-hidden="true">${ico('chev', 18)}</span>
            </button>`,
        )}
        ${view.times.length ? nothing : html`<div class="lrow empty">${view.empty}</div>`}
        <button type="button" class="lrow add" aria-haspopup="dialog" @click=${() => this.openEditor(null)}>
          <span class="plus" aria-hidden="true">${ico('plus', 18)}</span><span class="lbl">${view.add}</span>
        </button>
      </div>`;
  }

  private renderEditor(draft: ScheduleDraft) {
    const {t, fmt} = this.storeController.store;
    const editor = departureEditor(draft, this.editing, this.view?.times.length ?? 0, {t, fmt});
    if (this.page === 'repeat') return this.renderRepeat(editor);
    return html`<div class="nav">
        <button type="button" class="dbtn l" @click=${this.cancel}>${editor.cancel}</button>
        <h4 id="dt" tabindex="-1" .autofocus=${true}>${editor.title}</h4>
        <button type="button" class="dbtn prim r" ?disabled=${!editor.canSave} @click=${this.save}>
          ${editor.save}
        </button>
      </div>
      <div class="sb">
        <hp-time-wheel
          .value=${editor.wheel.value}
          .twelve=${editor.wheel.twelve}
          .step=${5}
          .words=${editor.wheel.words}
          @change=${(e: CustomEvent<TimeWheelChangeDetail>) => {
            e.stopPropagation();
            const {value} = e.detail;
            this.edit(d => ({...d, time: value}));
          }}
        ></hp-time-wheel>
        <div class="list">
          <button type="button" class="lrow nav-row" @click=${this.openRepeat}>
            <span class="lbl">${editor.repeat.label}</span><span class="val">${editor.repeat.value}</span>
            <span class="chev" aria-hidden="true">${ico('chev', 18)}</span>
          </button>
          <label class="lrow pick">
            <span class="lbl">${editor.cabin.label}</span>
            <span class="val" aria-hidden="true">${editor.cabin.shown}</span>
            <span class="chev updown" aria-hidden="true">${ico('chev', 14)}${ico('chev', 14)}</span>
            <select
              class="cabin"
              aria-label=${editor.cabin.label}
              @change=${(e: Event) => {
                const temp = (e.target as HTMLSelectElement).value as CabinTemperature;
                this.lastTemp = temp;
                this.edit(d => ({...d, temp}));
              }}
            >
              ${editor.cabin.options.map(
                option =>
                  html`<option value=${option.value} ?selected=${option.value === editor.cabin.chosen}>
                    ${option.label}
                  </option>`,
              )}
            </select>
          </label>
        </div>
        <p class="foot">${editor.reason ? html`<b>${editor.reason}.</b> ` : nothing}${editor.foot}</p>
        ${
          editor.delete
            ? html`<div class="list">
                <button type="button" class="lrow del" @click=${this.deleteTime}>${editor.delete}</button>
              </div>`
            : nothing
        }
      </div>`;
  }

  // the Repeat page: Back, the title, and the seven days as a checkmark list (the Clock app's Repeat)
  private renderRepeat(editor: DepartureEditorView) {
    return html`<div class="nav">
        <button type="button" class="dbtn l back" @click=${this.closeRepeat}>
          <span class="chev l" aria-hidden="true">${ico('chev', 16)}</span>${editor.repeat.back}
        </button>
        <h4 id="dt" tabindex="-1">${editor.repeat.label}</h4>
        <span></span>
      </div>
      <div class="sb">
        <div class="list" role="group" aria-label=${editor.repeat.label}>
          ${repeat(
            editor.repeat.days,
            ({day}) => day,
            ({day, name, checked}) =>
              html`<button
                type="button"
                class="lrow"
                role="checkbox"
                aria-checked=${checked ? 'true' : 'false'}
                @click=${() => this.edit(d => toggleDay(d, day))}
              >
                <span class="lbl">${name}</span><span class="chk">${checked ? ico('check', 20) : nothing}</span>
              </button>`,
          )}
        </div>
      </div>`;
  }

  private readonly openRepeat = (): void => {
    this.page = 'repeat';
    this.requestUpdate();
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('#dt')?.focus());
  };

  private readonly closeRepeat = (): void => {
    this.page = 'main';
    this.requestUpdate();
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector('hp-time-wheel')?.reveal();
      this.renderRoot.querySelector<HTMLElement>('.nav-row')?.focus();
    });
  };

  // a row or Add: the draft begins from that time (or 8:00 on no day) and the editor opens
  private openEditor(index: number | null): void {
    const time = index === null ? undefined : this.inputs?.car?.departures[index];
    this.editing = time ? index : null;
    this.page = 'main';
    this.draft = time ? draftFromDeparture(time, this.lastTemp) : newDraft(this.lastTemp);
    this.requestUpdate();
    void this.updateComplete.then(() => {
      this.editor.value?.showModal();
      // the wheel was drawn in the closed dialog: scroll its columns to the time now that they have a box
      this.renderRoot.querySelector('hp-time-wheel')?.reveal();
    });
  }

  private close(): void {
    this.editor.value?.close();
    this.draft = null;
    this.editing = null;
    this.page = 'main';
    this.requestUpdate();
  }

  // Cancel (the button, Escape): nothing is sent, the draft is dropped and the sheet closes
  private readonly cancel = (e?: Event): void => {
    e?.preventDefault();
    // Escape on the Repeat page goes back to the editor, as Back does
    if (e?.type === 'cancel' && this.page === 'repeat') {
      this.closeRepeat();
      return;
    }
    this.close();
  };

  // Save: once `validate` allows it (the button waits until then); the time is rounded to Ford's five-minute steps, sent once, and the sheet closes
  private readonly save = (): void => {
    const {draft} = this;
    if (!draft || validate(draft)) return;
    const {t, fmt} = this.storeController.store;
    const sent = withFiveMinutes(draft);
    this.close();
    void this.commands.run(saveSchedule(sent, {fmt, t}));
  };

  // Delete: the times left are saved without this one, with the cabin picked; the only time turns the departure switch off, since the integration cannot save an empty schedule
  private readonly deleteTime = (): void => {
    const {draft, editing} = this;
    const ref = this.inputs?.ref;
    const times = this.inputs?.car?.departures ?? [];
    if (!draft || editing === null || !ref) return;
    const rest = times.filter((_, i) => i !== editing);
    this.close();
    if (rest.length) void this.commands.run(deleteDeparture(rest, draft.temp ?? DEFAULT_CABIN));
    else this.ask(toggleDeparture(ref, false), false);
  };

  // an edit of the draft: a new value, and the sheet draws it
  private edit(change: (draft: ScheduleDraft) => ScheduleDraft): void {
    if (this.draft) this.draft = change(this.draft);
    this.requestUpdate();
  }

  // what a tap asks for shows at once (the overlay holds it, and the row draws again) and the command is sent
  private ask(command: Command, held: unknown): void {
    void this.commands.runHolding(command, held);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-departure': CarDeparture;
  }
}

if (!customElements.get('hp-car-departure')) customElements.define('hp-car-departure', CarDeparture);
