// <hp-reminders-editor>: the smart stack's reminders in House settings (spec 42, Install 13): a row for each reminder, in the order the option holds them, with its drag handle, Move up, Move down and Remove
// (the kit's `<hp-reorder-list>`), its time (the native time field, which the config takes as `HH:MM` and Copy as YAML writes quoted), its title, its text and its lead in minutes; Add puts an empty
// reminder at the end, whose time the config card asks for until it is given.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns), as `<hp-rooms-editor>` is: `value` (the draft's `idle_stack.reminders` as it is), the words' owner's problems and `disabled` down;
// one `field-change` `{path: 'idle_stack.reminders', value}` up, the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. The shapes of a reminder are `src/core/reminder-entries.ts`'s:
// only the reminder edited is written again, without its empty keys. `focusPath` puts the focus at a reminder's key, for the config card's link.
// Must not: read Home Assistant or the config itself, keep a value, check one (its owner hands it `checkConfig`'s problems), save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {addReminder, fieldTime, reminderBlock, reminderEntries, setReminderKey} from '../core/reminder-entries.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {tabStops} from '../ui/controllers/focus-containment.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {FieldKind, FieldChangeDetail} from '../ui/field.ts';
import '../ui/field.ts'; // defines <hp-field>
import type {MoveDetail, RemoveDetail, ReorderItem} from '../ui/reorder-list.ts';
import '../ui/reorder-list.ts'; // defines <hp-reorder-list>
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './reminders-editor.element.css?inline';

/** The option's place in the config, which every change is said at and every problem's path starts with. */
const PATH = 'idle_stack.reminders';

/** A problem of the option, at its place (`idle_stack.reminders[1].at`) and in words. */
export interface ReminderProblem {
  path: string;
  text: string;
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-reminders-editor': RemindersEditor;
  }
}

/** The keys of a reminder, each with how it is edited, in the order a row shows them. */
const KEYS: readonly {key: 'at' | 'title' | 'text' | 'lead'; kind: FieldKind}[] = [
  {key: 'at', kind: 'time'},
  {key: 'title', kind: 'text'},
  {key: 'text', kind: 'text'},
  {key: 'lead', kind: 'number'},
];

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const wordKey = (key: string, part: 'label' | 'help') =>
  `houseSettings.idle_stack.reminders.item.${key}.${part}` as MessageKey;

export class RemindersEditor extends LitElement {
  static override properties = {
    value: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    disabled: {type: Boolean, reflect: true},
  };
  /** The draft's `idle_stack.reminders` as it is: undefined when there is none. */
  declare value: unknown;
  declare label: string;
  declare help: string;
  /** What is wrong with the option, at its place. */
  declare problems: readonly ReminderProblem[];
  /** Read-only: the YAML source. */
  declare disabled: boolean;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  private readonly store = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.value = undefined;
    this.label = '';
    this.help = '';
    this.problems = [];
    this.disabled = false;
    new AppearanceConsumer(this);
  }

  /** The words a row is named by (its buttons say them): its title, else its time, else its place. */
  private rowName(entry: unknown, index: number): string {
    const block = reminderBlock(entry);
    const title = text(block.title).trim();
    const at = text(block.at).trim();
    return title || at || this.store.store.t('houseSettings.idle_stack.reminders.unnamed', {n: index + 1});
  }

  /** The problems no row shows: those of the option as a whole. */
  private get own(): readonly ReminderProblem[] {
    return this.problems.filter(p => !p.path.startsWith(`${PATH}[`));
  }

  protected override render() {
    const {t} = this.store.store;
    const entries = reminderEntries(this.value);
    const rows: ReorderItem[] = entries.map((entry, index) => ({
      key: String(index),
      label: this.rowName(entry, index),
      own: true,
    }));
    const own = this.own;
    const described = [this.help ? 'help' : '', own.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="reminders" ?data-invalid=${own.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${entries.length === 0 ? html`<p class="none">${t('houseSettings.idle_stack.reminders.none')}</p>` : nothing}
        <hp-reorder-list
          .items=${rows}
          .label=${this.label}
          .addLabel=${t('houseSettings.idle_stack.reminders.add')}
          .disabled=${this.disabled}
          @move=${this.onMove}
          @remove=${this.onRemove}
          @add=${this.onAdd}
        >
          ${repeat(
            entries,
            (_, index) => index,
            (entry, index) => this.renderReminder(entry, index),
          )}
        </hp-reorder-list>
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${own.length ? html`<p id="problem" class="problem">${own.map(p => html`<span>${p.text}</span>`)}</p>` : nothing}
    </div>`;
  }

  private renderReminder(entry: unknown, index: number) {
    const {t} = this.store.store;
    const block = reminderBlock(entry);
    const at = `${PATH}[${index}]`;
    const problemsAt = (key: string) => this.problems.filter(p => p.path === `${at}.${key}`).map(p => p.text);
    const known = new Set(KEYS.map(k => `${at}.${k.key}`));
    const rowOwn = this.problems.filter(p => p.path.startsWith(at) && !known.has(p.path)).map(p => p.text);
    return html`<div slot=${String(index)} class="reminder" data-index=${index}>
      ${KEYS.map(({key, kind}) => {
        const value = key === 'at' ? fieldTime(block.at) : kind === 'number' ? block[key] : text(block[key]);
        return html`<hp-field
          class=${key}
          data-key=${key}
          .kind=${kind}
          .label=${t(wordKey(key, 'label'))}
          .help=${t(wordKey(key, 'help'))}
          .value=${value}
          .unit=${kind === 'number' ? t('stack.unit.minutes') : undefined}
          .min=${kind === 'number' ? 1 : undefined}
          .step=${kind === 'number' ? 1 : undefined}
          .problems=${problemsAt(key)}
          ?disabled=${this.disabled}
          @change=${(e: CustomEvent<FieldChangeDetail>) => {
            e.stopPropagation();
            this.say(setReminderKey(this.value, index, key, e.detail.value));
          }}
        ></hp-field>`;
      })}
      ${rowOwn.length ? html`<p class="problem">${rowOwn.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  /** Puts the focus at the key of the reminder `path` names (`idle_stack.reminders[1].at`), else in its row; false for a place under no row. */
  focusPath(path: string): boolean {
    const m = /^idle_stack\.reminders\[(\d+)\](?:\.(\w+))?/.exec(path);
    if (!m) return false;
    const row = this.renderRoot.querySelector<HTMLElement>(`.reminder[data-index="${m[1]}"]`);
    const field = row?.querySelector<HTMLElement>(`hp-field[data-key="${m[2] ?? 'at'}"]`) ?? row;
    const stop = field ? tabStops(field)[0] : undefined;
    stop?.focus();
    return stop !== undefined;
  }

  private readonly onMove = (e: CustomEvent<MoveDetail>): void => {
    e.stopPropagation();
    const list = [...reminderEntries(this.value)];
    list.splice(e.detail.to, 0, ...list.splice(e.detail.from, 1));
    this.say(list);
  };

  private readonly onRemove = (e: CustomEvent<RemoveDetail>): void => {
    e.stopPropagation();
    const at = Number(e.detail.key);
    this.say(reminderEntries(this.value).filter((_, i) => i !== at));
  };

  // a new reminder at the end, and the focus in its time
  private readonly onAdd = (e: Event): void => {
    e.stopPropagation();
    const index = reminderEntries(this.value).length;
    this.say(addReminder(this.value));
    // the owner hands the new list back on its next draw, and this one draws the row after it
    requestAnimationFrame(() => void this.updateComplete.then(() => this.focusPath(`${PATH}[${index}].at`)));
  };

  // the whole list as it is now; the owner's `setAt` takes an empty one away
  private say(value: unknown[]): void {
    this.dispatchEvent(new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: PATH, value}}));
  }
}

if (!customElements.get('hp-reminders-editor')) customElements.define('hp-reminders-editor', RemindersEditor);
