// <hp-car-departure>: the Car's departure sheet laid out as Ford's own app lays it out (owner, 2026-12-08): the switch for all departure times, each time Ford saved as a row (the time, its days,
// a chevron) that opens its editor, and a row that adds one. The editor is a sheet with Cancel and Save: "Depart by" as a time wheel, the days as seven chips, the cabin temperature as a menu,
// and Delete for a saved time while another is left; Save waits, and says why, until `validate` allows it.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `departureControls` and `departureEditor`, the model's pure views; the draft is its state, edited locally, validated and sent once
// (a form draft: Fowler's Unit of Work in miniature), begun when a row or Add opens the editor and dropped when it closes; the cabin picked last is kept, since Ford does not report it.
// The editor is a native `<dialog>` (ADR 0036): Cancel, Save or Escape close it, never a tap on the backdrop, which would drop the draft.
// Must not: read an entity or the clock (the inputs and the model did), build a command by hand (commands.ts does), send a draft that `validate` refuses, or keep the draft anywhere else.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {createRef, ref, type Ref} from 'lit/directives/ref.js';
import {repeat} from 'lit/directives/repeat.js';
import ownCss from './car-departure.element.css?inline';
import {deleteDeparture, saveSchedule, toggleDeparture} from './commands.ts';
import {departureControls, departureEditor, type DepartureView} from './controls.ts';
import dialogCss from './dialog.css?inline';
import type {CarFeatureInputs} from './inputs.ts';
import {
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
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {SwitchChangeDetail} from '../../ui/switch.ts';
import type {TimeWheelChangeDetail} from '../../ui/time-wheel.ts';
import '../../ui/switch.ts'; // defines <hp-switch>
import '../../ui/time-wheel.ts'; // defines <hp-time-wheel>

export class CarDeparture extends LitElement {
  static override properties = {inputs: {attribute: false}};
  /** What the pane read: the car, the charger and the car's entities. */
  declare inputs: CarFeatureInputs | undefined;

  static override styles = [common, button, dialogLook, unsafeCSS(forShadow(dialogCss)), unsafeCSS(forShadow(ownCss))];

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
      </div>
      <dialog class="dsheet" ${ref(this.editor)} aria-labelledby="dt" @cancel=${this.cancel} @keydown=${stopEscape}>
        ${this.draft ? this.renderEditor(this.draft) : nothing}
      </dialog>`;
  }

  private renderEditor(draft: ScheduleDraft) {
    const {t, fmt} = this.storeController.store;
    const editor = departureEditor(draft, this.editing, this.view?.times.length ?? 0, {t, fmt});
    return html`<div class="nav">
        <button type="button" class="dbtn l" @click=${this.cancel}>${editor.cancel}</button>
        <h4 id="dt" tabindex="-1" .autofocus=${true}>${editor.title}</h4>
        <button type="button" class="dbtn prim r" ?disabled=${!editor.canSave} @click=${this.save}>
          ${editor.save}
        </button>
      </div>
      <div class="sb">
        <div class="gl">${editor.departBy}</div>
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
        <div class="days" role="group" aria-label=${editor.daysLabel}>
          ${repeat(
            editor.days,
            ({day}) => day,
            ({day, chip, name, chosen}) =>
              html`<button
                type="button"
                class="day"
                aria-pressed=${chosen ? 'true' : 'false'}
                @click=${() => this.edit(d => toggleDay(d, day))}
              >
                <span aria-hidden="true">${chip}</span><span class="vh">${name}</span>
              </button>`,
          )}
        </div>
        <div class="gl">${editor.climate}</div>
        <div class="list">
          <label class="lrow pick">
            <span class="ftx"><small>${editor.cabin.label}</small><b aria-hidden="true">${editor.cabin.shown}</b></span>
            <span class="chev down" aria-hidden="true">${ico('chev', 18)}</span>
            <select
              class="cabin"
              @change=${(e: Event) => {
                const temp = (e.target as HTMLSelectElement).value as CabinTemperature;
                this.lastTemp = temp;
                this.edit(d => ({...d, temp}));
              }}
            >
              <option value="" ?selected=${editor.cabin.chosen === undefined} disabled>${editor.cabin.choose}</option>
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
            ? html`<div class="del">
                <button
                  type="button"
                  class="btn-destructive"
                  ?disabled=${!editor.delete.enabled}
                  @click=${this.deleteTime}
                >
                  ${editor.delete.label}
                </button>
              </div>`
            : nothing
        }
      </div>`;
  }

  // a row or Add: the draft begins from that time (or 8:00 on no day) and the editor opens
  private openEditor(index: number | null): void {
    const time = index === null ? undefined : this.inputs?.car?.departures[index];
    this.editing = time ? index : null;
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
    this.requestUpdate();
  }

  // Cancel (the button, Escape): nothing is sent, the draft is dropped and the sheet closes
  private readonly cancel = (e?: Event): void => {
    e?.preventDefault();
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

  // Delete: the times left are saved without this one, with the cabin picked (Delete waits for one)
  private readonly deleteTime = (): void => {
    const {draft, editing} = this;
    const times = this.inputs?.car?.departures ?? [];
    if (!draft?.temp || editing === null) return;
    const rest = times.filter((_, i) => i !== editing);
    if (!rest.length) return;
    this.close();
    void this.commands.run(deleteDeparture(rest, draft.temp));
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
