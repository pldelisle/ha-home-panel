// <hp-light-sheet>: a room's sheet: power and Done in the header, the two tall pills, the colour row (<hp-colour-row>, none while Adaptive Lighting adapts the colour: the Auto colour row is its switch), the Auto brightness, Auto colour and Night rows, the bulbs' chips and
// "Linked with", whose row pushes the list of rooms (<hp-link-picker>) in the body's place.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model's `SheetView`, events up (Lit docs, Events). It draws the kit's
// sheet chrome (sheet.css) itself rather than <hp-sheet>, whose badge and ✕ cannot be the legacy power button and Done (README, the sheet).
// A control sheet (spec 44): under Liquid Glass it fills the screen on a tablet as on a phone (`.full`, as `<hp-sheet full-screen>`), the pills first and, below them, the room's history in the `history` slot, and it is dragged down to close. On a tablet the pills are big (light-sheet.element.css): from 960px wide they fill the height in a column of their own, in view, beside the rows, the bulbs, "Linked with" and the history (as the Climate sheet's dial does, Controls 14); narrower, they stand over the one column, which takes the sheet's width;
// Material's keeps its narrow panel. Under Liquid Glass it comes and goes as <hp-sheet> does (ui/sheet-motion.ts): it grows out of its tile and, once the pane has it `leaving`, goes back into it and says `sheet-left`.
// While it is on screen its focus stays inside and goes back to the tile on close, as <hp-sheet>'s does (ui/controllers/focus-containment.ts).
// An admin's gear (`<hp-gear-menu>`, the kit's, as the Climate sheet's) sits beside Done and holds the light's Type; a choice goes up as `gear-pick`, which the pane saves. The header is one row on every width:
// Done stays in it (light-sheet.element.css), not in the corner where the kit's phone header pins a Close, so the gear is never under it.
// Must not: send a call or save a link or a type (the pane does), read the store, hold a string the household reads, or close itself (it asks).
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {styleMap} from 'lit/directives/style-map.js';
import {AreaToggleEvent} from './light-tile.ts';
import type {SheetView} from './model.ts';
import {ROOM_SHEET} from './sheets.ts';
import './colour-row.ts'; // defines <hp-colour-row>
import '../../ui/gear-menu.ts'; // defines <hp-gear-menu>
import './light-slider.ts'; // defines <hp-light-slider>
import './link-picker.ts'; // defines <hp-link-picker>
import sheetOwn from './light-sheet.element.css?inline';
import rowsCss from './sheet-rows.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {Exit} from '../../ui/controllers/exit.ts';
import {FocusContainment} from '../../ui/controllers/focus-containment.ts';
import {canDrag, SwipeToClose} from '../../ui/controllers/swipe-to-close.ts';
import {sheetOriginContext} from '../../ui/contexts.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {ico} from '../../ui/icons.ts';
import {lens} from '../../ui/lens.ts';
import type {SheetOrigin} from '../../ui/sheet-flip.ts';
import {enterSheet, leaveSheet, settled} from '../../ui/sheet-motion.ts';
import {button, common, glass, motion, sheet} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import '../../ui/switch.ts'; // defines <hp-switch>

/** What a row or a chip of the sheet asks: Auto brightness, Auto colour or Night the other way, or one bulb switched. */
export type SheetIntent = {kind: 'brightness'} | {kind: 'colour'} | {kind: 'night'} | {kind: 'bulb'; id: string};

/** A row of the sheet's switches. */
type ModeKind = 'brightness' | 'colour' | 'night';
/** Each row's `data-l`, the hook the tests and the panel's styles find it by. */
const MODE_HOOK: Record<ModeKind, string> = {brightness: 'abr', colour: 'acol', night: 'night'};

export class SheetIntentEvent extends CustomEvent<SheetIntent> {
  constructor(intent: SheetIntent) {
    super('sheet-intent', {bubbles: true, composed: true, detail: intent});
  }
}

/** The words a pill paints under the finger, in the panel's language: brightness and colour temperature. */
export interface SliderWords {
  br: (value: number) => string;
  ct: (value: number) => string;
}

export class LightSheet extends LitElement {
  static override properties = {
    view: {attribute: false},
    words: {attribute: false},
    doneLabel: {},
    gearLabel: {},
    picking: {state: true},
    leaving: {type: Boolean},
    dragged: {state: true},
  };
  declare view: SheetView | undefined;
  declare words: SliderWords | undefined;
  /** Done's label, in the panel's language. */
  declare doneLabel: string;
  /** The gear's accessible name, in the panel's language ("Settings"). */
  declare gearLabel: string;
  /** "Linked with" was tapped: the list of rooms is in the body's place until Back or a pick. */
  declare private picking: boolean;
  /** Closed, and still drawn while it goes back into its tile: the pane sets it, and takes the sheet away on `sheet-left`. */
  declare leaving: boolean;
  /** It was dragged off under the finger (a phone): only the scrim fades on the way out (sheet.css, `.dragged`). */
  declare private dragged: boolean;

  // the kit's chrome and keyframes, the feature's grouped rows, then the element's own rules (light-sheet.element.css)
  static override styles = [
    common,
    motion,
    sheet,
    glass,
    button,
    unsafeCSS(forShadow(rowsCss)),
    unsafeCSS(forShadow(sheetOwn)),
  ];

  private readonly appearance = new AppearanceConsumer(this);
  // the page behind is inert while the sheet is on screen (it draws nothing without a view, and is on its way out when `leaving`)
  private readonly containment = new FocusContainment(this, {active: () => this.view !== undefined && !this.leaving});
  // on a phone, dragged down by its grabber or its title to close, as the legacy sheet was; a press on a control is the control's
  private readonly swipe = new SwipeToClose(this, {
    enabled: () =>
      canDrag({compact: this.compact(), fullScreen: this.fullScreen, material: this.isMaterial(), inline: false}),
    close: () => {
      this.dragged = true; // it has slid off under the finger: no second slide on the way out
      this.dismiss();
    },
    handle: '.grab, .ph > .grow',
  });

  constructor() {
    super();
    this.view = undefined;
    this.words = undefined;
    this.doneLabel = '';
    this.gearLabel = '';
    this.picking = false;
    this.leaving = false;
    this.dragged = false;
  }

  // where the room's tile was when the sheet host opened this: a tablet's sheet grows out of it, and goes back into it as it is at close
  private readonly origin = new ContextConsumer(this, {context: sheetOriginContext, subscribe: true});
  private openedFrom: SheetOrigin | undefined;
  // the leave, as <hp-sheet>'s: played once the sheet is drawn leaving, and waited for; Material's sheet goes at once, as it always did
  private readonly exit = new Exit({
    animated: () => this.getAttribute('design') !== 'material',
    target: () => this.renderRoot.querySelector<HTMLElement>('.sheet'),
    mark: () => {}, // `leaving` is the pane's, and draws the look
    drawn: async () => {
      await this.updateComplete;
      const sheet = this.renderRoot.querySelector<HTMLElement>('.sheet');
      const panel = this.renderRoot.querySelector<HTMLElement>('.panel');
      if (sheet && panel)
        leaveSheet({sheet, panel}, {origin: this.openedFrom, compact: this.compact(), dragged: this.dragged});
    },
  });

  private compact(): boolean {
    return this.appearance.value?.compact === true;
  }

  private isMaterial(): boolean {
    return this.getAttribute('design') === 'material';
  }

  /** The sheet fills the screen on a tablet too: every design but Material's, whose narrow panel stays. */
  private get fullScreen(): boolean {
    return !this.isMaterial();
  }

  // Done takes focus as the sheet opens, as the legacy sheet's Close did, so a keyboard is inside the sheet at once
  protected override firstUpdated(): void {
    this.renderRoot.querySelector<HTMLElement>('.ldone')?.focus();
    void this.grow();
  }

  // the pane closed it: it goes back into its tile, then says so; opened again meanwhile (the pane keeps the element), it grows again
  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has('leaving')) return;
    if (this.leaving)
      void this.exit.run(() => {
        if (this.leaving) this.dispatchEvent(new Event('sheet-left'));
      });
    else if (changed.get('leaving') === true) {
      this.dragged = false;
      void this.grow();
    }
  }

  // once the sliders and rows inside have drawn, so that the box it grows from is the one it ends in
  private async grow(): Promise<void> {
    this.openedFrom = this.origin.value;
    await settled();
    const sheet = this.renderRoot.querySelector<HTMLElement>('.sheet');
    const panel = this.renderRoot.querySelector<HTMLElement>('.panel');
    if (sheet && panel && this.getAttribute('design') !== 'material')
      enterSheet({sheet, panel}, {origin: this.openedFrom, compact: this.compact()});
  }

  protected override render() {
    const v = this.view;
    if (!v) return nothing;
    const tint = v.power.tint || 'var(--warn)';
    return html`<div
        class="sheet${this.leaving ? ' leaving' : ''}${this.dragged ? ' dragged' : ''}${this.fullScreen ? ' full' : ''}"
        id="sh-light"
        ?inert=${this.leaving}
        @click=${this.onBackdrop}
      >
        <div
          class="panel hp-glass${v.power.on ? ' on' : ''}"
          role="dialog"
          aria-modal="true"
          @keydown=${this.containment.onKeydown}
          aria-labelledby="lshh"
          style=${styleMap({'--lc': tint})}
          @pointerdown=${this.swipe.onPointerDown}
          @pointermove=${this.swipe.onPointerMove}
          @pointerup=${this.swipe.onPointerEnd}
          @pointercancel=${this.swipe.onPointerEnd}
        >
          <div class="grab" aria-hidden="true"></div>
          <div class="ph">
            <button
              type="button"
              class="lpwr round ${v.power.on ? 'btn-tint' : 'btn-clear'}"
              id="lshpwr"
              role="switch"
              aria-checked=${v.power.on ? 'true' : 'false'}
              aria-label=${v.power.label}
              data-l="area"
              data-a=${v.key}
              ?disabled=${!v.power.available}
              style=${styleMap({'--lc': tint, '--btn-tone': tint})}
              @click=${this.onPower}
            >
              ${ico('lpow', 24)}
            </button>
            <div class="grow">
              <h2 id="lshh">${v.title}</h2>
              <div class="sub" id="lshsub">${v.sub}</div>
            </div>
            <hp-gear-menu .menu=${v.type} .label=${this.gearLabel}></hp-gear-menu>
            <button
              class="close ldone btn-tint"
              type="button"
              style=${styleMap({'--btn-tone': tint})}
              @click=${this.dismiss}
            >
              ${this.doneLabel}
            </button>
          </div>
          <div class="lsbody" id="lsheet">
            ${
              this.picking
                ? html`<hp-link-picker .picker=${v.picker} @picker-back=${this.onBack}></hp-link-picker>`
                : this.renderBody(v)
            }
          </div>
        </div>
      </div>
      ${lens}`;
  }

  private renderBody(v: SheetView) {
    const {words} = this;
    return html`<div class="lsl">
        <div class="lpills">
          <hp-light-slider
            .kind=${'br'}
            .slider=${v.brightness}
            .off=${v.brightness.off}
            .tone=${v.power.tint}
            .word=${words?.br ?? String}
          ></hp-light-slider
          >${
            v.colour
              ? html`<hp-light-slider
                  .kind=${'ct'}
                  .slider=${v.colour}
                  .night=${v.colour.night}
                  .gradient=${v.colour}
                  .word=${words?.ct ?? String}
                ></hp-light-slider>`
              : nothing
          }
        </div>
      </div>
      <div class="lsr">
        ${v.colourRow ? html`<hp-colour-row .view=${v.colourRow}></hp-colour-row>` : nothing}${
          v.modes ? this.renderModes(v.modes) : nothing
        }${v.bulbs ? this.renderBulbs(v.bulbs) : nothing}${v.link.show ? this.renderLink(v.link) : nothing}
        <slot name="history"></slot>
      </div>`;
  }

  private renderModes(modes: NonNullable<SheetView['modes']>) {
    const row = (
      m: NonNullable<SheetView['modes']>['brightness'],
      kind: ModeKind,
      gi: string,
      icon: ReturnType<typeof ico>,
    ) =>
      html`<div class="lgr">
        <span class="lgi" style=${styleMap({'--gi': gi})}>${icon}</span
        ><span class="tx"><b>${m.label}</b><small>${m.desc}</small></span
        ><hp-switch
          data-l=${MODE_HOOK[kind]}
          data-id=${m.id}
          .checked=${m.on}
          .disabled=${!m.available}
          .label=${m.label}
          @change=${(e: Event) => this.onSwitch(e, kind)}
        ></hp-switch>
      </div>`;
    return html`<div class="lgrp">
      ${row(modes.brightness, 'brightness', '#D98A1E', ico('lsun', 20))}${row(
        modes.colour,
        'colour',
        '#B8742A',
        ico('palette', 19),
      )}${modes.night ? row(modes.night, 'night', '#C2412A', ico('moon', 19)) : nothing}
    </div>`;
  }

  private renderBulbs(bulbs: NonNullable<SheetView['bulbs']>) {
    return html`<div class="lchips" role="group" aria-label=${bulbs.label}>
      <span class="lcl">${bulbs.label}</span>${bulbs.chips.map(
        chip =>
          html`<button
            type="button"
            class="lchip"
            aria-pressed=${chip.on ? 'true' : 'false'}
            data-l="one"
            data-id=${chip.id}
            ?disabled=${!chip.available}
            @click=${() => this.dispatchEvent(new SheetIntentEvent({kind: 'bulb', id: chip.id}))}
          >
            <span class="ck" aria-hidden="true">${ico('check', 14)}</span>${chip.label}
          </button>`,
      )}
    </div>`;
  }

  private renderLink(link: SheetView['link']) {
    return html`<div class="lgrp">
      <button
        type="button"
        class="lgr lnav"
        data-l="pick"
        data-a=${ifDefined(this.view?.key)}
        ?disabled=${!link.enabled}
        @click=${this.onPick}
      >
        <span class="lgi" style=${styleMap({'--gi': '#5B7FB8'})}>${ico('link', 19)}</span
        ><span class="tx"><b>${link.label}</b><small>${link.desc}</small></span
        ><span class="lval">${link.value}</span>${ico('chev', 18)}
      </button>
    </div>`;
  }

  private readonly onPower = (): void => {
    if (this.view) this.dispatchEvent(new AreaToggleEvent(this.view.key));
  };

  // the switch says the state it asks for; the pane turns the pair the other way from what it reads, as the legacy panel did
  private onSwitch(e: Event, kind: ModeKind): void {
    e.stopPropagation();
    this.dispatchEvent(new SheetIntentEvent({kind}));
  }

  private readonly onPick = (): void => {
    this.picking = true;
  };

  // Back: the room's body again (a pick leaves the list up, its check mark moved, as the legacy sheet did), and focus on the "Linked with" row, without the ring a key press would show
  private readonly onBack = (): void => {
    this.picking = false;
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLElement>('.lnav')?.focus({preventScroll: true, focusVisible: false}),
    );
  };

  // a tap on the scrim, not on the panel
  private readonly onBackdrop = (e: Event): void => {
    if (e.target === e.currentTarget) this.dismiss();
  };

  private readonly dismiss = (): void => {
    this.dispatchEvent(new SheetDismissEvent(ROOM_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-light-sheet': LightSheet;
  }
  interface HTMLElementEventMap {
    'sheet-intent': SheetIntentEvent;
  }
}

if (!customElements.get('hp-light-sheet')) customElements.define('hp-light-sheet', LightSheet);
