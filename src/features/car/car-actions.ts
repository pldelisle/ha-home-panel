// <hp-car-actions>: the Car tab's actions row (docs/apple-hig-audit-car-2026-11-17.md, findings 4 and 7): Unlock or Lock, Start… or Stop engine, and Charge now or Stop charge now (where the house has the helper; it takes the place of Pause or Resume charging, which stays in the charger's card), each with
// how things stand under its name; unlocking, starting and charging now during a Hilo challenge ask first in a dialog (HIG, Alerts), and the start's dialog holds the heaters the car runs with it as switches.
// Each action is the kit's `.btn-clear.key` (button.css, spec 43, Controls 10), its icon and second line inside it; the row's own rules only lay the icon and the two lines out.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `carActions`, the model's pure view; a tap holds the value it asks for in the panel's overlay and runs a `Command` through the kit's
// `CommandRunner` (ADR 0023). The three confirmations are the kit's `<hp-dialog>` (ADR 0036), opened by `asking`: the browser gives them the top layer, the focus and Escape; a tap on the backdrop cancels.
// Must not: read an entity or the clock (the inputs and the model did), build a command by hand (commands.ts does), word a string, or send a start, an unlock or a charge now before its dialog's button.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import ownCss from './car-actions.element.css?inline';
import {honk, lockCar, remoteStart, toggleChargeNow, toggleHeater, togglePause, unlockCar} from './commands.ts';
import {carActions, type ActionsView} from './controls.ts';
import dialogCss from './dialog.css?inline';
import type {CarFeatureInputs} from './inputs.ts';
import type {Command} from '../../core/commands.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import type {SwitchChangeDetail} from '../../ui/switch.ts';
import '../../ui/dialog.ts'; // defines <hp-dialog>
import '../../ui/switch.ts'; // defines <hp-switch>

export class CarActions extends LitElement {
  static override properties = {inputs: {attribute: false}, asking: {state: true}};
  /** What the pane read: the car, the charger and the car's entities. */
  declare inputs: CarFeatureInputs | undefined;
  /** The question on screen, if any: the dialog that is open. The state is here, so a question the model stops asking (the car got unlocked elsewhere) is closed. */
  declare private asking: 'unlock' | 'start' | 'chargeNow' | null;

  static override styles = [common, button, unsafeCSS(forShadow(dialogCss)), unsafeCSS(forShadow(ownCss))];

  // the catalog and the formatters; no entity, so no state change reaches the row but through the pane's `inputs`
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private view: ActionsView | null = null;

  constructor() {
    super();
    this.inputs = undefined;
    this.asking = null;
    // `glass` and `compact` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  protected override willUpdate(): void {
    const {inputs} = this;
    const {t, fmt} = this.storeController.store;
    this.view = inputs ? carActions(inputs, {t, fmt, overlay: this.overlay}) : null;
    // a question the model no longer asks must not come back later, unasked
    if (this.asking === 'unlock' && !this.view?.lock?.confirm) this.asking = null;
    if (this.asking === 'start' && !this.view?.start) this.asking = null;
    if (this.asking === 'chargeNow' && !this.view?.chargeNow?.confirm) this.asking = null;
  }

  protected override render() {
    const {view} = this;
    const car = this.inputs?.ref;
    if (!view || !car) return nothing;
    const {lock, start, chargeNow, pause, honk: horn} = view;
    return html`<div class="acts">
        ${
          lock
            ? this.renderAction(lock.locked ? 'unlock' : 'lock', lock, () =>
                lock.confirm ? (this.asking = 'unlock') : this.ask(lockCar(car), true),
              )
            : nothing
        }
        ${
          start
            ? this.renderAction('lpow', start, () =>
                start.running ? this.ask(remoteStart(car, false), false) : (this.asking = 'start'),
              )
            : nothing
        }
        ${
          chargeNow
            ? this.renderAction('bolt', chargeNow, () =>
                chargeNow.confirm
                  ? (this.asking = 'chargeNow')
                  : this.ask(toggleChargeNow({id: chargeNow.id}, !chargeNow.on), !chargeNow.on),
              )
            : nothing
        }
        ${
          pause
            ? this.renderAction(pause.paused ? 'play' : 'pause', pause, () =>
                this.ask(togglePause({id: pause.id}, pause.paused), pause.paused),
              )
            : nothing
        }
        ${horn ? this.renderAction('spk', horn, () => void this.commands.run(honk({id: horn.id}))) : nothing}
      </div>
      ${
        lock?.confirm
          ? html`<hp-dialog
              data-ask="unlock"
              .open=${this.asking === 'unlock'}
              .heading=${lock.confirm.title}
              .line=${lock.confirm.line}
              .cancelLabel=${lock.confirm.cancel}
              .confirmLabel=${lock.confirm.confirm}
              @dialog-cancel=${this.dismiss}
              @dialog-confirm=${() => {
                this.asking = null;
                this.ask(unlockCar(car), false);
              }}
            ></hp-dialog>`
          : nothing
      }
      ${
        chargeNow?.confirm
          ? html`<hp-dialog
              data-ask="chargeNow"
              .open=${this.asking === 'chargeNow'}
              .heading=${chargeNow.confirm.title}
              .line=${chargeNow.confirm.line}
              .cancelLabel=${chargeNow.confirm.cancel}
              .confirmLabel=${chargeNow.confirm.confirm}
              @dialog-cancel=${this.dismiss}
              @dialog-confirm=${() => {
                this.asking = null;
                this.ask(toggleChargeNow({id: chargeNow.id}, true), true);
              }}
            ></hp-dialog>`
          : nothing
      }
      ${
        start
          ? html`<hp-dialog
              data-ask="start"
              .open=${this.asking === 'start'}
              .heading=${start.confirm.title}
              .line=${start.confirm.line}
              .cancelLabel=${start.confirm.cancel}
              .confirmLabel=${start.confirm.confirm}
              @dialog-cancel=${this.dismiss}
              @dialog-confirm=${() => {
                this.asking = null;
                this.ask(remoteStart(car, true), true);
              }}
            >
              ${
                start.options.length
                  ? html`<div class="gl">${start.optionsLabel}</div>
                      <div class="list">
                        ${repeat(
                          start.options,
                          option => option.key,
                          option =>
                            html`<div class="lrow">
                              <span class="lbl">${option.name}</span>
                              <hp-switch
                                .checked=${option.on}
                                .label=${option.name}
                                @change=${(e: CustomEvent<SwitchChangeDetail>) =>
                                  this.ask(
                                    toggleHeater(car, option.key, e.detail.checked, option.name),
                                    e.detail.checked,
                                  )}
                              ></hp-switch>
                            </div>`,
                        )}
                      </div>`
                  : nothing
              }
              ${start.options.length ? html`<p class="foot">${start.optionsFoot}</p>` : nothing}
              ${start.seats ? html`<p class="foot">${start.seats}</p>` : nothing}
            </hp-dialog>`
          : nothing
      }`;
  }

  private readonly dismiss = (): void => {
    this.asking = null;
  };

  // one action: its name and, under it, how things stand (the horn has no state to say)
  private renderAction(icon: IconName, {label, line = ''}: {label: string; line?: string}, act: () => void) {
    return html`<button type="button" class="act btn-clear key" @click=${act}>
      ${ico(icon, 20)}<span class="tx">${label}${line ? html`<small>${line}</small>` : nothing}</span>
    </button>`;
  }

  // what a tap asks for shows at once (the overlay holds it, and the row draws again) and the command is sent
  private ask(command: Command, held: unknown): void {
    void this.commands.runHolding(command, held);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-actions': CarActions;
  }
}

if (!customElements.get('hp-car-actions')) customElements.define('hp-car-actions', CarActions);
