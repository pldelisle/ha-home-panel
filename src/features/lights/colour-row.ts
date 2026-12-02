// <hp-colour-row>: the colour row of a room's sheet: eight swatches (a radio group) and a wheel with its hue and saturation sliders, or, while Adaptive
// Lighting adapts the colour, the line that says why and the switch that stops it.
// Pattern: controlled component over a humble object (Meszaros, xUnit Test Patterns): it draws the model's `ColourRowView` and says `colour-pick` or `colour-stop`
// (Lit docs, Events); the swatches' keys are the radio group's (`seg-keys.ts`, as `<hp-seg>` has them), the wheel is for a finger and the two sliders are its keyboard's way:
// two `<hp-slider>`s (spec 43, Controls 7) whose whole rail is the scale they set, a hue's colours and a saturation's white to the colour (`--slider-track`).
// Must not: send a service call, read the store or an entity, word a string (the view holds every word), or hold the colour (the house does, the view carries it).
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {styleMap} from 'lit/directives/style-map.js';
import {hsAt, pointAt, rgbOfHs, type Hs} from './colour.ts';
import type {ColourRowView, WheelSlider} from './model.ts';
import rowOwn from './colour-row.element.css?inline';
import rowsCss from './sheet-rows.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {ico} from '../../ui/icons.ts';
import {moveTo, tabStop} from '../../ui/seg-keys.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import '../../ui/slider.ts'; // defines <hp-slider>
import type {SliderDetail} from '../../ui/slider.ts';
import type {SwitchChangeDetail} from '../../ui/switch.ts';
import '../../ui/switch.ts'; // defines <hp-switch>

/** A colour was picked: by a swatch, by the wheel's release, or by a slider. The warm white's swatch adds the `kelvin` it sends to the lights that take one. */
export class ColourPickEvent extends CustomEvent<{hs: Hs; kelvin?: number}> {
  constructor(hs: Hs, kelvin?: number) {
    super('colour-pick', {bubbles: true, composed: true, detail: {hs, kelvin}});
  }
}

/** The switch of the line that says why the row is hidden was turned off: Adaptive Lighting is to stop adapting the colour. */
export class ColourStopEvent extends Event {
  constructor() {
    super('colour-stop', {bubbles: true, composed: true});
  }
}

/** How long the wheel keeps the colour a finger chose when the house does not answer (a refused call): then the view's colour is drawn again. */
const HOLD_MS = 2500;

/** The sliders' steps: a key sends one command, so a step is a visible change (the pills' steps are 10 % and 100 K). */
const HUE_STEP = 15;
const SATURATION_STEP = 10;

/** The saturation a hue key starts from when the lights show a white, and the hue a saturation key does: a hue is only seen at full colour. */
const WHITE_START: Hs = [0, 100];

/** The hue slider's rail: every hue, round the wheel from red to red. */
const HUE_TRACK = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map(h => `hsl(${h} 100% 50%)`).join(', ')})`;

export class ColourRow extends LitElement {
  static override properties = {
    view: {attribute: false},
    live: {state: true},
  };
  declare view: ColourRowView | undefined;
  /** The colour the finger chose on the wheel, until the house answers; null shows the view's. */
  declare private live: Hs | null;
  private pressed = false;
  /** The pointer that holds the wheel, null while none does. */
  private pointer: number | null = null;
  private hold: ReturnType<typeof setTimeout> | undefined;

  // the feature's grouped rows (an inset list), then the element's own rules (colour-row.element.css)
  static override styles = [common, unsafeCSS(forShadow(rowsCss)), unsafeCSS(forShadow(rowOwn))];

  constructor() {
    super();
    this.view = undefined;
    this.live = null;
    // `glass` and `design` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.hold);
  }

  // a new view is the house's answer: the finger's colour gives way to it, unless the finger is still down
  protected override willUpdate(changed: PropertyValues): void {
    if (
      changed.has('view') &&
      !this.pressed &&
      !sameHs(wheelOf(changed.get('view') as ColourRowView | undefined), wheelOf(this.view))
    )
      this.live = null;
  }

  protected override render() {
    const v = this.view;
    if (!v) return nothing;
    return v.kind === 'adapted' ? this.renderAdapted(v) : this.renderPick(v);
  }

  private renderAdapted(v: Extract<ColourRowView, {kind: 'adapted'}>) {
    return html`<div class="lgrp" data-l="colour-adapted">
      <div class="lgr">
        <span class="lgi" style=${styleMap({'--gi': '#B8742A'})}>${ico('palette', 19)}</span
        ><span class="tx"><b>${v.title}</b><small>${v.line}</small></span
        ><hp-switch
          data-l="colourstop"
          data-id=${v.stop.id}
          .checked=${v.stop.on}
          .disabled=${!v.stop.available}
          .label=${v.stop.label}
          @change=${this.onStop}
        ></hp-switch>
      </div>
    </div>`;
  }

  private renderPick(v: Extract<ColourRowView, {kind: 'pick'}>) {
    const stop = tabStop(v.swatches.map(s => ({...s, disabled: v.disabled})));
    const hs = this.live ?? v.wheel.hs;
    const dot = hs ? pointAt(hs) : null;
    return html`<div class="lgrp crow" data-l="colour">
      <div class="chead">
        <span class="lgi" style=${styleMap({'--gi': '#B8742A'})}>${ico('palette', 19)}</span><b>${v.title}</b>
      </div>
      <div class="cswatches" role="radiogroup" aria-label=${v.pickLabel} @keydown=${this.onKey}>
        ${v.swatches.map(
          (s, index) =>
            html`<button
              type="button"
              class="csw"
              role="radio"
              aria-checked=${s.checked ? 'true' : 'false'}
              aria-label=${s.label}
              title=${s.label}
              tabindex=${index === stop ? 0 : -1}
              data-l="swatch"
              data-swatch=${s.key}
              ?disabled=${v.disabled}
              style=${styleMap({'--sw': s.paint})}
              @click=${() => this.pick(s.hs, s.kelvin)}
            >
              <span class="ck" aria-hidden="true">${ico('check', 18)}</span>
            </button>`,
        )}
      </div>
      <div class="cwheelbox">
        <div
          class="cwheel${v.disabled ? ' off' : ''}"
          data-l="wheel"
          aria-hidden="true"
          @pointerdown=${this.onDown}
          @pointermove=${this.onMove}
          @pointerup=${this.onUp}
          @pointercancel=${this.onCancel}
        >
          ${
            dot
              ? html`<span
                  class="cdot"
                  style=${styleMap({left: `${dot.x * 100}%`, top: `${dot.y * 100}%`, '--dot': rgbOfHs(hs!)})}
                ></span>`
              : nothing
          }
        </div>
        <div class="csliders" role="group" aria-label=${v.wheel.label}>
          ${this.renderSlider('hue', v.wheel.hue, v.disabled, 0)}${this.renderSlider(
            'saturation',
            v.wheel.saturation,
            v.disabled,
            1,
          )}
        </div>
      </div>
    </div>`;
  }

  // a slider: its label over an <hp-slider>, which has the keyboard (arrows, Home, End, Page keys) and the screen reader's value; the hue's rail is every hue, the saturation's runs from white to the hue shown
  private renderSlider(kind: 'hue' | 'saturation', s: WheelSlider, disabled: boolean, axis: 0 | 1) {
    const value = this.live ? this.live[axis] : s.value;
    const hue = this.live?.[0] ?? (this.view?.kind === 'pick' ? this.view.wheel.hue.value : 0);
    const track = axis === 0 ? HUE_TRACK : `linear-gradient(90deg, #fff, ${rgbOfHs([hue, 100])})`;
    return html`<div class="cslide" data-slider=${kind}>
      <span class="cl" aria-hidden="true">${s.label}</span
      ><hp-slider
        .label=${s.label}
        .min=${0}
        .max=${s.max}
        .step=${axis === 0 ? HUE_STEP : SATURATION_STEP}
        .value=${value}
        .valueText=${this.live ? undefined : s.text}
        ?disabled=${disabled}
        style=${styleMap({'--slider-track': track})}
        @slider-change=${(e: CustomEvent<SliderDetail>) => this.onSlider(e, axis)}
      ></hp-slider>
    </div>`;
  }

  private pick(hs: Hs, kelvin?: number): void {
    this.dispatchEvent(new ColourPickEvent(hs, kelvin));
  }

  // a slider's release or arrow key: that axis changes, the other stays where the lights are; a room showing a white starts from full saturation
  // for a hue key (a hue of no saturation is the white again) and from hue 0 for a saturation key
  private onSlider(e: CustomEvent<SliderDetail>, axis: 0 | 1): void {
    e.stopPropagation();
    const value = Number(e.detail.value);
    const view = this.view;
    const [hue, saturation] = (view?.kind === 'pick' && view.wheel.hs) || WHITE_START;
    this.pick(axis === 0 ? [value, saturation] : [hue, value]);
  }

  // the arrows move the choice and the focus together, as a native radio group does and as <hp-seg> has it
  private readonly onKey = (e: KeyboardEvent): void => {
    const v = this.view;
    if (v?.kind !== 'pick' || v.disabled) return;
    const buttons = [...this.renderRoot.querySelectorAll<HTMLButtonElement>('.csw')];
    const from = buttons.findIndex(button => button === this.shadowRoot?.activeElement);
    const to = moveTo(
      v.swatches.map(() => ({disabled: false})),
      Math.max(from, 0),
      e.key,
    );
    if (to === null) return;
    e.preventDefault();
    buttons[to].focus();
    this.pick(v.swatches[to].hs, v.swatches[to].kelvin);
  };

  private readonly onStop = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.dispatchEvent(new ColourStopEvent());
  };

  // the wheel: the colour under the pointer shows while it is down, and is sent when it lifts
  private colourUnder(e: PointerEvent): Hs {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return hsAt(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2, box.width / 2);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (this.view?.kind !== 'pick' || this.view.disabled || e.button > 0 || this.pointer !== null) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // a pointer that is already gone: its up or cancel follows
    }
    clearTimeout(this.hold);
    this.pointer = e.pointerId;
    this.pressed = true;
    this.live = this.colourUnder(e);
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerId === this.pointer) this.live = this.colourUnder(e);
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointer) return;
    this.pointer = null;
    this.pressed = false;
    const hs = this.colourUnder(e);
    this.live = hs;
    this.hold = setTimeout(() => (this.live = null), HOLD_MS);
    this.pick(hs);
  };

  private readonly onCancel = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointer) return;
    this.pointer = null;
    this.pressed = false;
    this.live = null;
  };
}

/** The colour the wheel of a view shows, null when it shows none (a white, the adapted line or no view). */
const wheelOf = (view: ColourRowView | undefined): Hs | null => (view?.kind === 'pick' ? view.wheel.hs : null);

/** Whether two wheel colours are the same dot. */
const sameHs = (a: Hs | null, b: Hs | null): boolean => (a && b ? a[0] === b[0] && a[1] === b[1] : a === b);

declare global {
  interface HTMLElementTagNameMap {
    'hp-colour-row': ColourRow;
  }
  interface HTMLElementEventMap {
    'colour-pick': ColourPickEvent;
    'colour-stop': ColourStopEvent;
  }
}

if (!customElements.get('hp-colour-row')) customElements.define('hp-colour-row', ColourRow);
