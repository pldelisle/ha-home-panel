// DeviceAsker: what every device's tiles and sheet share: run a command at once, or ask first in `<hp-dialog>` (with a field for a code when
// the device wants one), then run it; and the panel's overlay, so a model shows the held state at once.
// Pattern: a reactive controller (Lit docs, Reactive controllers) holding the open question, over the kit's `CommandRunner` and
// `OptimisticController` (ADR 0023) and the kit's confirmation (ADR 0036): the browser gives the dialog the top layer, Escape and the focus's
// return to the tile or the button that asked. A kind's own asker (the lock's, the cover's) says what asks and words the question.
// Must not: keep a code past the call (the field is emptied when the dialog closes, and the code goes into the call's data only), word a string, or read an entity.
import {html, nothing, type ReactiveController, type ReactiveControllerHost} from 'lit';
import type {Translate} from '../core/i18n/messages.ts';
import type {DeviceCommand} from '../providers/device-commands.ts';
import {CommandRunner} from '../ui/commands.ts';
import {OptimisticController} from '../ui/controllers/optimistic.ts';
import type {Overlay} from '../ui/overlay-store.ts';
import '../ui/dialog.ts'; // defines <hp-dialog>

/** A question as the dialog shows it, already worded. */
export interface Question {
  heading: string;
  line: string;
  confirm: string;
  cancel: string;
  /** The code field's label, when the device asks for a code. */
  codeLabel?: string | null;
}

interface Asking {
  /** The device asked about: the question is dropped when it goes or can no longer be reached. */
  id: string;
  question: Question;
  /** The command to run on the dialog's button, with the code typed. */
  command: (code?: string) => DeviceCommand;
}

export class DeviceAsker implements ReactiveController {
  private asking: Asking | null = null;
  private readonly optimistic: OptimisticController;
  private readonly runner: CommandRunner;
  /** What the panel's overlay holds, for the models. */
  readonly overlay: Overlay;

  /** `kind` names the dialog (`data-ask`), so a test and a stylesheet find this device's question. */
  constructor(
    protected readonly host: ReactiveControllerHost & HTMLElement,
    protected readonly t: () => Translate,
    private readonly kind: string,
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

  /** Asks `question` about the device `id`, and runs `command` on the dialog's button. */
  ask(id: string, question: Question, command: (code?: string) => DeviceCommand): void {
    this.asking = {id, question, command};
    this.host.requestUpdate();
  }

  /** Runs a command now, holding its end state (or its value) in the overlay until the entity agrees. */
  send(cmd: DeviceCommand): void {
    void this.run(cmd);
  }

  /** `send`, for the caller that needs to know: true when the call was accepted; after a failure the hold is released and the toast has said why. */
  run(cmd: DeviceCommand): Promise<boolean> {
    return this.runner.runHolding(cmd, cmd.target);
  }

  /** Forgets the question when the device it is about has gone or can no longer be reached. */
  check(reachable: (id: string) => boolean): void {
    if (this.asking && !reachable(this.asking.id)) this.asking = null;
  }

  /** The dialog, closed or open; it is always in the tree, so the browser can return the focus when it closes. */
  render() {
    const {asking} = this;
    if (!asking) return html`<hp-dialog data-ask=${this.kind} .open=${false}></hp-dialog>`;
    const q = asking.question;
    return html`<hp-dialog
      data-ask=${this.kind}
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
      this.host.shadowRoot?.querySelector<HTMLInputElement>(`hp-dialog[data-ask="${this.kind}"] input[name="code"]`) ??
      null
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
    if (asking) this.send(asking.command(code));
  };
}
