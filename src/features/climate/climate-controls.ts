// <hp-climate-controls>: what a person sets in the Climate detail: the heat pump's mode, target, fan, preset and louvers; the house's "set every room" with its two buttons, which ask in a dialog before they change every room; a room's setpoint and quick buttons, and for an admin its Picture row.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `ControlsView`: it switches on `kind` and computes nothing but the next setpoint (commands.ts). A tap shows its value at once in the panel's overlay and runs a
// `Command` through the kit's `CommandRunner` (ADR 0023), through `ControlSender`: a setpoint waits 1,100 ms for the taps to stop, a mode goes now. The two questions are the kit's `<hp-dialog>` (ADR 0036), opened by `asking`;
// `<hp-seg>` and `<hp-stepper>` are the kit's controls.
// Under Liquid Glass (spec 43, Controls 9) the groups are toned by the unit's mode (`tone`: heat orange, cool blue, none for an automatic unit that is idle), a choice of four or fewer louver positions is a group too (more stay a select),
// "Set all" is `.btn-tint` in heat's tone, "All off" and the room's quick buttons are `.btn-clear` (the one that is on is `.btn-tint`), and a setpoint's figure takes the tone's ink; Material keeps its controls.
// Beside the stepper the glass kit gives a room's setpoint and the heat pump's target a slider (spec 43, Controls 13): `<hp-slider>` toned by the unit, the temperature it reads now marked on its scale, a tick at each step, labelled "Target · 21°".
// Must not: read an entity or the store's states (the view has what it needs), build a command by hand (commands.ts does), word a question (the model does), send a setpoint per tap, send "all rooms" before its dialog's button, keep a thermostat's value (the overlay does), or save a picture (it says `picture-change`; the pane saves).
import {LitElement, html, nothing, unsafeCSS, type TemplateResult} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {DASH} from '../../core/figures.ts';
import type {HeaterPicture} from '../../core/ha.ts';
import {isHeaterPicture} from '../../core/system-data.ts';
import {FROST_GUARD} from '../../providers/power.ts';
import controlsOwn from './climate-controls.element.css?inline';
import {
  ALL_ROOMS,
  hpFan,
  hpMode,
  hpPreset,
  hpSwing,
  hpSwingHorizontal,
  hpSwingVertical,
  hpTemperature,
  nextSetpoint,
  quickSetpoint,
  SETPOINT_STEP,
  setAllRooms,
  setRoomTemperature,
} from './commands.ts';
import {temperature, temperatureFigure} from '../../core/i18n/format.ts';
import {ControlSender} from './sender.ts';
import type {ClimateTone} from './tone.ts';
import type {AskView, Bounded, ControlOption, ControlsView, PictureView} from './model.ts';
import type {Command} from '../../core/commands.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/dialog.ts'; // defines <hp-dialog>
import '../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail, SegOption} from '../../ui/seg.ts';
import '../../ui/slider.ts'; // defines <hp-slider>
import type {SliderDetail} from '../../ui/slider.ts';
import '../../ui/stepper.ts'; // defines <hp-stepper>
import type {StepDetail} from '../../ui/stepper.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {SEG_TONE} from './seg-tone.ts';

/** What a tap on the Picture row says upward (`picture-change`, bubbling and composed): the room's item key and the picture chosen for it; the pane saves it. */
export interface PictureChange {
  key: string;
  picture: HeaterPicture;
}

type Hp = Extract<ControlsView, {kind: 'hp'; offline?: false}>;
type House = Extract<ControlsView, {kind: 'house'}>;
type Room = Extract<ControlsView, {kind: 'room'; offline?: false}>;

/** The two buttons of "all rooms": each asks first, in a dialog of its own. */
type AllKey = 'allset' | 'alloff';

/** A louver choice of at most this many positions is a group of buttons; a unit with more keeps the select, so the controls do not grow. */
const LOUVER_GROUP_MAX = 4;
const segOptions = (options: readonly ControlOption[]): SegOption[] =>
  options.map(({value, label}) => ({value, label}));
/** The word an option says its value with (the toast says it in lower case), or the value itself for one the unit offers that the options lack. */
const wordOf = (options: readonly ControlOption[], value: string): string =>
  options.find(option => option.value === value)?.label ?? value;
const chosen = (options: readonly ControlOption[]): string | undefined => options.find(({checked}) => checked)?.value;

export class ClimateControls extends LitElement {
  static override properties = {
    view: {attribute: false},
    dial: {type: Boolean, reflect: true},
    allSetpoint: {state: true},
    asking: {state: true},
  };
  /** The model's controls for what the detail shows; the element draws it and changes nothing in it. */
  declare view: ControlsView | undefined;
  /** The detail above has the dial (the phone's, and a tablet's full-screen sheet), which sets a room's setpoint and the heat pump's target: their steppers and sliders are not drawn here. */
  declare dial: boolean;
  /** The "set every room" stepper's value: the element's own state, until the person moves it. */
  declare allSetpoint: number;
  /** The question on screen, if any: the dialog that is open. */
  declare private asking: AllKey | null;

  // The kit's pill button; the element's own rules, its `:host`, the labels, the lines of controls, the quick buttons and the louvers' select, are in climate-controls.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(controlsOwn))];

  // the catalog and the formatters; no entity, so no state change reaches the element
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly sender = new ControlSender(this, {overlay: this.optimistic, commands: this.commands});

  constructor() {
    super();
    this.view = undefined;
    this.dial = false;
    this.allSetpoint = ALL_ROOMS.start;
    this.asking = null;
  }

  /** Liquid Glass: the target has a slider beside its stepper (`renderTarget`); Material keeps its stepper alone. */
  private get glass(): boolean {
    const design = this.appearance.value?.design;
    return design !== undefined && design !== 'material';
  }

  protected override render() {
    const {view} = this;
    if (!view) return nothing;
    const {t} = this.storeController.store;
    switch (view.kind) {
      case 'hp':
        return view.offline === true ? html`<p>${t('climate.heatPumpOffline')}</p>` : this.renderHeatPump(view);
      case 'house':
        return this.renderHouse(view);
      case 'room':
        return view.offline === true ? html`<p>${t('climate.thermostatUnavailable')}</p>` : this.renderRoom(view);
    }
  }

  // ---- the heat pump ----

  private renderHeatPump(hp: Hp) {
    const {t, fmt} = this.storeController.store;
    const {mode, modes, target, fan, preset, swing, swingHorizontal, tone} = hp;
    return html`<div class="clbl">${t('climate.mode')}</div>
      ${this.renderGroup(t('climate.hpModeLabel'), modes, (value, word) => this.sender.now(hpMode(hp, value, word), value), tone)}
      ${
        target
          ? html`<div class="crow">
              ${
                this.dial
                  ? nothing
                  : html`${
                        this.glass && target.value !== null
                          ? this.renderTarget(
                              hp,
                              t('climate.target'),
                              target,
                              tone,
                              value => hpTemperature(hp, value, fmt),
                              false,
                            )
                          : nothing
                      }<hp-stepper
                        data-tone=${tone}
                        aria-label=${t('climate.target')}
                        .label=${t('climate.target')}
                        .value=${target.value ?? 0}
                        .min=${target.lo}
                        .max=${target.hi}
                        .step=${hp.step}
                        .valueText=${target.value === null ? DASH : temperature(fmt, target.value)}
                        .decrementLabel=${t('climate.lowerTarget')}
                        .incrementLabel=${t('climate.raiseTarget')}
                        .disabled=${target.value === null}
                        @step-change=${(e: CustomEvent<StepDetail>) =>
                          this.sender.later(hpTemperature(hp, e.detail.value, fmt), e.detail.value)}
                      ></hp-stepper>`
              }
            </div>`
          : nothing
      }
      ${
        mode === 'off'
          ? nothing
          : html`${
              fan
                ? html`<div class="clbl">${t('climate.fan')}</div>
                    ${this.renderGroup(t('climate.fanSpeed'), fan, (value, word) => this.sender.now(hpFan(hp, value, word), value), tone)}`
                : nothing
            }
            ${
              preset
                ? html`<div class="clbl">${t('climate.preset')}</div>
                    ${this.renderGroup(
                      t('climate.preset'),
                      preset,
                      (value, word) => this.sender.now(hpPreset(hp, value, word), value),
                      tone,
                    )}`
                : nothing
            }
            ${swingHorizontal ? this.renderLouvers(hp, swing, swingHorizontal) : swing ? this.renderSwing(hp, swing) : nothing}`
      }`;
  }

  // The target as the glass kit draws it (spec 43, Controls 13): a slider labelled "Target · 21°" in the unit's tone, the temperature the unit reads now marked on its scale, a tick at each of its steps.
  // The stepper stays beside it: one tap is one step, where the slider is the hand's. Sliding shows the value at once, and one call follows once the hand rests (`ControlSender`); at or below the frost guard a thermostat says Off, as its tile and its dial do.
  private renderTarget(
    unit: Hp | Room,
    name: string,
    {value, lo, hi}: Bounded<number | null>,
    tone: ClimateTone,
    command: (value: number) => Command,
    off: boolean,
  ): TemplateResult {
    const {t, fmt} = this.storeController.store;
    const now = unit.now;
    const text = off ? t('climate.off') : temperature(fmt, value);
    const color = off ? undefined : tone === 'both' ? 'var(--tile-glow-cool),var(--tile-glow-heat)' : SEG_TONE[tone];
    return html`<div class="ctarget">
      <div class="clbl">${off ? t('climate.targetOff') : t('climate.targetIs', {n: fmt.number(value ?? lo, 2)})}</div>
      <hp-slider
        .label=${name}
        .valueText=${text}
        .value=${value ?? lo}
        .min=${lo}
        .max=${hi}
        .step=${unit.step}
        .tone=${color}
        .markers=${now !== null && now >= lo && now <= hi ? [now] : undefined}
        .detents=${'step'}
        @slider-input=${(e: CustomEvent<SliderDetail>) => this.onTarget(e, command, false)}
        @slider-change=${(e: CustomEvent<SliderDetail>) => this.onTarget(e, command, true)}
      ></hp-slider>
    </div>`;
  }

  // the slider's value is a number for one knob; shown now, and sent once the hand rests
  private onTarget(e: CustomEvent<SliderDetail>, command: (value: number) => Command, rested: boolean): void {
    e.stopPropagation();
    const {value} = e.detail;
    if (typeof value !== 'number') return;
    if (rested) this.sender.later(command(value), value);
    else this.sender.show(command(value), value);
  }

  // a radio group of the heat pump's: a tap says the value and the word its toast uses
  private renderGroup(
    label: string,
    options: readonly ControlOption[],
    choose: (value: string, word: string) => void,
    tone?: ClimateTone,
  ): TemplateResult {
    return html`<hp-seg
      .label=${label}
      .tone=${tone && SEG_TONE[tone]}
      .moreLabel=${this.storeController.store.t('common.moreModes')}
      .selectedText=${(mode: string) => this.storeController.store.t('common.modeSelected', {mode})}
      .options=${segOptions(options)}
      .value=${chosen(options)}
      @change=${(e: CustomEvent<SegChangeDetail>) => {
        const {value} = e.detail;
        choose(value, wordOf(options, value));
      }}
    ></hp-seg>`;
  }

  // the louvers: a select, as the legacy panel drew them, so a unit with many positions does not grow the controls
  private renderSwing(hp: Hp, swing: readonly ControlOption[]) {
    const {t} = this.storeController.store;
    return html`<div class="clbl">${t('climate.louvers')}</div>
      ${this.renderPositions(t('climate.louverPosition'), swing, (value, word) => this.sender.now(hpSwing(hp, value, word), value), hp.tone)}`;
  }

  // a few positions are a group of buttons in the mode's tone, as the fan's and the preset's; many are a select, so a unit with a long list does not grow the controls, and Material keeps its select
  private renderPositions(
    label: string,
    options: readonly ControlOption[],
    send: (value: string, word: string) => void,
    tone: ClimateTone,
  ): TemplateResult {
    if (this.appearance.value?.design !== 'material' && options.length <= LOUVER_GROUP_MAX)
      return this.renderGroup(label, options, send, tone);
    return html`<select
      class="csel"
      aria-label=${label}
      @change=${(e: Event) => {
        const {value} = e.target as HTMLSelectElement;
        send(value, wordOf(options, value));
      }}
    >
      ${repeat(
        options,
        ({value}) => value,
        ({value, label: words, checked}) => html`<option value=${value} ?selected=${checked}>${words}</option>`,
      )}
    </select>`;
  }

  // the louvers of a unit that sets each direction on its own: one choice per direction, up and down then side to side, each with its word above it
  private renderLouvers(hp: Hp, vertical: readonly ControlOption[] | null, horizontal: readonly ControlOption[]) {
    const {t} = this.storeController.store;
    const column = (
      word: string,
      label: string,
      options: readonly ControlOption[],
      send: (value: string, word: string) => void,
    ) =>
      html`<div class="cdir">
        <span>${word}</span>
        ${this.renderPositions(label, options, send, hp.tone)}
      </div>`;
    return html`<div class="clbl">${t('climate.louvers')}</div>
      <div class="cdirs">
        ${
          vertical
            ? column(t('climate.louversVertical'), t('climate.louverVerticalPosition'), vertical, (value, word) =>
                this.sender.now(hpSwingVertical(hp, value, word), value),
              )
            : nothing
        }
        ${column(t('climate.louversHorizontal'), t('climate.louverHorizontalPosition'), horizontal, (value, word) =>
          this.sender.now(hpSwingHorizontal(hp, value, word), value),
        )}
      </div>`;
  }

  // ---- the house ----

  private renderHouse({rooms, asks}: House) {
    const {t, fmt} = this.storeController.store;
    const {allSetpoint: value} = this;
    const degrees = temperatureFigure(fmt, value);
    // a dialog per button: the set one's words follow the stepper's value, which cannot move while the dialog is open
    const dialog = (key: AllKey, ask: AskView) =>
      html`<hp-dialog
        data-ask=${key}
        .open=${this.asking === key}
        .heading=${ask.title}
        .line=${ask.line}
        .cancelLabel=${ask.cancel}
        .confirmLabel=${ask.confirm}
        @dialog-cancel=${this.dismiss}
        @dialog-confirm=${() => this.onConfirm(key, rooms, value)}
      ></hp-dialog>`;
    return html`<div class="clbl">${t('climate.allRooms')}</div>
      <div class="crow">
        <hp-stepper
          data-tone="heat"
          aria-label=${t('climate.setEveryRoomTo')}
          .label=${t('climate.setEveryRoomTo')}
          .value=${value}
          .min=${ALL_ROOMS.lo}
          .max=${ALL_ROOMS.hi}
          .step=${SETPOINT_STEP}
          .valueText=${temperature(fmt, value)}
          .decrementLabel=${t('climate.lowerAll')}
          .incrementLabel=${t('climate.raiseAll')}
          @step-change=${this.onAllStep}
        ></hp-stepper>
        <button type="button" class="btn-tint all-set" @click=${() => (this.asking = 'allset')}>
          ${t('climate.setAllTo', {n: degrees})}
        </button>
        <button type="button" class="btn-clear" @click=${() => (this.asking = 'alloff')}>${t('climate.allOff')}</button>
      </div>
      <p class="chint">${t('climate.frostGuardHint')}</p>
      ${dialog('allset', asks.set(value))} ${dialog('alloff', asks.off)}`;
  }

  private readonly onAllStep = (e: CustomEvent<StepDetail>): void => {
    this.allSetpoint = e.detail.value;
  };

  private readonly dismiss = (): void => {
    this.asking = null;
  };

  // the dialog's button: one call for every room, shown at once
  private onConfirm(key: AllKey, rooms: readonly string[], value: number): void {
    this.asking = null;
    const to = key === 'alloff' ? FROST_GUARD : value;
    this.sender.now(setAllRooms(rooms, to, this.storeController.store.fmt), to);
  }

  // ---- a room ----

  private renderRoom(room: Room) {
    const {t, fmt} = this.storeController.store;
    const {setpoint, quick, tone} = room;
    return html`<div class="crow">
        ${
          this.dial
            ? nothing
            : html`${
                  this.glass
                    ? this.renderTarget(
                        room,
                        t('climate.dial.setpoint'),
                        setpoint,
                        tone,
                        value => setRoomTemperature(room, value, fmt),
                        setpoint.off,
                      )
                    : nothing
                }<hp-stepper
                  data-tone=${setpoint.off ? nothing : tone}
                  aria-label=${t('climate.dial.setpoint')}
                  .label=${t('climate.dial.setpoint')}
                  .value=${setpoint.value}
                  .min=${setpoint.lo}
                  .max=${setpoint.hi}
                  .step=${room.step}
                  .valueText=${setpoint.off ? t('climate.off') : temperature(fmt, setpoint.value)}
                  .decrementLabel=${t('climate.lowerSetpoint')}
                  .incrementLabel=${t('climate.raiseSetpoint')}
                  @step-change=${(e: CustomEvent<StepDetail>) => this.onRoomStep(room, e.detail.value)}
                ></hp-stepper>`
        }
        <div class="quick" data-tone=${tone}>
          ${repeat(
            quick,
            ({label}) => label,
            ({value, label, pressed}) =>
              html`<button
                type="button"
                class=${pressed ? 'btn-tint' : 'btn-clear'}
                aria-pressed=${pressed ? 'true' : 'false'}
                @click=${() => this.askRoom(room, quickSetpoint(value, setpoint.lo, setpoint.hi))}
              >
                ${label}
              </button>`,
          )}
        </div>
      </div>
      ${room.picture ? this.renderPicture(room.picture) : nothing}`;
  }

  // an admin's row: which heater the room's tile draws, for every screen of the house; the pane saves the tap
  private renderPicture({key, label, options}: PictureView) {
    const {t} = this.storeController.store;
    return html`<div class="clbl">${label}</div>
      ${this.renderGroup(t('climate.pictureLabel'), options, value => {
        if (isHeaterPicture(value))
          this.dispatchEvent(
            new CustomEvent<PictureChange>('picture-change', {
              detail: {key, picture: value},
              bubbles: true,
              composed: true,
            }),
          );
      })}`;
  }

  // the stepper says which way a tap went (it keeps its value between the ends by itself); `nextSetpoint` knows the frost guard
  private onRoomStep(room: Room, asked: number): void {
    const {value, lo, hi} = room.setpoint;
    this.askRoom(room, nextSetpoint(value, asked > value ? room.step : -room.step, lo, hi, room.step));
  }

  // shown now, sent once the taps stop: five taps on `+` are one call at the last value
  private askRoom(room: Room, value: number): void {
    const command = setRoomTemperature(room, value, this.storeController.store.fmt);
    this.sender.later(command, value);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-controls': ClimateControls;
  }
}

if (!customElements.get('hp-climate-controls')) customElements.define('hp-climate-controls', ClimateControls);
