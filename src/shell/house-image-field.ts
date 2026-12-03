// <hp-house-image-field>: House settings' house picture (spec 42, Install 10): a choice between one picture for day and night and a pair, then the address of each with a small preview,
// in place of the two plain address fields the descriptors give (`house_image.day` and `.night`), since `house_image` is written either way and the choice is what an admin decides first.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure helpers of `house-image.ts`, a controlled component: the option's value, the words and `disabled` down, one
// `field-change` `{path: 'house_image', value}` up, the event `<hp-config-form>` says for its own fields, so its owner applies it the same way. One picture is written as the address alone, a pair as
// `{day, night}`; a box emptied takes its key away, and both emptied take the option away.
// The preview is an `<img>` that shows once it has loaded and stays hidden when it fails, with no word: an address being typed fails on every keystroke.
// Must not: read Home Assistant or the config itself, keep a value beyond the shape chosen, check the address (the config's problems come in worded), save, or import a feature.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import type {FieldChangeEvent} from '../ui/config-form.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import type {FieldChangeDetail} from '../ui/field.ts';
import '../ui/field.ts'; // defines <hp-field>
import '../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail} from '../ui/seg.ts';
import {common} from '../ui/styles/index.ts';
import {forShadow} from '../ui/styles/host.ts';
import ownCss from './house-image-field.element.css?inline';
import {houseImageValue, picturesOf, shapeOf, type Shape} from './house-image.ts';

const textOf = (v: unknown): string => (typeof v === 'string' ? v : '');
const PATH = 'house_image';

/** The words the field says, worded by the sheet. */
export interface HouseImageWords {
  one: string;
  pair: string;
  oneLabel: string;
  oneHelp: string;
  dayLabel: string;
  dayHelp: string;
  nightLabel: string;
  nightHelp: string;
}

export class HouseImageField extends LitElement {
  static override properties = {
    value: {attribute: false},
    label: {},
    help: {},
    problems: {attribute: false},
    words: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    shape: {state: true},
  };
  /** The `house_image` option as the draft holds it: an address, a `{day, night}` block, or nothing. */
  declare value: unknown;
  declare label: string;
  declare help: string;
  /** What is wrong with the option, worded. */
  declare problems: readonly string[];
  declare words: HouseImageWords;
  /** Read-only: the YAML source. */
  declare disabled: boolean;
  /** The shape on screen: what the option is written in, until the admin picks the other. */
  declare shape: Shape;

  static override styles = [common, unsafeCSS(forShadow(ownCss))];

  constructor() {
    super();
    this.value = undefined;
    this.label = '';
    this.help = '';
    this.problems = [];
    this.words = {
      one: '',
      pair: '',
      oneLabel: '',
      oneHelp: '',
      dayLabel: '',
      dayHelp: '',
      nightLabel: '',
      nightHelp: '',
    };
    this.disabled = false;
    this.shape = 'one';
    new AppearanceConsumer(this);
  }

  // a pair written (or put back by Cancel) shows as a pair; one address keeps the shape on screen, since a pair whose halves are the same reads as one
  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('value') && shapeOf(this.value) === 'pair') this.shape = 'pair';
  }

  protected override render() {
    const w = this.words;
    const invalid = this.problems.length > 0;
    const described = [this.help ? 'help' : '', invalid ? 'problem' : ''].filter(Boolean).join(' ');
    const {day, night} = picturesOf(this.value);
    return html`<div class="hi" ?data-invalid=${invalid}>
      <span id="label" class="label">${this.label}</span>
      <div role="group" aria-labelledby="label" aria-describedby=${described || nothing}>
        <hp-seg
          .options=${[
            {value: 'one', label: w.one},
            {value: 'pair', label: w.pair},
          ]}
          .value=${this.shape}
          .label=${this.label}
          ?disabled=${this.disabled}
          @change=${this.onShape}
        ></hp-seg>
      </div>
      ${this.help ? html`<p id="help" class="help">${this.help}</p>` : nothing}
      ${
        this.shape === 'one'
          ? this.renderAddress('one', w.oneLabel, w.oneHelp, day)
          : [
              this.renderAddress('day', w.dayLabel, w.dayHelp, day),
              this.renderAddress('night', w.nightLabel, w.nightHelp, night),
            ]
      }
      ${invalid ? html`<p id="problem" class="problem">${this.problems.map(p => html`<span>${p}</span>`)}</p>` : nothing}
    </div>`;
  }

  // an address box and, once it has loaded, its picture beside it
  private renderAddress(which: 'one' | 'day' | 'night', label: string, help: string, url: string) {
    return html`<div class="row" data-picture=${which}>
      <hp-field
        .kind=${'url'}
        .label=${label}
        .help=${help}
        .value=${url}
        ?disabled=${this.disabled}
        @change=${(e: CustomEvent<FieldChangeDetail>) => this.onAddress(e, which)}
      ></hp-field>
      ${url.trim() === '' ? nothing : html`<img class="preview" src=${url} alt="" hidden @load=${this.onLoad} @error=${this.onFail} />`}
    </div>`;
  }

  private readonly onLoad = (e: Event): void => {
    (e.target as HTMLImageElement).hidden = false;
  };

  private readonly onFail = (e: Event): void => {
    (e.target as HTMLImageElement).hidden = true;
  };

  // the shape alone changes nothing written until it must: a pair from one address shows that address twice; one from a pair keeps the day (the night when there is no day)
  private readonly onShape = (e: CustomEvent<SegChangeDetail>): void => {
    e.stopPropagation();
    const shape = e.detail.value === 'pair' ? 'pair' : 'one';
    if (shape === this.shape) return;
    this.shape = shape;
    if (shape === 'one' && shapeOf(this.value) === 'pair') {
      const {day, night} = picturesOf(this.value);
      this.say(houseImageValue('one', day || night, ''));
    }
  };

  private onAddress(e: CustomEvent<FieldChangeDetail>, which: 'one' | 'day' | 'night'): void {
    e.stopPropagation();
    const url = textOf(e.detail.value);
    const {day, night} = picturesOf(this.value);
    if (which === 'one') this.say(houseImageValue('one', url, ''));
    else this.say(houseImageValue('pair', which === 'day' ? url : day, which === 'night' ? url : night));
  }

  private say(value: unknown): void {
    this.dispatchEvent(
      new CustomEvent<FieldChangeEvent>('field-change', {bubbles: true, composed: true, detail: {path: PATH, value}}),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-house-image-field': HouseImageField;
  }
}

if (!customElements.get('hp-house-image-field')) customElements.define('hp-house-image-field', HouseImageField);
