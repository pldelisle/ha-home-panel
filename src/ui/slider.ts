// <hp-slider>: the kit's one slider, a horizontal well with a fill in its tone, one knob or two, markers, keys and a haptic tick at each detent.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the pure `slider-math.ts` (a value from a position, the nearest knob, two knobs a step apart, the fill's ends) and
// `slider-keys.ts` (the WAI-ARIA Authoring Practices' slider keys): the element reads the pointer and the rail's box, draws what comes back and tells its owner by
// `slider-input` and `slider-change` (Lit docs, Events). The pointer is captured on the rail (Pointer Events), a press on a knob keeps where it was grabbed, and a first move that goes
// up or down before one that goes sideways lets the page have the gesture (the axis rule of `tile-slide.ts`). A haptic is asked for by `hapticOnDetent`, once per detent crossed.
// It keeps the value it shows, as a range input does, and takes the owner's `value` back whenever the owner sets one.
// A slider whose whole rail is a scale (a hue, a saturation) sets the CSS custom property `--slider-track` on the element to a background (a gradient): the rail then shows it in place of the
// fill, which keeps its place under it, and the knob is the only mark of the value (the colour row's two sliders).
// Must not: send a command, hold a level for a device, word a string (its owner gives `label` and `valueText`), or ask for a haptic once per pointer event.
import {LitElement, html, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AppearanceConsumer} from './controllers/appearance-consumer.ts';
import {hapticOnDetent} from './haptics.ts';
import {valueByKey} from './slider-keys.ts';
import {
  axisOf,
  fillSpan,
  fractionAt,
  fractionOf,
  knobsOf,
  moveKnob,
  nearestKnob,
  tonesOf,
  valueAt,
  type SliderRange,
} from './slider-math.ts';
import sliderOwn from './slider.element.css?inline';
import {common, glass} from './styles/index.ts';
import {forShadow} from './styles/host.ts';
import {TAP_SLOP} from './tile-slide.ts';

/** What the slider says while a knob moves and when it settles: the value, a number for one knob and `[low, high]` for two. */
export interface SliderDetail {
  value: number | [number, number];
}

/** Where a detent falls: nowhere, at each step, or every N units. */
export type SliderDetents = 'none' | 'step' | number;

/** What a finger or a mouse is doing on the rail. A finger waits for the axis (`pressed`), a mouse cannot scroll the page and slides at once. */
interface Grab {
  pointerId: number;
  index: number;
  /** The distance from the pointer to the knob's centre when it was grabbed, so the knob does not jump under a press on it. */
  offset: number;
  x: number;
  y: number;
  phase: 'pressed' | 'sliding';
  /** The values when the press began, to know whether a release is a change. */
  from: number[];
}

export class HpSlider extends LitElement {
  static override properties = {
    value: {attribute: false},
    min: {type: Number},
    max: {type: Number},
    step: {type: Number},
    tone: {},
    markers: {attribute: false},
    label: {},
    valueText: {attribute: false},
    detents: {attribute: false},
    disabled: {type: Boolean, reflect: true},
    knobs: {state: true},
    sliding: {state: true},
  };
  /** The level: a number for one knob, `[low, high]` for two. The slider keeps the one a person set and takes this back whenever the owner sets it. */
  declare value: number | [number, number] | undefined;
  declare min: number;
  declare max: number;
  declare step: number;
  /** The fill's colour, or two separated by a comma for a two-tone range; the accent when it is empty. */
  declare tone: string | undefined;
  /** Values on the scale that get a small tick. */
  declare markers: number[] | undefined;
  /** What a screen reader calls each knob (its `aria-label`): one name, or one per knob so the two of a range are told apart; the owner words it, since the slider knows no subject. */
  declare label: string | string[] | undefined;
  /** What a screen reader reads for the value (`aria-valuetext`): one text, or one per knob. */
  declare valueText: string | string[] | undefined;
  declare detents: SliderDetents;
  declare disabled: boolean;
  declare private knobs: number[];
  declare private sliding: boolean;

  // The element's own rules, its `:host` and what only its tree has, are in slider.element.css.
  static override styles = [common, glass, unsafeCSS(forShadow(sliderOwn))];

  private grab: Grab | undefined;

  constructor() {
    super();
    this.min = 0;
    this.max = 100;
    this.step = 1;
    this.detents = 'none';
    this.disabled = false;
    this.knobs = [0];
    this.sliding = false;
    // `design` and `glass` come from the shell as host attributes the rules test
    new AppearanceConsumer(this);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // a sideways gesture on the slider is the slider's, never the section swipe's
    this.toggleAttribute('data-no-swipe', true);
  }

  private get range(): SliderRange {
    return {min: this.min, max: this.max, step: this.step};
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // while a finger is down the slider's own value is the truth; the owner's catches up when it lifts
    if (this.grab?.phase === 'sliding') return;
    if (changed.has('value') || changed.has('min') || changed.has('max') || changed.has('step')) {
      this.knobs = knobsOf(this.value, this.range);
    }
  }

  protected override render() {
    const range = this.range;
    const knobs = this.knobs;
    const span = fillSpan(knobs, range);
    const tones = tonesOf(this.tone);
    const two = knobs.length === 2;
    // the fill's ends sit on the well, so the fill and Material's rest beside it (slider.element.css) both read them
    const ends = {'--s': String(span.start / 100), '--e': String(span.end / 100)};
    const vars: Record<string, string> = {'--hp-tone': tones[0] ?? 'var(--control-on, currentColor)'};
    if (tones.length > 1) {
      vars['--tone-a'] = tones[0];
      vars['--tone-b'] = tones[1];
    }
    const texts = typeof this.valueText === 'string' ? [this.valueText] : this.valueText;
    const labels = typeof this.label === 'string' ? knobs.map(() => this.label as string) : this.label;
    return html`<div
      class="sl-rail ${this.sliding ? 'sliding' : ''}"
      @pointerdown=${this.onDown}
      @pointermove=${this.onMove}
      @pointerup=${this.onUp}
      @pointercancel=${this.onCancel}
      @lostpointercapture=${this.onLost}
    >
      <div class="well sink" style=${styleMap(ends)}>
        <div
          class="sl-fill sink ${two ? 'range' : ''} ${tones.length > 1 ? 'two-tone' : ''}"
          style=${styleMap({...vars, '--hp-wash': '90%', '--hp-rim': '0'})}
        ></div>
        <div class="sl-track"></div>
      </div>
      ${(this.markers ?? []).map(
        marker => html`<i class="mark" style=${styleMap({'--f': String(fractionOf(marker, range))})}></i>`,
      )}
      ${knobs.map(
        (value, index) =>
          html`<div
            class="knob ${this.grab?.index === index && this.sliding ? 'held' : ''}"
            role="slider"
            tabindex=${this.disabled ? -1 : 0}
            data-index=${index}
            aria-label=${ifDefined(labels?.[index])}
            aria-orientation="horizontal"
            aria-valuemin=${two && index === 1 ? knobs[0] : this.min}
            aria-valuemax=${two && index === 0 ? knobs[1] : this.max}
            aria-valuenow=${value}
            aria-valuetext=${ifDefined(texts?.[index])}
            aria-disabled=${this.disabled ? 'true' : 'false'}
            style=${styleMap({'--f': String(fractionOf(value, range))})}
            @keydown=${this.onKey}
          ></div>`,
      )}
    </div>`;
  }

  /** The value shape the owner gave: a number for one knob, `[low, high]` for two. */
  private shape(values: number[]): number | [number, number] {
    return values.length === 2 ? [values[0], values[1]] : values[0];
  }

  /** The detent's scale, or none: a haptic is asked for only when a move crosses one of its boundaries or reaches an end. */
  private detentRange(): SliderRange | undefined {
    const {detents} = this;
    if (detents === 'none') return undefined;
    const step = detents === 'step' ? this.step : detents;
    return step > 0 && Number.isFinite(step) ? {min: this.min, max: this.max, step} : undefined;
  }

  /** Puts the knob at `proposed`; says whether it moved, and has told the owner (`slider-input`) and the hand (a haptic) when it did. */
  private setKnob(index: number, proposed: number): boolean {
    const next = moveKnob(this.knobs, index, proposed, this.range);
    const before = this.knobs[index];
    if (next[index] === before) return false;
    const detent = this.detentRange();
    if (detent) hapticOnDetent(before, next[index], detent);
    this.knobs = next;
    this.value = this.shape(next);
    this.emit('slider-input', next);
    return true;
  }

  private emit(name: 'slider-input' | 'slider-change', values: number[]): void {
    this.dispatchEvent(
      new CustomEvent<SliderDetail>(name, {bubbles: true, composed: true, detail: {value: this.shape(values)}}),
    );
  }

  private rail(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.sl-rail')!;
  }

  /** The value under a pointer at `x` (plus the grab offset), for a knob of the width the stylesheet draws. */
  private valueUnder(x: number, offset: number): number {
    const rail = this.rail().getBoundingClientRect();
    const knob = this.renderRoot.querySelector<HTMLElement>('.knob');
    return valueAt(fractionAt(x + offset, rail.left, rail.width, (knob?.offsetWidth ?? 0) / 2), this.range);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (this.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const knobEl = e.composedPath().find(n => n instanceof HTMLElement && n.classList.contains('knob')) as
      HTMLElement | undefined;
    let index: number;
    let offset = 0;
    if (knobEl) {
      index = Number(knobEl.dataset.index);
      const box = knobEl.getBoundingClientRect();
      offset = box.left + box.width / 2 - e.clientX;
    } else {
      index = nearestKnob(this.knobs, this.valueUnder(e.clientX, 0));
    }
    const mouse = e.pointerType === 'mouse';
    this.grab = {
      pointerId: e.pointerId,
      index,
      offset,
      x: e.clientX,
      y: e.clientY,
      phase: mouse ? 'sliding' : 'pressed',
      from: [...this.knobs],
    };
    if (mouse) this.begin(e);
  };

  /** A press on a knob focuses it as a click would; one on the rail puts the focus where the knob goes. A finger's press waits until it slides or taps, so a scroll moves no focus. */
  private focusKnob(index: number): void {
    this.renderRoot.querySelector<HTMLElement>(`.knob[data-index="${index}"]`)?.focus({preventScroll: true});
  }

  /** A slide starts: the rail takes the pointer, the knob follows it (a press on the rail jumps there; one on a knob stays put). */
  private begin(e: PointerEvent): void {
    const grab = this.grab!;
    this.rail().setPointerCapture(e.pointerId);
    this.sliding = true;
    this.focusKnob(grab.index);
    this.setKnob(grab.index, this.valueUnder(e.clientX, grab.offset));
  }

  private readonly onMove = (e: PointerEvent): void => {
    const grab = this.grab;
    if (!grab || e.pointerId !== grab.pointerId) return;
    if (grab.phase === 'pressed') {
      const axis = axisOf(e.clientX - grab.x, e.clientY - grab.y, TAP_SLOP);
      if (axis === 'undecided') return;
      // up or down first: the page has it, and the slider has changed nothing
      if (axis === 'vertical') {
        this.grab = undefined;
        return;
      }
      grab.phase = 'sliding';
      this.begin(e);
      return;
    }
    this.setKnob(grab.index, this.valueUnder(e.clientX, grab.offset));
  };

  private readonly onUp = (e: PointerEvent): void => {
    const grab = this.grab;
    if (!grab || e.pointerId !== grab.pointerId) return;
    // a finger that lifted before it moved is a tap: the knob goes there, as a mouse's press does
    if (grab.phase === 'pressed') {
      this.focusKnob(grab.index);
      this.setKnob(grab.index, this.valueUnder(e.clientX, grab.offset));
    }
    this.finish(grab);
  };

  private readonly onCancel = (e: PointerEvent): void => {
    const grab = this.grab;
    if (!grab || e.pointerId !== grab.pointerId) return;
    // the browser took the gesture before the finger decided: nothing was set; one it took mid-slide settles where the knob is
    if (grab.phase === 'pressed') {
      this.grab = undefined;
      return;
    }
    this.finish(grab);
  };

  // the capture went without a release or a cancel (the rail left the document, another element took it): the slide settles where the knob is
  private readonly onLost = (e: PointerEvent): void => {
    // a finger's implicit capture on what it touched (a knob) bubbles up here as it moves to the rail: only the rail's own loss counts
    if (e.target !== e.currentTarget) return;
    const grab = this.grab;
    if (grab?.phase === 'sliding' && e.pointerId === grab.pointerId) this.finish(grab);
  };

  private finish(grab: Grab): void {
    this.grab = undefined;
    this.sliding = false;
    if (this.knobs.some((value, i) => value !== grab.from[i])) this.emit('slider-change', this.knobs);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.disabled || e.altKey || e.ctrlKey || e.metaKey) return;
    const index = Number((e.currentTarget as HTMLElement).dataset.index);
    const next = valueByKey(this.knobs[index], e.key, this.range);
    if (next === null) return;
    e.preventDefault();
    if (this.setKnob(index, next)) this.emit('slider-change', this.knobs);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-slider': HpSlider;
  }
}

if (!customElements.get('hp-slider')) customElements.define('hp-slider', HpSlider);
