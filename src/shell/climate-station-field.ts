// <hp-climate-station-field>: House settings' Climate station (spec 42, Install 13): the option's three states as one choice, the nearest station (the option left out), none (`false`) or this station,
// and under the last the station's climate identifier, a text that YAML may have read as a number.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns), as `<hp-people-field>` is: `value` (the draft's `climate_station` as it is), the words, the problems and `disabled`
// down; one `field-change` `{path: 'climate_station', value}` up, the event `<hp-config-form>` says for its own fields: nothing for the nearest station, `false` for none, the identifier as typed for
// a station. Choosing "This station" before an identifier is typed is the one thing it keeps: the option says the nearest until there is one to say.
// Must not: read Home Assistant or the config itself, check an identifier (`checkConfig` does), look a station up, save, or import a feature.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import type {FieldChangeDetail} from '../ui/field.ts';
import '../ui/field.ts'; // defines <hp-field>
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {tabStops} from '../ui/controllers/focus-containment.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './climate-station-field.element.css?inline';

/** The three states of the option. */
type Mode = 'nearest' | 'none' | 'station';

/** What the field says, in the panel's language. */
export interface ClimateStationWords {
  nearest: string;
  none: string;
  station: string;
  idLabel: string;
  idHelp: string;
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-station-field': ClimateStationField;
  }
}

/** The identifier the option holds: a text, or a number YAML read unquoted; anything else is none. */
const identifier = (v: unknown): string | null =>
  typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : null;

export class ClimateStationField extends LitElement {
  static override properties = {
    value: {attribute: false},
    label: {},
    help: {},
    words: {attribute: false},
    problems: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    choosing: {state: true},
  };
  /** The draft's `climate_station` as it is: undefined for the nearest station, false for none, an identifier for a station. */
  declare value: unknown;
  declare label: string;
  declare help: string;
  declare words: ClimateStationWords;
  /** What is wrong with the option, one sentence each. */
  declare problems: readonly string[];
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  /** "This station" is chosen and no identifier is typed yet. */
  declare private choosing: boolean;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  // what this field said last: a value that comes back as something else (Cancel, another save) ends a choice of "This station" with nothing typed
  private said: unknown = undefined;

  constructor() {
    super();
    this.value = undefined;
    this.label = '';
    this.help = '';
    this.words = {nearest: '', none: '', station: '', idLabel: '', idHelp: ''};
    this.problems = [];
    this.disabled = false;
    this.choosing = false;
    new AppearanceConsumer(this);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('value') && this.value !== this.said) this.choosing = false;
  }

  private get mode(): Mode {
    if (identifier(this.value) !== null || this.choosing) return 'station';
    return this.value === false ? 'none' : 'nearest';
  }

  protected override render() {
    const mode = this.mode;
    const {words} = this;
    return html`<div class="station">
      <hp-field
        class="mode"
        .kind=${'choice'}
        .label=${this.label}
        .help=${this.help}
        .value=${mode}
        .options=${[
          {value: 'nearest', label: words.nearest},
          {value: 'none', label: words.none},
          {value: 'station', label: words.station},
        ]}
        .problems=${mode === 'station' ? [] : this.problems}
        ?disabled=${this.disabled}
        @change=${this.onMode}
      ></hp-field>
      ${
        mode === 'station'
          ? html`<hp-field
              class="id"
              .kind=${'text'}
              .label=${words.idLabel}
              .help=${words.idHelp}
              .value=${identifier(this.value) ?? ''}
              .problems=${this.problems}
              ?disabled=${this.disabled}
              @change=${this.onId}
            ></hp-field>`
          : nothing
      }
    </div>`;
  }

  private readonly onMode = (e: CustomEvent<FieldChangeDetail>): void => {
    e.stopPropagation();
    const mode = e.detail.value as Mode;
    this.choosing = mode === 'station';
    if (mode === 'station') {
      void this.updateComplete.then(() => {
        const box = this.renderRoot.querySelector('hp-field.id');
        if (box) tabStops(box)[0]?.focus();
      });
      return;
    }
    this.say(mode === 'none' ? false : undefined);
  };

  private readonly onId = (e: CustomEvent<FieldChangeDetail>): void => {
    e.stopPropagation();
    const id = typeof e.detail.value === 'string' ? e.detail.value.trim() : '';
    this.choosing = true;
    this.say(id || undefined);
  };

  private say(value: unknown): void {
    this.said = value;
    this.dispatchEvent(
      new CustomEvent('field-change', {bubbles: true, composed: true, detail: {path: 'climate_station', value}}),
    );
  }
}

if (!customElements.get('hp-climate-station-field'))
  customElements.define('hp-climate-station-field', ClimateStationField);
