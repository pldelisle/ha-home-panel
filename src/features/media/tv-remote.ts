// <hp-tv-remote>: the television's remote, the body of its Media sheet (spec 53): what is on with the power button and the volume, the inputs beside the volume's steps, the apps, and the arrows with OK, Back and Home.
// Pattern: humble object (Meszaros) over `RemoteView` (player-model.ts), and command (Gamma et al.): a tap holds the value it asks for in the panel's overlay store and runs the feature's command through
// `CommandRunner` (ADR 0023). The power is <hp-tv-power> (the wake-on-LAN fallback is its command's), the inputs the kit's `<hp-seg>`, the card's volume the kit's `<hp-slider>` sent once the hand rests.
// A key of the remote is one `remote.send_command` and a `selection` haptic; it holds nothing, since a set says nothing back about a key.
// While the set is off everything but the card is drawn disabled, so nothing moves when it turns on.
// Must not: read an entity or the store's state (the pane hands it `view`), word a string, or name a platform's keys (the TV source does).
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {repeat} from 'lit/directives/repeat.js';
import {K, TV_HOLD_MS, tvApp, tvKey, tvMute, tvSource, tvVolume, tvVolumeSet} from './commands.ts';
import type {RemoteApp, RemoteView} from './player-model.ts';
import toneCss from './round-button.css?inline';
import remoteOwn from './tv-remote.element.css?inline';
import './tv-power.ts'; // defines <hp-tv-power>
import {debounce} from '../../core/timing.ts';
import type {RemoteKey} from '../../providers/tv-source.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {haptic} from '../../ui/haptics.ts';
import {ico, type IconName} from '../../ui/icons.ts';
import '../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail} from '../../ui/seg.ts';
import '../../ui/slider.ts'; // defines <hp-slider>
import type {SliderDetail} from '../../ui/slider.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How long the card's slider waits to rest before it sends the level: the volume control's 450 ms. */
const VOLUME_DEBOUNCE_MS = 450;

/** The arrows' glyphs. */
const ARROWS: ReadonlyArray<{key: RemoteKey; icon: IconName}> = [
  {key: 'up', icon: 'chevu'},
  {key: 'left', icon: 'chevl'},
  {key: 'right', icon: 'chev'},
  {key: 'down', icon: 'chevd'},
];

export class TvRemote extends LitElement {
  static override properties = {
    view: {attribute: false},
  };
  /** The remote as the pane's model says it, held values included. */
  declare view: RemoteView | undefined;

  // The element's own rules, its `:host` and what only its tree has, are in tv-remote.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(toneCss)), unsafeCSS(forShadow(remoteOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the remote
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly sendLevel = debounce((id: string, level: number) => {
    void this.commands.run(tvVolumeSet({id}, level));
  }, VOLUME_DEBOUNCE_MS);

  constructor() {
    super();
    // `glass` comes from the shell as a host attribute the remote's rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sendLevel.cancel();
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {tv} = view;
    const off = !tv.on;
    return html`<div class="nowcard">
        <div class="now">
          <span class="pic">${view.picture ? html`<img src=${view.picture} alt="" />` : ico('tv', 30)}</span>
          <div class="tx">
            <b>${tv.name}</b>
            <span translate="no">${view.line}</span>
          </div>
          <hp-tv-power .tv=${tv}></hp-tv-power>
        </div>
        ${
          view.slider
            ? html`<hp-slider
                .value=${Math.round(view.slider.level * 100)}
                .valueText=${view.stepper?.text ?? ''}
                .detents=${10}
                .tone=${'var(--c-home)'}
                .label=${view.slider.label}
                @slider-input=${this.onLevel}
                @slider-change=${this.onLevel}
              ></hp-slider>`
            : nothing
        }
      </div>
      <div class=${classMap({rest: true, off})} ?inert=${off}>${this.inputsAndVolume(view)} ${this.apps(view)}</div>
      ${view.keys ? html`<div class=${classMap({rest: true, keys: true, off})} ?inert=${off}>${this.pad(view)}</div>` : nothing}`;
  }

  // the inputs as a segmented control, and the volume's − and + round its percent or a Mute toggle
  private inputsAndVolume(view: RemoteView) {
    const {stepper, inputs} = view;
    if (!stepper && !inputs.length) return nothing;
    const chosen = inputs.find(input => input.chosen)?.name;
    return html`<div class="row">
      ${
        inputs.length
          ? html`<div class="inputs">
              <span class="glyph" aria-hidden="true">${ico('input', 22)}</span>
              <hp-seg
                .options=${inputs.map(input => ({value: input.name, label: input.name}))}
                .value=${chosen}
                .label=${view.labels.input}
                .tone=${'var(--c-home)'}
                @change=${this.onInput}
              ></hp-seg>
            </div>`
          : nothing
      }
      ${
        stepper
          ? html`<div class="steps" role="group" aria-label=${stepper.label}>
              <button type="button" class="step" aria-label=${stepper.down} @click=${this.onDown}>
                ${ico('minus', 20)}
              </button>
              ${
                stepper.text !== null
                  ? html`<b class="num">${stepper.text}</b>`
                  : stepper.muteShown
                    ? html`<button
                        type="button"
                        class=${classMap({step: true, mute: true, on: view.tv.muted})}
                        aria-pressed=${view.tv.muted ? 'true' : 'false'}
                        @click=${this.onMute}
                      >
                        ${view.tv.muted ? stepper.muted : stepper.mute}
                      </button>`
                    : html`<span></span>`
              }
              <button type="button" class="step" aria-label=${stepper.up} @click=${this.onUp}>
                ${ico('plus', 20)}
              </button>
            </div>`
          : nothing
      }
    </div>`;
  }

  // one chip per app, in a row that scrolls sideways; the app on screen is the chosen one
  private apps(view: RemoteView) {
    if (!view.apps.length) return nothing;
    return html`<div class="apps" role="group" aria-label=${view.labels.apps}>
      ${repeat(
        view.apps,
        app => app.name,
        app =>
          html`<button
            type="button"
            class=${classMap({chip: true, on: app.chosen})}
            aria-pressed=${app.chosen ? 'true' : 'false'}
            translate="no"
            @click=${() => this.openApp(app)}
          >
            ${app.name}
          </button>`,
      )}
    </div>`;
  }

  // Back, the round pad with its arrows and OK, Home
  private pad(view: RemoteView) {
    const keys = view.keys;
    if (!keys) return nothing;
    return html`<div class="navkeys" role="group" aria-label=${view.labels.navigation}>
      <button
        type="button"
        class="side back btn-clear round"
        aria-label=${keys.names.back}
        @click=${() => this.press('back')}
      >
        ${ico('back', 22)}
      </button>
      <div class="pad">
        ${ARROWS.map(
          ({key, icon}) =>
            html`<button
              type="button"
              class="arrow ${key}"
              aria-label=${keys.names[key]}
              @click=${() => this.press(key)}
            >
              ${ico(icon, 24)}
            </button>`,
        )}
        <button type="button" class="ok" aria-label=${keys.names.ok} @click=${() => this.press('ok')}>
          ${keys.names.ok}
        </button>
      </div>
      <button
        type="button"
        class="side home btn-clear round"
        aria-label=${keys.names.home}
        @click=${() => this.press('home')}
      >
        ${ico('house', 22)}
      </button>
    </div>`;
  }

  private press(key: RemoteKey): void {
    const keys = this.view?.keys;
    if (!keys) return;
    haptic('selection');
    void this.commands.run(tvKey(keys.remote, keys.send[key]));
  }

  private openApp(app: RemoteApp): void {
    const view = this.view;
    if (!view) return;
    haptic('selection');
    this.optimistic.hold(K.source(view.tv.id), app.open.kind === 'source' ? app.open.source : app.name, TV_HOLD_MS);
    void this.commands.run(
      app.open.kind === 'source'
        ? tvSource(view.tv, app.open.source)
        : tvApp(view.tv, {name: app.name, id: app.open.id}),
    );
  }

  private readonly onInput = (e: CustomEvent<SegChangeDetail>): void => {
    const view = this.view;
    if (!view) return;
    this.optimistic.hold(K.source(view.tv.id), e.detail.value, TV_HOLD_MS);
    void this.commands.run(tvSource(view.tv, e.detail.value));
  };

  private readonly onLevel = (e: CustomEvent<SliderDetail>): void => {
    const view = this.view;
    const value = e.detail.value;
    if (!view || typeof value !== 'number') return;
    this.optimistic.hold(K.volume(view.tv.id), value / 100);
    this.sendLevel(view.tv.id, value / 100);
  };

  private readonly onDown = (): void => {
    if (this.view) void this.commands.run(tvVolume(this.view.tv, 'down'));
  };

  private readonly onUp = (): void => {
    if (this.view) void this.commands.run(tvVolume(this.view.tv, 'up'));
  };

  private readonly onMute = (): void => {
    const view = this.view;
    if (!view) return;
    const muted = !view.tv.muted;
    this.optimistic.hold(K.mute(view.tv.id), muted, TV_HOLD_MS);
    void this.commands.run(tvMute(view.tv, muted));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-tv-remote': TvRemote;
  }
}

if (!customElements.get('hp-tv-remote')) customElements.define('hp-tv-remote', TvRemote);
