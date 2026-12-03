// <hp-rooms-editor>: House settings' Rooms section (spec 42, Install 11): a row for each room, in the order the panel shows them, with its drag handle, Move up, Move down and Remove (the kit's `<hp-reorder-list>`),
// its thermostat (an entity picker limited to `climate`), its icon (the nine room icons as a radio group, with "Guess from the name" as the empty choice), its picture (a web address with a preview), the rest of the
// block under a disclosure, and a link to the Names section, where a room's name in each language is edited. Add offers the thermostats not listed yet. With no `rooms` option the rooms the panel found are shown
// greyed, with Arrange these rooms, which writes them into the draft as they are.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): `value` (the draft's `rooms` as it is), `found`, the options and `disabled` down; one `field-change` `{path: 'rooms', value}` up,
// the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. The two shapes of a room are `src/core/room-entries.ts`'s: a room is read as a block and written back as its thermostat alone
// when it says nothing else, and only the room edited is written again.
// Must not: read Home Assistant or the config itself (the sheet hands it the thermostats, the options and the rooms found), keep a value, check one, save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {ROOM_ICONS, guessIcon, type RoomIcon} from '../core/room-icons.ts';
import {addRoom, roomBlock, roomEntries, setRoomKey} from '../core/room-entries.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import type {PickerChangeDetail} from '../ui/entity-picker.ts';
import '../ui/entity-picker.ts'; // defines <hp-entity-picker>
import type {FieldChangeDetail} from '../ui/field.ts';
import '../ui/field.ts'; // defines <hp-field>
import {ico} from '../ui/icons.ts';
import type {PickerFilter, PickerOption} from '../ui/picker-options.ts';
import type {MoveDetail, RemoveDetail, ReorderItem} from '../ui/reorder-list.ts';
import '../ui/reorder-list.ts'; // defines <hp-reorder-list>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './rooms-editor.element.css?inline';

/** A problem of the option, at its place (`rooms[1].icon`) and in words. */
export interface RoomProblem {
  path: string;
  text: string;
}

/** The row asked for the Names section, where a room's name in each language is edited. */
export class RoomNamesEvent extends Event {
  constructor() {
    super('room-names', {bubbles: true, composed: true});
  }
}

declare global {
  interface HTMLElementEventMap {
    'room-names': RoomNamesEvent;
  }
  interface HTMLElementTagNameMap {
    'hp-rooms-editor': RoomsEditor;
  }
}

/** The keys of a room under the disclosure, each with how it is edited: what Hilo's names make the default for a sensor rarely needs a change. */
const MORE: readonly {key: string; filter?: PickerFilter}[] = [
  {key: 'name'},
  {key: 'key'},
  {key: 'temperature', filter: {domains: ['sensor'], deviceClasses: ['temperature']}},
  {key: 'target', filter: {domains: ['sensor'], deviceClasses: ['temperature']}},
  {key: 'power', filter: {domains: ['sensor'], deviceClasses: ['power']}},
];

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export class RoomsEditor extends LitElement {
  static override properties = {
    value: {attribute: false},
    found: {attribute: false},
    thermostats: {attribute: false},
    entityOptions: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    adding: {state: true},
  };
  /** The draft's `rooms` as it is: undefined when the option is not set and the panel finds the rooms itself. */
  declare value: unknown;
  /** The thermostats of the rooms the panel found by itself, in its order: shown while `value` is undefined. */
  declare found: readonly string[];
  /** Every thermostat of the house, as the picker lists them. */
  declare thermostats: readonly PickerOption[];
  /** The sensors a room's sensor key may pick from, by their kind. */
  declare entityOptions: (filter: PickerFilter) => readonly PickerOption[];
  declare label: string;
  declare help: string;
  /** What is wrong with the option, at its place. */
  declare problems: readonly RoomProblem[];
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  declare private adding: boolean;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  private readonly store = new StoreController(this, {ids: () => []});

  constructor() {
    super();
    this.value = undefined;
    this.found = [];
    this.thermostats = [];
    this.entityOptions = () => [];
    this.label = '';
    this.help = '';
    this.problems = [];
    this.disabled = false;
    this.adding = false;
    new AppearanceConsumer(this);
  }

  /** What a thermostat is called: its display name, else its id. */
  private nameOf(climate: string): string {
    return this.thermostats.find(o => o.id === climate)?.name ?? climate;
  }

  /** The words a row is named by (its buttons say them): the room's own name, else its thermostat's, else its place. */
  private rowName(entry: unknown, index: number): string {
    const block = roomBlock(entry);
    const name = text(block.name).trim();
    const climate = text(block.climate);
    if (name) return name;
    if (climate) return this.nameOf(climate);
    return this.store.store.t('houseSettings.rooms.unnamed', {n: index + 1});
  }

  protected override render() {
    const described = [this.help ? 'help' : '', this.own.length ? 'problem' : ''].filter(Boolean).join(' ');
    return html`<div class="rooms" ?data-invalid=${this.own.length > 0}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        ${this.value === undefined ? this.renderFound() : this.renderListed()}
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${
        this.own.length
          ? html`<p id="problem" class="problem">${this.own.map(p => html`<span>${p.text}</span>`)}</p>`
          : nothing
      }
    </div>`;
  }

  /** The problems no row shows: those of the option as a whole. */
  private get own(): readonly RoomProblem[] {
    return this.problems.filter(p => !/^rooms\[\d+\]/.test(p.path));
  }

  // no `rooms` option: what the panel found, greyed, and the one button that makes it the option
  private renderFound() {
    const {t} = this.store.store;
    if (this.found.length === 0) return html`<p class="none">${t('houseSettings.rooms.noneFound')}</p>`;
    return html`<ul class="found" role="list">
        ${this.found.map(
          climate =>
            html`<li>
              <span class="glyph" aria-hidden="true">${ico(guessIcon(this.nameOf(climate)), 20)}</span
              >${this.nameOf(climate)}
            </li>`,
        )}
      </ul>
      <p class="foundnote">${t('houseSettings.rooms.found')}</p>
      <button type="button" class="abtn" id="rooms-arrange" ?disabled=${this.disabled} @click=${this.onArrange}>
        ${t('houseSettings.rooms.arrange')}
      </button>`;
  }

  private renderListed() {
    const {t} = this.store.store;
    const entries = roomEntries(this.value);
    const rows: ReorderItem[] = entries.map((entry, index) => ({
      key: String(index),
      label: this.rowName(entry, index),
      own: true,
    }));
    const listed = new Set(entries.map(e => text(roomBlock(e).climate)));
    const unlisted = this.thermostats.filter(o => !listed.has(o.id));
    return html`<hp-reorder-list
        .items=${rows}
        .label=${this.label}
        .addLabel=${t('houseSettings.rooms.add')}
        .disabled=${this.disabled}
        @move=${this.onMove}
        @remove=${this.onRemove}
        @add=${this.onAdd}
      >
        ${repeat(
          entries,
          (_, index) => index,
          (entry, index) => this.renderRoom(entry, index, rows[index].label, unlisted),
        )}
      </hp-reorder-list>
      ${
        this.adding && !this.disabled
          ? unlisted.length
            ? html`<hp-entity-picker
                class="adder"
                .options=${unlisted}
                .label=${t('houseSettings.rooms.addPick')}
                @change=${this.onAdded}
              ></hp-entity-picker>`
            : html`<p class="none" role="status">${t('houseSettings.rooms.allListed')}</p>`
          : nothing
      }`;
  }

  private renderRoom(entry: unknown, index: number, name: string, unlisted: readonly PickerOption[]) {
    const {t} = this.store.store;
    const block = roomBlock(entry);
    const climate = text(block.climate);
    const icon = ROOM_ICONS.includes(block.icon as RoomIcon) ? (block.icon as RoomIcon) : null;
    const image = text(block.image).trim();
    const at = `rooms[${index}]`;
    const problemsAt = (key: string) =>
      this.problems.filter(p => p.path === `${at}.${key}` || p.path.startsWith(`${at}.${key}[`)).map(p => p.text);
    const known = new Set(['climate', 'icon', 'image', ...MORE.map(m => m.key)]);
    const rowOwn = this.problems
      .filter(p => p.path === at || (p.path.startsWith(`${at}.`) && !known.has(p.path.slice(at.length + 1))))
      .map(p => p.text);
    // the thermostat may be changed to one no other room has
    const thermostats = this.thermostats.filter(o => o.id === climate || unlisted.includes(o));
    const say = (key: string) => (e: CustomEvent<FieldChangeDetail>) => {
      e.stopPropagation();
      this.say(setRoomKey(this.value, index, key, e.detail.value));
    };
    return html`<div slot=${String(index)} class="room" data-room=${climate || nothing}>
      <hp-field
        .kind=${'entity'}
        .label=${t('houseSettings.rooms.item.climate.label')}
        .value=${climate}
        .entities=${thermostats}
        .problems=${problemsAt('climate')}
        ?disabled=${this.disabled}
        @change=${say('climate')}
      ></hp-field>
      <fieldset class="icons" role="radiogroup" aria-labelledby="icon-${index}" ?disabled=${this.disabled}>
        <legend id="icon-${index}">${t('houseSettings.rooms.item.icon.label')}</legend>
        <div class="grid">
          <label class="ic guess">
            <input
              type="radio"
              name="icon-${index}"
              value=""
              .checked=${icon === null}
              ?disabled=${this.disabled}
              @change=${() => this.say(setRoomKey(this.value, index, 'icon', undefined))}
            />
            <span>${t('houseSettings.rooms.icon.guess')}</span>
          </label>
          ${ROOM_ICONS.map(
            glyph =>
              html`<label class="ic" title=${t(`houseSettings.rooms.icon.${glyph}`)}>
                <input
                  type="radio"
                  name="icon-${index}"
                  value=${glyph}
                  aria-label=${t(`houseSettings.rooms.icon.${glyph}`)}
                  .checked=${icon === glyph}
                  ?disabled=${this.disabled}
                  @change=${() => this.say(setRoomKey(this.value, index, 'icon', glyph))}
                />
                <span aria-hidden="true">${ico(glyph, 22)}</span>
              </label>`,
          )}
        </div>
        ${
          problemsAt('icon').length
            ? html`<p class="problem">${problemsAt('icon').map(p => html`<span>${p}</span>`)}</p>`
            : nothing
        }
      </fieldset>
      <div class="picture">
        <hp-field
          .kind=${'url'}
          .label=${t('houseSettings.rooms.item.image.label')}
          .help=${t('houseSettings.rooms.item.image.help')}
          .value=${text(block.image)}
          .problems=${problemsAt('image')}
          ?disabled=${this.disabled}
          @change=${say('image')}
        ></hp-field>
        ${
          image
            ? html`<img
                class="preview"
                src=${image}
                alt=${t('houseSettings.rooms.preview', {name})}
                loading="lazy"
                decoding="async"
                @error=${(e: Event) => ((e.currentTarget as HTMLElement).hidden = true)}
                @load=${(e: Event) => ((e.currentTarget as HTMLElement).hidden = false)}
              />`
            : nothing
        }
      </div>
      <details class="more" ?open=${MORE.some(m => problemsAt(m.key).length > 0)}>
        <summary>${t('houseSettings.rooms.more')}</summary>
        ${MORE.map(
          ({key, filter}) =>
            html`<hp-field
              .kind=${filter ? 'entity' : 'text'}
              .label=${t(`houseSettings.rooms.item.${key}.label` as 'houseSettings.rooms.item.name.label')}
              .help=${t(`houseSettings.rooms.item.${key}.help` as 'houseSettings.rooms.item.name.help')}
              .value=${text(block[key])}
              .entities=${filter ? this.entityOptions(filter) : []}
              .problems=${problemsAt(key)}
              ?disabled=${this.disabled}
              @change=${say(key)}
            ></hp-field>`,
        )}
      </details>
      <button type="button" class="link" @click=${this.onNames}>${t('houseSettings.rooms.names')}</button>
      ${rowOwn.length ? html`<p class="problem">${rowOwn.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  private readonly onArrange = (): void => {
    this.say([...this.found]);
  };

  private readonly onMove = (e: CustomEvent<MoveDetail>): void => {
    e.stopPropagation();
    const list = [...roomEntries(this.value)];
    list.splice(e.detail.to, 0, ...list.splice(e.detail.from, 1));
    this.say(list);
  };

  private readonly onRemove = (e: CustomEvent<RemoveDetail>): void => {
    e.stopPropagation();
    const at = Number(e.detail.key);
    this.say(roomEntries(this.value).filter((_, i) => i !== at));
  };

  private readonly onAdd = (e: Event): void => {
    e.stopPropagation();
    this.adding = true;
    void this.updateComplete.then(async () => {
      const picker = this.renderRoot.querySelector('hp-entity-picker.adder');
      await (picker as LitElement | null)?.updateComplete;
      (picker as HTMLElement | null)?.focus();
    });
  };

  private readonly onAdded = (e: CustomEvent<PickerChangeDetail>): void => {
    e.stopPropagation();
    this.adding = false;
    if (e.detail.value) this.say(addRoom(this.value, e.detail.value));
  };

  private readonly onNames = (): void => {
    this.dispatchEvent(new RoomNamesEvent());
  };

  // the whole list as it is now; the owner's `setAt` takes an empty one away, and the rooms found come back
  private say(value: unknown[]): void {
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: 'rooms', value}}),
    );
  }
}

if (!customElements.get('hp-rooms-editor')) customElements.define('hp-rooms-editor', RoomsEditor);
