// <hp-air-controls>: one purifier's controls: the Automagic or Manual choice and, in Manual, the fan's stepper (or the line that says what Automagic is doing, or that the purifier is offline).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `RoomControl`; a tap holds the value it asks for in the panel's overlay store and runs the feature's command (ADR 0023); the stepper's taps go through
// `debounce(900)`, so a burst is one `fan.set_percentage`. A send still waiting is cancelled in `disconnectedCallback` and its speed released, as Media's pods do; connecting arms nothing.
// One element for every place the purifier is set from: the room's card in the detail, the room card of the dashboard (in the tile's `controls` slot) and the room's sheet.
// Must not: read an entity or the store's state (its owner hands it `room`), word a string, send a speed per tap, or draw a tile or a sheet.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {K, MAX_PCT, MIN_PCT, PCT_STEP, setMode, setSpeed, type Mode} from './commands.ts';
import controlsOwn from './air-controls.element.css?inline';
import type {RoomControl, RoomDetail} from './model.ts';
import {debounce} from '../../core/timing.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail, SegOption} from '../../ui/seg.ts';
import '../../ui/stepper.ts'; // defines <hp-stepper>
import type {StepDetail} from '../../ui/stepper.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How long the stepper waits for the taps to stop before it sends the speed: the legacy `airControl`'s 900 ms. */
const SPEED_DEBOUNCE_MS = 900;

/** The control of a purifier that answers: the offline one has no radios and no stepper. */
type OnlineControl = Extract<RoomControl, {offline: false}>;

export class AirControls extends LitElement {
  static override properties = {
    room: {attribute: false},
  };
  /** The room as its owner's model says it, held values included. */
  declare room: RoomDetail | undefined;

  // The element's own rules, the row the choice and the stepper sit in, are in air-controls.element.css.
  static override styles = [common, unsafeCSS(forShadow(controlsOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the element
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  // one wait per element: the last speed of a burst is the one sent, for the room it was tapped in
  private readonly sendSpeed = debounce((fan: string, name: string, pct: number) => {
    this.waiting = undefined;
    void this.commands.run(setSpeed(fan, pct, name));
  }, SPEED_DEBOUNCE_MS);
  /** The purifier whose speed waits to be sent; its hold is released if the element leaves the document first. */
  private waiting: string | undefined;

  constructor() {
    super();
    this.room = undefined;
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sendSpeed.cancel();
    if (this.waiting) this.optimistic.release(K.pct(this.waiting));
    this.waiting = undefined;
  }

  protected override render() {
    const {room} = this;
    if (!room) return nothing;
    const {control} = room;
    // `=== true`, not a truth test: the legacy panel's type check (tsconfig.legacy.json, `strict: false`) reaches this file through
    // `main.js`'s imports, and without `strictNullChecks` only an equality on the discriminant narrows the union
    if (control.offline === true) return html`<p class="muted">${control.message}</p>`;
    return html`<div class="aqctl">
      <hp-seg
        .label=${control.modeLabel}
        .moreLabel=${this.storeController.store.t('common.moreModes')}
        .selectedText=${(mode: string) => this.storeController.store.t('common.modeSelected', {mode})}
        .options=${control.modes.map(({mode, label}): SegOption<Mode> => ({value: mode, label}))}
        .value=${control.modes.find(({checked}) => checked)?.mode}
        @change=${(e: CustomEvent<SegChangeDetail<Mode>>) => this.onMode(room, e.detail.value)}
      ></hp-seg>
      ${this.renderSpeed(room, control)}
    </div>`;
  }

  private renderSpeed(room: RoomDetail, {speed, hint}: OnlineControl) {
    if (!speed) return html`<p class="hint">${hint}</p>`;
    return html`<hp-stepper
      aria-label=${speed.label}
      .value=${speed.pct}
      .min=${MIN_PCT}
      .max=${MAX_PCT}
      .step=${PCT_STEP}
      .valueText=${speed.text}
      .label=${speed.caption}
      .decrementLabel=${speed.downLabel}
      .incrementLabel=${speed.upLabel}
      @step-change=${(e: CustomEvent<StepDetail>) => this.onStep(room, e.detail.value)}
    ></hp-stepper>`;
  }

  // the mode shows at once (the hold draws its owner again) and is sent at once
  private onMode(room: RoomDetail, mode: Mode): void {
    this.optimistic.hold(K.mode(room.id), mode);
    void this.commands.run(setMode(room.id, mode, room.name));
  }

  // each tap shows at once and the last speed of a burst is sent once the taps stop; the command holds the same value again, which is harmless
  private onStep(room: RoomDetail, pct: number): void {
    this.optimistic.hold(K.pct(room.id), pct);
    this.waiting = room.id;
    this.sendSpeed(room.id, room.name, pct);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-air-controls': AirControls;
  }
}

if (!customElements.get('hp-air-controls')) customElements.define('hp-air-controls', AirControls);
