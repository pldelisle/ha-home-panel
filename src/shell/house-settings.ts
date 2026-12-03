// <hp-house-settings>: House settings (spec 42, Install 9), every option of the config on screen for an admin: the sections on the left (a select on a phone), the chosen one drawn by the kit's
// `<hp-config-form>` from the field descriptors, a banner naming where the options come from, Import and edit here under the YAML source, and a draft per section with Save and Cancel.
// Pattern: a humble object over pure parts (Meszaros, xUnit Test Patterns): `configSource` names the source, `formModel` and `checkConfig` make what the form draws, `takeSection` and `sectionChanged` keep a section's
// draft, and the edits are `setAt`'s (src/core/config-fields.ts, ADR 0055); a save is optimistic concurrency by a read before the write (Fowler, Patterns of Enterprise Application Architecture, "Optimistic Offline Lock"),
// refused when the key changed since the sheet opened. It composes the kit's `<hp-sheet>` (`keep-draft`: its Close only asks, so a change is never dropped unasked) and `<hp-dialog>`; a saved config goes up
// as `HouseConfigSavedEvent`, which the shell takes at once (ADR 0054). It is a lazy chunk of its own, fetched the first time an admin opens it. The People field is `<hp-people-field>` and the Rooms section `<hp-rooms-editor>` (Install 11), both in this folder.
// The house picture is `<hp-house-image-field>` in place of its two address fields (Install 10), and an entity field whose entity Home Assistant lacks, or is of another kind, is marked (`entity-marks.ts`).
// Must not: import a feature (it draws a section with the kit and the shell), resolve or apply the config (the shell's store does), merge the YAML block with the saved options, listen for Escape (the sheet host asks it), or open itself.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {checkConfig, isRecord, pruneConfig, resolveConfig} from '../core/config.ts';
import {
  FIELDS,
  SECTION_IDS,
  formModel,
  getAt,
  sectionChanged,
  setAt,
  takeSection,
  type Draft,
  type FieldModel,
  type Section,
  type SectionId,
} from '../core/config-fields.ts';
import {CONFIG_KEY, SAVED_VERSION, configSource, type ConfigSourceName} from '../core/config-source.ts';
import type {SavedConfigData} from '../core/ha.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import {registriesOf} from '../core/registry.ts';
import {personChoices} from '../providers/people.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {apiContext} from '../ui/contexts.ts';
import type {FieldChangeEvent} from '../ui/config-form.ts';
import '../ui/config-form.ts'; // defines <hp-config-form>
import '../ui/dialog.ts'; // defines <hp-dialog>
import {pickerOptions, type PickerFilter, type PickerOption} from '../ui/picker-options.ts';
import '../ui/sheet.ts'; // defines <hp-sheet>
import {button, common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import {markEntities} from './entity-marks.ts';
import {houseImageSection} from './house-image.ts';
import './house-image-field.ts'; // defines <hp-house-image-field>
import ownCss from './house-settings.element.css?inline';
import {lightDeviceField} from './light-device-fields.ts';
import './people-field.ts'; // defines <hp-people-field>
import './rooms-editor.ts'; // defines <hp-rooms-editor>

/** The sheet saved the options (Import, or Save): `value` is what the key holds now, which the shell takes without reading it again. */
export class HouseConfigSavedEvent extends CustomEvent<{value: SavedConfigData}> {
  constructor(value: SavedConfigData) {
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

/** The banner's words for each source. */
const BANNER: Record<ConfigSourceName, MessageKey> = {
  yaml: 'houseSettings.source.yaml',
  saved: 'houseSettings.source.saved',
  none: 'houseSettings.source.none',
};

/** The key Home Assistant adds to a custom panel's config: not an option, so Import leaves it in the YAML. */
const HOME_ASSISTANT_KEY = '_panel_custom';

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Whether any field of the section shows a problem (a field's problems are those at its path or under it). */
const hasProblem = (section: Section | undefined): boolean =>
  !!section?.groups.some(g => g.fields.some(f => f.problems.length > 0));

/** The custom fields of a section, by the element each names. */
const customFields = (section: Section | undefined): FieldModel[] =>
  section?.groups.flatMap(g => g.fields.filter(f => f.field.kind === 'custom')) ?? [];

/** What is waiting on the Discard dialog: another section, or the sheet's close. */
type Pending = {to: SectionId} | {close: true};

/** The line under the form: what the last Save or Import did. */
interface Note {
  text: string;
  bad: boolean;
}

export class HouseSettings extends LitElement {
  static override properties = {
    open: {type: Boolean, reflect: true},
    yaml: {attribute: false},
    saved: {attribute: false},
    section: {state: true},
    draft: {state: true},
    asking: {state: true},
    busy: {state: true},
    note: {state: true},
    imported: {state: true},
  };
  /** On screen: the shell binds it to the sheet host's `isOpen`. Opening starts the draft from the options in force. */
  declare open: boolean;
  /** The panel's YAML options as Home Assistant gave them (`panel.config`). */
  declare yaml: unknown;
  /** The key's raw value as the shell last read it: null when nothing is saved. */
  declare saved: unknown;
  declare private section: SectionId;
  declare private draft: Draft;
  declare private asking: 'import' | 'discard' | null;
  declare private busy: boolean;
  declare private note: Note | null;
  declare private imported: boolean;

  static override styles = [common, button, unsafeCSS(forShadow(ownCss))];

  // `t`, the house's states and its names; the sheet reads no entity it must follow while open
  private readonly store = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private api: PanelApi | undefined;
  /** Where the options came from when the sheet opened, and after an Import. */
  private source: ConfigSourceName = 'none';
  /** The options as saved (or as the YAML holds them), which a section's draft is compared with and Cancel goes back to. */
  private baseline: Draft = {};
  /** The key's value when the sheet opened (or after its own last write), as JSON: a save that finds anything else refuses. */
  private openedWith = 'null';
  private pending: Pending | null = null;
  // the entity picker's options for each filter, for one hass: an entity section has a hundred pickers
  private optionsFor: unknown = null;
  private readonly options = new Map<string, readonly PickerOption[]>();

  constructor() {
    super();
    this.open = false;
    this.yaml = undefined;
    this.saved = null;
    this.section = SECTION_IDS[0];
    this.draft = {};
    this.asking = null;
    this.busy = false;
    this.note = null;
    this.imported = false;
    new ContextConsumer(this, {
      context: apiContext,
      subscribe: false,
      callback: api => {
        this.api = api;
      },
    });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // each opening starts from the options in force; while open, a new value from the shell (its own save, taken) does not touch the draft
    if (changed.has('open') && this.open) this.begin();
  }

  private begin(): void {
    const {source, config} = configSource(this.yaml, this.saved);
    this.source = source;
    this.baseline = isRecord(config) ? config : {};
    this.draft = this.baseline;
    this.openedWith = JSON.stringify(this.saved ?? null);
    this.pending = null;
    this.asking = null;
    this.note = null;
    this.imported = false;
  }

  /** The section has a change not saved. */
  private get dirty(): boolean {
    return sectionChanged(this.baseline, this.draft, this.section);
  }

  /**
   * Escape, through the sheet host: true when the sheet holds a change and asks first (Discard, Keep editing), and so stays open; false when it may close now.
   */
  askBeforeClose(): boolean {
    if (this.asking !== null) return true;
    if (!this.dirty) return false;
    this.ask({close: true});
    return true;
  }

  protected override render() {
    const {t} = this.store.store;
    return html`<hp-sheet
      .open=${this.open}
      .fullScreen=${true}
      .keepDraft=${true}
      .icon=${'house'}
      .color=${'var(--c-home)'}
      .heading=${t('houseSettings.title')}
      .closeLabel=${t('houseSettings.close')}
      @sheet-close=${this.onSheetClose}
    >
      ${this.open ? this.renderBody() : nothing}
      <hp-dialog
        .open=${this.asking === 'import'}
        .heading=${t('houseSettings.import.title')}
        .line=${t('houseSettings.import.line')}
        .confirmLabel=${t('houseSettings.import.confirm')}
        .cancelLabel=${t('houseSettings.cancel')}
        @dialog-confirm=${this.onImportConfirm}
        @dialog-cancel=${this.onDialogCancel}
      ></hp-dialog>
      <hp-dialog
        .open=${this.asking === 'discard'}
        .heading=${t('houseSettings.discard.title')}
        .line=${t('houseSettings.discard.line', {section: t(`houseSettings.section.${this.section}`)})}
        .confirmLabel=${t('houseSettings.discard.confirm')}
        .cancelLabel=${t('houseSettings.discard.keep')}
        @dialog-confirm=${this.onDiscard}
        @dialog-cancel=${this.onDialogCancel}
      ></hp-dialog>
    </hp-sheet>`;
  }

  private renderBody() {
    const {t} = this.store.store;
    const problems = checkConfig(this.draft);
    const sections = formModel(FIELDS, this.draft, problems, t);
    const section = sections.find(s => s.id === this.section);
    // what the form draws: the house picture as one field, and the entities Home Assistant lacks or of another kind marked (marks that Save does not wait on)
    const shown =
      section &&
      markEntities(
        houseImageSection(section, getAt(this.draft, 'house_image'), problems, t),
        this.store.store.hass?.states ?? {},
        t,
      );
    const readonly = this.source === 'yaml';
    return html`<div class="hs">
      <nav class="secs" aria-label=${t('houseSettings.sections')}>
        <ul role="list">
          ${repeat(
            sections,
            s => s.id,
            s =>
              html`<li>
                <button
                  type="button"
                  class="sec"
                  data-section=${s.id}
                  aria-current=${s.id === this.section ? 'page' : 'false'}
                  @click=${this.onSection}
                >
                  ${s.title}
                </button>
              </li>`,
          )}
        </ul>
      </nav>
      <label class="pick">
        <span class="sr">${t('houseSettings.sections')}</span>
        <select class="secselect" .value=${this.section} @change=${this.onSectionSelect}>
          ${sections.map(s => html`<option value=${s.id} ?selected=${s.id === this.section}>${s.title}</option>`)}
        </select>
      </label>
      <div class="main">
        <div class="banner" data-source=${this.source}>
          <p>${t(BANNER[this.source])}</p>
          ${
            readonly
              ? html`<button
                  type="button"
                  class="abtn primary"
                  id="hs-import"
                  ?disabled=${this.busy}
                  @click=${this.onImport}
                >
                  ${t('houseSettings.import')}
                </button>`
              : nothing
          }
        </div>
        ${this.imported ? html`<p class="imported">${t('houseSettings.imported')}</p>` : nothing}
        <hp-config-form
          .section=${shown}
          .readonly=${readonly}
          .entityOptions=${this.entityOptions}
          @field-change=${this.onFieldChange}
        >
          ${this.renderCustoms(shown, readonly)}
        </hp-config-form>
        ${readonly ? html`<p class="hsnote" role="status">${this.note?.text ?? ''}</p>` : this.renderBar(section)}
      </div>
    </div>`;
  }

  // the custom fields a section has: People's own element, and a line for those a later version edits here (the generic form slots each by its path)
  private renderCustoms(section: Section | undefined, readonly: boolean) {
    const {t} = this.store.store;
    const states = this.store.store.hass?.states ?? {};
    return customFields(section).map(f => {
      if (f.field.kind === 'custom' && f.field.element === 'hp-house-image-field')
        return this.renderHouseImage(f, readonly);
      if (f.field.kind === 'custom' && f.field.element === 'hp-rooms-editor') return this.renderRooms(f, readonly);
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
  private renderHouseImage(f: FieldModel, readonly: boolean) {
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
  private renderRooms(f: FieldModel, readonly: boolean) {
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

  // the line of what happened and the two buttons: Save while the section has a change and no problem, Cancel while it has a change
  private renderBar(section: Section | undefined) {
    const {t} = this.store.store;
    const dirty = this.dirty;
    return html`<div class="bar">
      <p class="hsnote" role="status" ?data-bad=${this.note?.bad === true}>${this.note?.text ?? ''}</p>
      <button type="button" class="abtn" id="hs-cancel" ?disabled=${!dirty || this.busy} @click=${this.onCancel}>
        ${t('houseSettings.cancel')}
      </button>
      <button
        type="button"
        class="abtn primary"
        id="hs-save"
        ?disabled=${!dirty || hasProblem(section) || this.busy}
        @click=${this.onSave}
      >
        ${t('houseSettings.save')}
      </button>
    </div>`;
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

  private readonly onFieldChange = (e: CustomEvent<FieldChangeEvent>): void => {
    e.stopPropagation();
    if (this.source === 'yaml') return;
    // an option the config also takes under another name (`entities.grid` for `entities.grid_power`) is written under the descriptor's alone, so the two never disagree
    const also = FIELDS.find(f => f.path === e.detail.path)?.also ?? [];
    const draft = also.reduce((d, place) => setAt(d, place, undefined), this.draft);
    this.draft = setAt(draft, e.detail.path, e.detail.value);
    this.note = null;
  };

  private readonly onSection = (e: Event): void => {
    this.go((e.currentTarget as HTMLElement).dataset.section as SectionId);
  };

  private readonly onSectionSelect = (e: Event): void => {
    const select = e.currentTarget as HTMLSelectElement;
    const to = select.value as SectionId;
    // the select shows the section in force until the person has said Discard
    select.value = this.section;
    this.go(to);
  };

  // another section: at once when this one holds no change, else after Discard
  private go(to: SectionId): void {
    if (to === this.section) return;
    if (this.dirty) return this.ask({to});
    this.section = to;
    this.note = null;
  }

  private ask(pending: Pending): void {
    this.pending = pending;
    this.asking = 'discard';
  }

  // the inner sheet's Close, backdrop or swipe: the sheet closes at once with nothing to lose, else after Discard
  private readonly onSheetClose = (e: Event): void => {
    e.stopPropagation();
    if (this.dirty) return this.ask({close: true});
    this.close();
  };

  private close(): void {
    this.dispatchEvent(new CustomEvent('sheet-close', {bubbles: true, composed: true}));
  }

  private readonly onDiscard = (): void => {
    const pending = this.pending;
    this.asking = null;
    this.pending = null;
    this.draft = takeSection(this.draft, this.baseline, this.section);
    this.note = null;
    if (pending && 'to' in pending) this.section = pending.to;
    else if (pending) this.close();
  };

  private readonly onDialogCancel = (): void => {
    this.asking = null;
    this.pending = null;
  };

  private readonly onCancel = (): void => {
    this.draft = takeSection(this.draft, this.baseline, this.section);
    this.note = null;
  };

  private readonly onImport = (): void => {
    this.asking = 'import';
  };

  // Import: the YAML options, pruned of what `checkConfig` reports (and of Home Assistant's own key), become the saved ones
  private readonly onImportConfirm = (): void => {
    this.asking = null;
    const config = Object.fromEntries(
      Object.entries(pruneConfig(this.yaml)).filter(([key]) => key !== HOME_ASSISTANT_KEY),
    );
    void this.write(config, () => {
      this.source = 'saved';
      this.imported = true;
    });
  };

  // Save: the key is read first, and a value other than the one the sheet opened with refuses the save; else the section's changes go into the saved options, whole
  private readonly onSave = async (): Promise<void> => {
    const {t} = this.store.store;
    const api = this.api;
    if (!api || this.busy) return;
    this.busy = true;
    try {
      const now = await api.getSystemData(CONFIG_KEY, {stale: false});
      if (JSON.stringify(now ?? null) !== this.openedWith) {
        this.note = {text: t('houseSettings.conflict'), bad: true};
        return;
      }
    } catch (error) {
      this.note = {text: t('houseSettings.notSaved', {reason: rejectionReason(error)}), bad: true};
      return;
    } finally {
      this.busy = false;
    }
    const config = takeSection(this.baseline, this.draft, this.section);
    await this.write(config, () => {
      this.source = 'saved';
      this.note = {text: t('houseSettings.saved'), bad: false};
    });
  };

  // writes the whole config, and on success makes it the baseline and the draft, and tells the shell; a refusal says why and keeps the draft
  private async write(config: Draft, done: () => void): Promise<void> {
    const {t} = this.store.store;
    const api = this.api;
    if (!api) return;
    const value: SavedConfigData = {version: SAVED_VERSION, config};
    this.busy = true;
    try {
      await api.setSystemData(CONFIG_KEY, value);
    } catch (error) {
      const key = this.source === 'yaml' ? 'houseSettings.importFailed' : 'houseSettings.notSaved';
      this.note = {text: t(key, {reason: rejectionReason(error)}), bad: true};
      return;
    } finally {
      this.busy = false;
    }
    this.openedWith = JSON.stringify(value);
    this.baseline = config;
    this.draft = config;
    this.note = null;
    done();
    this.dispatchEvent(new HouseConfigSavedEvent(value));
  }
}

if (!customElements.get('hp-house-settings')) customElements.define('hp-house-settings', HouseSettings);
