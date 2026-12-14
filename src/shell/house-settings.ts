// <hp-house-settings>: House settings, every option of the config on screen for an admin, laid out as a settings app is (HIG, Settings; macOS System Settings): the sections in a list with their icons on
// the left and the chosen one on the right, a card of rows per subject, drawn by the kit's `<hp-config-form>` from the field descriptors. On a phone the list is the first page and a section the second, with Back.
// The Sensors and devices section is a page per subject (Weather, Energy and so on): the subjects first, each with how many of its sensors are in use, one opened with Back to them.
// A change is saved as it is made: there is no Save, no Import and no question on the way to another section. Every control says what is in force while the config says nothing of its option
// (`inForce`, src/core/config-in-force.ts): a switch that is on by default is drawn on, a sensor the panel finds by itself is named in its box. A house whose options are in configuration.yaml is edited the same
// way, and its first change saves all of them in Home Assistant, from where the panel reads them from then on. The Advanced section says where the options are kept, copies them as YAML and returns to the YAML block.
// Pattern: a humble object over pure parts (Meszaros, xUnit Test Patterns): `configSource` names the source, `formModel`, `inForce` and `checkConfig` make what the form draws, and the edits are `setAt`'s
// (src/core/config-fields.ts, ADR 0055). Saving is an auto-save with a short quiet time (Cooper, About Face, "Eliminating Save": the program remembers), each save an optimistic one by a read before the write
// (Fowler, Patterns of Enterprise Application Architecture, "Optimistic Offline Lock"): when the key changed since the sheet read it, the sheet takes what is there and says so. A change that leaves a new mistake
// is held, marked at its field, until it is fixed. It composes the kit's `<hp-sheet>` and `<hp-dialog>`; a saved config goes up as `HouseConfigSavedEvent`, which the shell takes at once (ADR 0054).
// It is a lazy chunk of its own, fetched the first time an admin opens it. The custom fields (people, rooms, the house picture, reminders, names, the climate station, the lights' and devices' own) are this folder's
// elements; an entity field whose entity Home Assistant lacks, or is of another kind, is marked (`entity-marks.ts`); and `at`, the place a problem of the config card names, opens the sheet on its section with its
// field focused (`sectionOf`, and the form's `focusField`).
// Must not: import a feature (it draws a section with the kit and the shell), resolve or apply the config (the shell's store does), merge the YAML block with the saved options, listen for Escape (the sheet host asks it), or open itself.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {unitOf} from '../core/comfort.ts';
import {checkConfig, resolveConfig, type ConfigProblem} from '../core/config.ts';
import {
  FIELDS,
  SECTION_IDS,
  formModel,
  getAt,
  sectionOf,
  setAt,
  type Draft,
  type FieldModel,
  type GroupId,
  type Section,
  type SectionId,
} from '../core/config-fields.ts';
import {inForce} from '../core/config-in-force.ts';
import {CONFIG_KEY, SAVED_VERSION, configSource, type ConfigSourceName} from '../core/config-source.ts';
import type {SavedConfigData} from '../core/ha.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import {nameTargets} from '../core/name-entries.ts';
import {areaOf, registriesOf} from '../core/registry.ts';
import {toYaml} from '../core/to-yaml.ts';
import {personChoices} from '../providers/people.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {apiContext} from '../ui/contexts.ts';
import type {FieldChangeEvent, HpConfigForm} from '../ui/config-form.ts';
import '../ui/config-form.ts'; // defines <hp-config-form>
import '../ui/dialog.ts'; // defines <hp-dialog>
import {ToastEvent} from '../ui/events.ts';
import type {FormSection} from '../ui/form-view.ts';
import {ico, type IconName} from '../ui/icons.ts';
import {pickerOptions, type PickerFilter, type PickerOption} from '../ui/picker-options.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import './climate-station-field.ts'; // defines <hp-climate-station-field>
import {editableConfig} from './config-edit.ts';
import {markEntities} from './entity-marks.ts';
import {houseImageSection} from './house-image.ts';
import './house-image-field.ts'; // defines <hp-house-image-field>
import ownCss from './house-settings.element.css?inline';
import {lightDeviceField} from './light-device-fields.ts';
import './names-editor.ts'; // defines <hp-names-editor>
import './people-field.ts'; // defines <hp-people-field>
import './reminders-editor.ts'; // defines <hp-reminders-editor>
import './rooms-editor.ts'; // defines <hp-rooms-editor>
import './thread-names-field.ts'; // defines <hp-thread-names-field>

/** The sheet saved the options or emptied the key (Return to YAML, null): `value` is what the key holds now, which the shell takes without reading it again. */
export class HouseConfigSavedEvent extends CustomEvent<{value: SavedConfigData | null}> {
  constructor(value: SavedConfigData | null) {
    super('house-config-saved', {bubbles: true, composed: true, detail: {value}});
  }
}

declare global {
  interface HTMLElementEventMap {
    'house-config-saved': HouseConfigSavedEvent;
  }
  interface HTMLElementTagNameMap {
    'hp-house-settings': HouseSettings;
  }
}

/** Advanced is the list's last entry: not a section of the config, but where its source is said and changed. */
const ADVANCED = 'advanced';
type Page = SectionId | typeof ADVANCED;
const PAGES: readonly Page[] = [...SECTION_IDS, ADVANCED];

/** Each entry's icon and the colour of its tile, as a settings list has them. */
const LOOK: Readonly<Record<Page, {icon: IconName; color: string}>> = {
  people: {icon: 'walk', color: 'var(--c-grid)'},
  house: {icon: 'house', color: 'var(--c-home)'},
  rooms: {icon: 'sofa', color: 'var(--c-solar)'},
  entities: {icon: 'dial', color: 'var(--c-ev)'},
  scenes: {icon: 'play', color: 'var(--c-battery)'},
  lights: {icon: 'bulb', color: 'var(--c-solar)'},
  devices: {icon: 'switch', color: 'var(--c-rest)'},
  stack: {icon: 'clock', color: 'var(--c-grid)'},
  names: {icon: 'note', color: 'var(--c-rest)'},
  ask: {icon: 'ask', color: 'var(--c-battery)'},
  climate_station: {icon: 'wx', color: 'var(--c-ev)'},
  review: {icon: 'calcheck', color: 'var(--c-heat)'},
  upkeep: {icon: 'shield', color: 'var(--c-home)'},
  advanced: {icon: 'gear', color: 'var(--c-rest)'},
};

/** Where the options are kept, in words. */
const SOURCE: Record<ConfigSourceName, MessageKey> = {
  yaml: 'houseSettings.source.yaml',
  saved: 'houseSettings.source.saved',
  none: 'houseSettings.source.none',
};

/** How long after the last change the options are saved, in milliseconds: a word typed is one save, not one per letter. */
export const SAVE_AFTER_MS = 500;

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** The custom fields of a section, by the element each names. */
const customFields = (section: FormSection | undefined): FieldModel[] =>
  (section?.groups.flatMap(g => g.fields.filter(f => f.field.kind === 'custom')) ?? []) as FieldModel[];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const sayProblem = (p: ConfigProblem): string => `${p.path}|${p.key}`;

/** The line beside the title: what the last save did, or why the change waits. */
interface Note {
  text: string;
  bad: boolean;
}

export class HouseSettings extends LitElement {
  static override properties = {
    open: {type: Boolean, reflect: true},
    yaml: {attribute: false},
    saved: {attribute: false},
    page: {state: true},
    group: {state: true},
    listing: {state: true},
    draft: {state: true},
    asking: {state: true},
    busy: {state: true},
    note: {state: true},
    at: {attribute: false},
    copied: {state: true},
  };
  /** On screen: the shell binds it to the sheet host's `isOpen`. Opening starts the draft from the options in force. */
  declare open: boolean;
  /** The panel's YAML options as Home Assistant gave them (`panel.config`). */
  declare yaml: unknown;
  /** The key's raw value as the shell last read it: null when nothing is saved. */
  declare saved: unknown;
  /** The entry of the list that is shown. */
  declare private page: Page;
  /** The subject opened within a section that has subjects (Sensors and devices); null for the list of them. */
  declare private group: GroupId | null;
  /** A phone shows the list of sections (true) or the chosen one (false); a tablet shows both and never reads it. */
  declare private listing: boolean;
  declare private draft: Draft;
  /** The place a problem names (`rooms[1].icon`): an opening starts on its section, with its field focused. Null opens on the section shown last. */
  declare at: string | null;
  declare private asking: 'return' | null;
  declare private busy: boolean;
  declare private note: Note | null;
  /** Copy as YAML's text, shown in a box to select where the browser has no clipboard; null when it is not shown. */
  declare private copied: string | null;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  // `t`, the house's states and its names; the sheet reads no entity it must follow while open
  private readonly store = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private api: PanelApi | undefined;
  /** Where the options came from when the sheet opened, and after its first save. */
  private source: ConfigSourceName = 'none';
  /** The options as last saved (or as the YAML holds them): what the draft is compared with. */
  private baseline: Draft = {};
  /** The key's value when the sheet opened (or after its own last write), as JSON: a save that finds anything else takes what is there instead. */
  private openedWith = 'null';
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** A save is on its way; a change made meanwhile is saved after it. */
  private saving: Promise<void> | null = null;
  // the entity picker's options for each filter, for one hass: an entity section has many pickers
  private optionsFor: unknown = null;
  private readonly options = new Map<string, readonly PickerOption[]>();
  // the place to focus once the opening has drawn, when `at` named one
  private focusAt: string | null = null;

  constructor() {
    super();
    this.open = false;
    this.yaml = undefined;
    this.saved = null;
    this.page = SECTION_IDS[0];
    this.group = null;
    this.listing = true;
    this.draft = {};
    this.asking = null;
    this.busy = false;
    this.note = null;
    this.at = null;
    this.copied = null;
    new ContextConsumer(this, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
      },
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // each opening starts from the options in force; while open, a new value from the shell (its own save, taken) does not touch the draft
    if (changed.has('open') && this.open) this.begin();
  }

  private begin(): void {
    const {source, config} = editableConfig(this.yaml, this.saved);
    this.source = source;
    this.baseline = config;
    this.draft = this.baseline;
    this.openedWith = JSON.stringify(this.saved ?? null);
    this.asking = null;
    this.note = null;
    this.copied = null;
    this.group = null;
    this.listing = true;
    // the config card's link: the problem's section, and its field once drawn
    const section = this.at === null ? null : sectionOf(this.at);
    this.focusAt = section ? this.at : null;
    if (section) {
      this.page = section;
      this.listing = false;
      // a sensor's place is on its subject's page
      const group = FIELDS.find(f => f.path === this.at || f.also?.includes(this.at ?? ''))?.group;
      this.group = group ?? null;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    const at = this.focusAt;
    if (!changed.has('open') || !this.open || at === null) return;
    this.focusAt = null;
    // after the sheet has given its Close the focus, as it does when it opens
    void (async () => {
      await this.renderRoot.querySelector('hp-sheet')?.updateComplete;
      await new Promise(resolve => requestAnimationFrame(resolve));
      const form = this.renderRoot.querySelector<HpConfigForm>('hp-config-form');
      await form?.updateComplete;
      form?.focusField(at);
    })();
  }

  /**
   * Escape, through the sheet host: true when a question is up and the sheet stays; else what is not saved yet is saved now and the sheet may close.
   */
  askBeforeClose(): boolean {
    if (this.asking !== null) return true;
    void this.flush();
    return false;
  }

  private get compact(): boolean {
    return this.appearance.value?.compact === true;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .fullScreen=${true}
      .keepDraft=${true}
      .icon=${'gear'}
      .color=${'var(--c-rest)'}
      .heading=${t('houseSettings.title')}
      .closeLabel=${t('houseSettings.close')}
      @sheet-close=${this.onSheetClose}
    >
      ${this.open ? this.renderBody() : nothing}
      <hp-dialog
        .open=${this.asking === 'return'}
        .heading=${t('houseSettings.return.title')}
        .line=${t(configSource(this.yaml, null).source === 'yaml' ? 'houseSettings.return.line' : 'houseSettings.return.lineNone')}
        .confirmLabel=${t('houseSettings.return.confirm')}
        .cancelLabel=${t('houseSettings.cancel')}
        @dialog-confirm=${this.onReturnConfirm}
        @dialog-cancel=${this.onDialogCancel}
      ></hp-dialog>
    </hp-sheet>`;
  }

  private renderBody() {
    const {t} = this.store.store;
    const hass = this.store.store.hass;
    const states = hass?.states ?? {};
    const problems = checkConfig(this.draft);
    const sections = formModel(FIELDS, this.draft, problems, t, inForce(this.draft, states, unitOf(hass?.config)));
    const section = sections.find(s => s.id === this.page);
    // a phone shows one column at a time
    const list = !this.compact || this.listing;
    const detail = !this.compact || !this.listing;
    return html`<div class="hs" ?data-listing=${this.listing}>
      ${
        list
          ? html`<nav class="secs" aria-label=${t('houseSettings.sections')}>
              <ul role="list">
                ${repeat(
                  PAGES,
                  id => id,
                  id =>
                    html`<li>
                      <button
                        type="button"
                        class="sec"
                        data-section=${id}
                        aria-current=${!this.compact && id === this.page ? 'page' : 'false'}
                        @click=${this.onSection}
                      >
                        <span class="hs-tile" style="background:${LOOK[id].color}" aria-hidden="true"
                          >${ico(LOOK[id].icon, 16)}</span
                        >
                        <span class="name">${t(`houseSettings.section.${id}`)}</span>
                        ${this.compact ? html`<span class="chev" aria-hidden="true">${ico('chev', 16)}</span>` : nothing}
                      </button>
                    </li>`,
                )}
              </ul>
            </nav>`
          : nothing
      }
      ${detail ? html`<div class="main">${this.renderHead(section)}${this.renderPage(section, states)}</div>` : nothing}
    </div>`;
  }

  // the page's head: Back (to the subjects from one of them, to the list on a phone), the title and its line, and what the last save did
  private renderHead(section: Section | undefined) {
    const {t} = this.store.store;
    const group = this.group === null ? undefined : section?.groups.find(g => g.id === this.group);
    const back = group !== undefined || this.compact;
    return html`<header class="hs-head">
      ${
        back
          ? html`<button
              type="button"
              class="backbtn"
              id="hs-back"
              aria-label=${t('houseSettings.back')}
              @click=${this.onBack}
            >
              ${ico('chevl', 18)}
            </button>`
          : nothing
      }
      <div class="titles">
        <h3 class="ptitle">${group?.title ?? t(`houseSettings.section.${this.page}`)}</h3>
        ${group ? nothing : html`<p class="blurb">${t(`houseSettings.blurb.${this.page}`)}</p>`}
      </div>
      <p class="hsnote" role="status" ?data-bad=${this.note?.bad === true}>${this.note?.text ?? ''}</p>
    </header>`;
  }

  private renderPage(
    section: Section | undefined,
    states: Record<string, {state?: string; attributes: Record<string, unknown>}>,
  ) {
    const {t} = this.store.store;
    if (this.page === ADVANCED) return this.renderAdvanced();
    if (!section) return nothing;
    // a section of subjects is the list of them until one is opened
    const subjects = section.groups.filter(g => g.id !== null);
    if (subjects.length > 0 && this.group === null)
      return html`<ul class="hs-card subs" role="list">
        ${subjects.map(g => {
          const used = g.fields.filter(f => f.value !== undefined || f.inForce !== undefined).length;
          const bad = g.fields.some(f => f.problems.length > 0);
          return html`<li>
            <button type="button" class="sub" data-group=${g.id ?? ''} @click=${this.onSubject}>
              <span class="name">${g.title}</span>
              <span class="count" ?data-bad=${bad}
                >${t('houseSettings.subject.count', {used, total: g.fields.length})}</span
              >
              <span class="chev" aria-hidden="true">${ico('chev', 16)}</span>
            </button>
          </li>`;
        })}
      </ul>`;
    const one: Section =
      this.group === null
        ? section
        : {...section, groups: section.groups.filter(g => g.id === this.group).map(g => ({...g, title: null}))};
    // what the form draws: the house picture as one field, and the entities Home Assistant lacks or of another kind marked (marks that a save does not wait on)
    const shown = markEntities(
      houseImageSection(one, getAt(this.draft, 'house_image'), checkConfig(this.draft), t),
      states as Parameters<typeof markEntities>[1],
      t,
    );
    return html`<hp-config-form
      .section=${shown}
      .entityOptions=${this.entityOptions}
      @field-change=${this.onFieldChange}
    >
      ${this.renderCustoms(shown)}
    </hp-config-form>`;
  }

  // Advanced: where the options are kept, a copy of them as YAML, and the way back to the YAML block
  private renderAdvanced() {
    const {t} = this.store.store;
    const yamlLeft = this.source === 'saved' && configSource(this.yaml, null).source === 'yaml';
    return html`<div class="hs-card adv">
        <p class="source">${t(SOURCE[this.source])}</p>
        ${yamlLeft ? html`<p class="left">${t('houseSettings.yamlLeft')}</p>` : nothing}
      </div>
      <div class="hs-card adv">
        <button type="button" class="act" id="hs-copy" ?disabled=${this.busy} @click=${this.onCopy}>
          <span class="name">${t('houseSettings.copyYaml')}</span>
          <span class="line">${t('houseSettings.copyYaml.line')}</span>
        </button>
        ${
          this.source === 'saved'
            ? html`<button type="button" class="act" id="hs-return" ?disabled=${this.busy} @click=${this.onReturn}>
                <span class="name crit">${t('houseSettings.returnYaml')}</span>
                <span class="line">${t('houseSettings.returnYaml.line')}</span>
              </button>`
            : nothing
        }
      </div>
      ${this.copied === null ? nothing : this.renderCopied(this.copied)}`;
  }

  // the browser gave no clipboard: the text in a box, selected, to copy by hand
  private renderCopied(text: string) {
    const {t} = this.store.store;
    return html`<div class="copied">
      <label for="hs-yaml">${t('houseSettings.copyYaml.select')}</label>
      <textarea id="hs-yaml" readonly rows="12" spellcheck="false" .value=${text} @focus=${this.onSelectAll}></textarea>
      <button type="button" class="abtn" @click=${this.onCopiedClose}>${t('houseSettings.copyYaml.close')}</button>
    </div>`;
  }

  // the custom fields a section has, each the shell's own element, and a line for one no element edits yet (the generic form slots each by its path)
  private renderCustoms(section: FormSection | undefined, readonly = false) {
    const {t} = this.store.store;
    const states = this.store.store.hass?.states ?? {};
    return customFields(section).map(f => {
      if (f.field.kind === 'custom' && f.field.element === 'hp-house-image-field')
        return this.renderHouseImage(f, readonly);
      if (f.field.kind === 'custom' && f.field.element === 'hp-rooms-editor') return this.renderRooms(f, readonly);
      if (f.field.kind === 'custom' && f.field.element === 'hp-reminders-editor')
        return html`<hp-reminders-editor
          slot=${f.path}
          .value=${f.value}
          .label=${f.label}
          .help=${f.help}
          .problems=${f.problems}
          .disabled=${readonly}
        ></hp-reminders-editor>`;
      if (f.field.kind === 'custom' && f.field.element === 'hp-names-editor') return this.renderNames(f, readonly);
      if (f.field.kind === 'custom' && f.field.element === 'hp-thread-names-field')
        return html`<hp-thread-names-field
          slot=${f.path}
          .path=${f.path}
          .value=${f.value}
          .label=${f.label}
          .help=${f.help}
          .words=${{
            address: t('houseSettings.network.thread.names.address'),
            name: t('houseSettings.network.thread.names.name'),
            add: t('houseSettings.network.thread.names.add'),
            remove: t('houseSettings.network.thread.names.remove'),
          }}
          .problems=${f.problems.map(p => p.text)}
          .disabled=${readonly}
        ></hp-thread-names-field>`;
      if (f.field.kind === 'custom' && f.field.element === 'hp-climate-station-field')
        return html`<hp-climate-station-field
          slot=${f.path}
          .value=${f.value}
          .label=${f.label}
          .help=${f.help}
          .words=${{
            nearest: t('houseSettings.climate_station.nearest'),
            none: t('houseSettings.climate_station.none'),
            station: t('houseSettings.climate_station.station'),
            idLabel: t('houseSettings.climate_station.id.label'),
            idHelp: t('houseSettings.climate_station.id.help'),
          }}
          .problems=${f.problems.map(p => p.text)}
          .disabled=${readonly}
        ></hp-climate-station-field>`;
      if (f.field.kind !== 'custom' || f.field.element !== 'hp-people-field')
        return (
          lightDeviceField(f, this.store.store, readonly) ??
          html`<p slot=${f.path} class="later">${f.label}: ${t('houseSettings.later')}</p>`
        );
      const value = getAt(this.draft, 'people');
      const people = value === undefined ? undefined : asList(value).map(String);
      return html`<hp-people-field
        slot=${f.path}
        .choices=${personChoices(states, people)}
        .label=${f.label}
        .help=${f.help}
        .problems=${f.problems.map(p => p.text)}
        .noEntity=${t('houseSettings.people.noEntity')}
        .empty=${t('houseSettings.people.empty')}
        .disabled=${readonly}
      ></hp-people-field>`;
    });
  }

  // the house picture: one for day and night, or a pair (spec 42, Install 10)
  private renderHouseImage(f: FieldModel, readonly = false) {
    const {t} = this.store.store;
    return html`<hp-house-image-field
      slot=${f.path}
      .value=${f.value}
      .label=${f.label}
      .help=${f.help}
      .problems=${f.problems.map(p => p.text)}
      .words=${{
        one: t('houseSettings.house_image.shape.one'),
        pair: t('houseSettings.house_image.shape.pair'),
        oneLabel: t('houseSettings.house_image.one.label'),
        oneHelp: t('houseSettings.house_image.one.help'),
        dayLabel: t('houseSettings.house_image.day.label'),
        dayHelp: t('houseSettings.house_image.day.help'),
        nightLabel: t('houseSettings.house_image.night.label'),
        nightHelp: t('houseSettings.house_image.night.help'),
      }}
      .disabled=${readonly}
    ></hp-house-image-field>`;
  }

  // Rooms (Install 11): the rooms as the draft has them, else the thermostats the panel finds by itself from it; its link to Names goes to that section as a tap on it would
  private renderRooms(f: FieldModel, readonly = false) {
    const states = this.store.store.hass?.states ?? {};
    const value = getAt(this.draft, 'rooms');
    return html`<hp-rooms-editor
      slot=${f.path}
      .value=${value}
      .found=${value === undefined ? resolveConfig(this.draft, states).rooms.map(r => r.climate) : []}
      .thermostats=${this.entityOptions({domains: ['climate']})}
      .entityOptions=${this.entityOptions}
      .label=${f.label}
      .help=${f.help}
      .problems=${f.problems}
      .disabled=${readonly}
      @room-names=${() => this.go('names')}
    ></hp-rooms-editor>`;
  }

  // Names (Install 13): the areas, devices and entities of the house a row may rename, each under the name Home Assistant gives it
  private renderNames(f: FieldModel, readonly = false) {
    const {hass, t} = this.store.store;
    const registries = hass ? registriesOf(hass) : {};
    const targets = hass
      ? nameTargets(hass.states, hass.areas, hass.devices, id => areaOf(id, registries), {
          area: t('houseSettings.names.kind.area'),
          device: t('houseSettings.names.kind.device'),
        })
      : [];
    return html`<hp-names-editor
      slot=${f.path}
      .value=${f.value}
      .targets=${targets}
      .label=${f.label}
      .help=${f.help}
      .problems=${f.problems}
      .disabled=${readonly}
    ></hp-names-editor>`;
  }

  // an entity field's options for its domains and device classes, worked out once for each filter and each hass
  private readonly entityOptions = (filter: PickerFilter): readonly PickerOption[] => {
    const {hass, names} = this.store.store;
    if (!hass) return [];
    if (this.optionsFor !== hass) {
      this.optionsFor = hass;
      this.options.clear();
    }
    const key = JSON.stringify(filter);
    let options = this.options.get(key);
    if (!options) {
      options = pickerOptions(hass.states, registriesOf(hass), names, filter);
      this.options.set(key, options);
    }
    return options;
  };

  // a change: into the draft at once, and saved once the typing has been quiet a moment
  private readonly onFieldChange = (e: CustomEvent<FieldChangeEvent>): void => {
    e.stopPropagation();
    // an option the config also takes under another name (`entities.grid` for `entities.grid_power`) is written under the descriptor's alone, so the two never disagree
    const also = FIELDS.find(f => f.path === e.detail.path)?.also ?? [];
    const draft = also.reduce((d, place) => setAt(d, place, undefined), this.draft);
    this.draft = setAt(draft, e.detail.path, e.detail.value);
    this.queue();
  };

  private queue(): void {
    clearTimeout(this.timer);
    // a mistake the change brought is said at once; the save waits for the fix
    this.note = this.held() ? {text: this.store.store.t('houseSettings.fixFirst'), bad: true} : null;
    this.timer = setTimeout(() => void this.flush(), SAVE_AFTER_MS);
  }

  /** Whether the draft has a mistake the saved options did not have: such a draft is not saved. */
  private held(): boolean {
    const before = new Set(checkConfig(this.baseline).map(sayProblem));
    return checkConfig(this.draft).some(p => !before.has(sayProblem(p)));
  }

  /** Saves what is not saved yet, now; one save at a time, a change made during one saved after it. */
  private flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.saving) return this.saving.then(() => this.flush());
    if (same(this.draft, this.baseline) || this.held()) return Promise.resolve();
    this.saving = this.save().finally(() => {
      this.saving = null;
    });
    return this.saving.then(() => (same(this.draft, this.baseline) || this.note?.bad ? undefined : this.flush()));
  }

  // one save: the key is read first, and a value other than the one the sheet knows is taken instead of written over; else the whole config goes up, and becomes the baseline
  private async save(): Promise<void> {
    const {t} = this.store.store;
    const api = this.api;
    if (!api) return;
    const config = this.draft;
    try {
      const now = await api.getSystemData(CONFIG_KEY, {stale: false});
      if (JSON.stringify(now ?? null) !== this.openedWith) {
        const {page, group, listing} = this;
        this.saved = now ?? null;
        this.at = null;
        this.begin();
        Object.assign(this, {page, group, listing});
        this.note = {text: t('houseSettings.conflict'), bad: true};
        this.dispatchEvent(new HouseConfigSavedEvent((now ?? null) as SavedConfigData | null));
        return;
      }
      const value: SavedConfigData = {version: SAVED_VERSION, config};
      await api.setSystemData(CONFIG_KEY, value);
      this.openedWith = JSON.stringify(value);
      this.baseline = config;
      this.source = 'saved';
      if (!this.held()) this.note = {text: t('houseSettings.saved'), bad: false};
      this.dispatchEvent(new HouseConfigSavedEvent(value));
    } catch (error) {
      this.note = {text: t('houseSettings.notSaved', {reason: rejectionReason(error)}), bad: true};
    }
  }

  private readonly onSection = (e: Event): void => {
    this.go((e.currentTarget as HTMLElement).dataset.section as Page);
  };

  // another entry of the list: at once, what is not saved yet saved on the way
  private go(to: Page): void {
    void this.flush();
    this.page = to;
    this.group = null;
    this.listing = false;
    if (!this.note?.bad) this.note = null;
    void this.updateComplete.then(() => this.renderRoot.querySelector('.main')?.scrollIntoView({block: 'start'}));
  }

  private readonly onSubject = (e: Event): void => {
    this.group = (e.currentTarget as HTMLElement).dataset.group as GroupId;
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('#hs-back')?.focus());
  };

  // Back: from a subject to its section's list of them; on a phone, from a section to the list of sections
  private readonly onBack = (): void => {
    void this.flush();
    if (this.group !== null) {
      const from = this.group;
      this.group = null;
      void this.updateComplete.then(() =>
        this.renderRoot.querySelector<HTMLElement>(`.sub[data-group="${from}"]`)?.focus(),
      );
      return;
    }
    this.listing = true;
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLElement>(`.sec[data-section="${this.page}"]`)?.focus(),
    );
  };

  // the inner sheet's Close, backdrop or swipe: what is not saved yet is saved, and the sheet closes
  private readonly onSheetClose = (e: Event): void => {
    e.stopPropagation();
    void this.flush();
    this.dispatchEvent(new CustomEvent('sheet-close', {bubbles: true, composed: true}));
  };

  private readonly onDialogCancel = (): void => {
    this.asking = null;
  };

  // Copy as YAML: the saved options as the emitter writes them, to the clipboard with a toast; where the browser has none, or refuses, in a box to select
  private readonly onCopy = async (): Promise<void> => {
    const {t} = this.store.store;
    await this.flush();
    const text = toYaml(this.baseline);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      this.copied = null;
      this.dispatchEvent(new ToastEvent(t('houseSettings.copyYaml.copied')));
    } catch {
      this.copied = text;
      await this.updateComplete;
      this.renderRoot.querySelector<HTMLTextAreaElement>('#hs-yaml')?.focus();
    }
  };

  private readonly onSelectAll = (e: Event): void => {
    (e.currentTarget as HTMLTextAreaElement).select();
  };

  private readonly onCopiedClose = (): void => {
    this.copied = null;
  };

  private readonly onReturn = (): void => {
    this.asking = 'return';
  };

  // Return to YAML: the key is emptied, and the YAML block (if any) is in force again; the sheet starts over from it
  private readonly onReturnConfirm = async (): Promise<void> => {
    const {t} = this.store.store;
    const api = this.api;
    this.asking = null;
    if (!api || this.busy) return;
    clearTimeout(this.timer);
    this.busy = true;
    try {
      await this.saving;
      await api.setSystemData(CONFIG_KEY, null);
    } catch (error) {
      this.note = {text: t('houseSettings.returnFailed', {reason: rejectionReason(error)}), bad: true};
      return;
    } finally {
      this.busy = false;
    }
    this.saved = null;
    this.at = null;
    this.begin();
    this.page = ADVANCED;
    this.listing = false;
    this.note = {text: t(this.source === 'yaml' ? 'houseSettings.returned' : 'houseSettings.returnedNone'), bad: false};
    this.dispatchEvent(new HouseConfigSavedEvent(null));
  };
}

if (!customElements.get('hp-house-settings')) customElements.define('hp-house-settings', HouseSettings);
