// LockAsker: what a lock's tile and its sheet share: run a lock command at once, or ask first in `<hp-dialog>` (with a field for the code when the lock wants one), then run it.
// Pattern: a reactive controller (Lit docs, Reactive controllers) holding the open question, over the kit's `CommandRunner` and `OptimisticController` (ADR 0023)
// and the kit's confirmation (ADR 0036): the browser gives the dialog the top layer, Escape and the focus's return to the tile or the button that asked.
// Must not: keep a code past the call (the field is emptied when the dialog closes, and the code goes into the call's data only), word a string, or read an entity.
import {html, nothing, type ReactiveController, type ReactiveControllerHost} from 'lit';
import {asks, lockQuestion, type LockAction, type LockInputs} from './locks.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {lockCommands, type DeviceCommand} from '../../providers/device-commands.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/dialog.ts'; // defines <hp-dialog>

/** The command of an action, with the code when one was typed. */
const commandOf = (lock: LockInputs, action: LockAction, code?: string): DeviceCommand =>
  lockCommands[action](lock.id, code);

export class LockAsker implements ReactiveController {
  /** The question on screen: the lock and the action, or null. */
  private asking: {lock: LockInputs; action: LockAction} | null = null;
  private readonly optimistic: OptimisticController;
  private readonly runner: CommandRunner;
  /** What the panel's overlay holds, for the models. */
  readonly overlay: Overlay;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly t: () => Translate,
  ) {
    host.addController(this);
    this.optimistic = new OptimisticController(host);
    this.runner = new CommandRunner(host, {overlay: this.optimistic, t});
    this.overlay = (key, current) => this.optimistic.read(key, current);
  }

  /** A question left open when the element leaves the page is forgotten: it is not asked again when it comes back. */
  hostDisconnected(): void {
    this.asking = null;
  }

  /** Runs `action` on `lock`, or asks first when it is a sensitive one (spec 31): unlocking and the latch always, locking when the lock wants a code. */
  act(lock: LockInputs, action: LockAction): void {
    if (asks(lock, action)) {
      this.asking = {lock, action};
      this.host.requestUpdate();
      return;
    }
    this.send(lock, action);
  }

  /** Forgets the question when the lock it is about has gone or can no longer be reached. */
  check(locks: readonly LockInputs[]): void {
    const lock = this.asking && locks.find(l => l.id === this.asking?.lock.id);
    if (this.asking && (!lock || !lock.available)) this.asking = null;
  }

  private send(lock: LockInputs, action: LockAction, code?: string): void {
    const cmd = commandOf(lock, action, code);
    void this.runner.runHolding(cmd, cmd.target);
  }

  /** The dialog, closed or open; it is always in the tree, so the browser can return the focus when it closes. */
  render() {
    const {asking} = this;
    if (!asking) return html`<hp-dialog data-ask="lock" .open=${false}></hp-dialog>`;
    const q = lockQuestion(asking.lock, asking.action, this.t());
    return html`<hp-dialog
      data-ask="lock"
      .open=${true}
      .heading=${q.heading}
      .line=${q.line}
      .cancelLabel=${q.cancel}
      .confirmLabel=${q.confirm}
      @dialog-cancel=${this.cancel}
      @dialog-confirm=${this.confirm}
      >${
        q.codeLabel
          ? html`<label class="code"
              ><span>${q.codeLabel}</span
              ><input type="password" inputmode="numeric" autocomplete="off" name="code" autofocus
            /></label>`
          : nothing
      }</hp-dialog
    >`;
  }

  private field(): HTMLInputElement | null {
    return (
      this.host.shadowRoot?.querySelector<HTMLInputElement>('hp-dialog[data-ask="lock"] input[name="code"]') ?? null
    );
  }

  private readonly cancel = (): void => {
    const field = this.field();
    if (field) field.value = '';
    this.asking = null;
    this.host.requestUpdate();
  };

  private readonly confirm = (): void => {
    const {asking} = this;
    const field = this.field();
    const code = field?.value || undefined;
    if (field) field.value = '';
    this.asking = null;
    this.host.requestUpdate();
    if (asking) this.send(asking.lock, asking.action, code);
  };
}
