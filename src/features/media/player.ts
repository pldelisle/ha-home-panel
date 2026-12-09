// <hp-player>: a speaker's player, the body of its Media sheet (spec 53): the group chip and the switch to another speaker, the cover large, the track with its Group and More menus, shuffle, previous,
// play or pause, next and repeat, the volume (the group's, with each speaker's on demand) and Ungroup.
// Pattern: humble object (Meszaros) over `PlayerView` (player-model.ts), and command (Gamma et al.): a tap holds the value it asks for in the panel's overlay store and runs the feature's command through
// `CommandRunner`, whose failure releases that hold alone (ADR 0023). The menus are native popovers behind the kit's `PopoverMenuController` (the gear menu's look); the volume is the kit's `<hp-slider>`,
// whose levels are sent once the hand rests (450 ms, the volume control's rule). The switch asks the sheet host for the same sheet with another speaker's key, so the sheet stays and shows that one.
// Must not: read an entity or the store's state (the pane hands it `view`), word a string, or show a state it has not held.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {classMap} from 'lit/directives/class-map.js';
import {repeat} from 'lit/directives/repeat.js';
import {
  K,
  speakerJoin,
  speakerOff,
  speakerPlayPause,
  speakerRepeat,
  speakerShuffle,
  speakerSkip,
  speakerSource,
  speakerUnjoin,
  speakerVolume,
} from './commands.ts';
import {shiftGroup, type PlayerView} from './player-model.ts';
import playerOwn from './player.element.css?inline';
import toneCss from './round-button.css?inline';
import {CONTROLS_SHEET} from './sheets.ts';
import {debounce} from '../../core/timing.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetRequestEvent} from '../../ui/events.ts';
import {haptic} from '../../ui/haptics.ts';
import {ico} from '../../ui/icons.ts';
import {PopoverMenuController} from '../../ui/popover-menu.ts';
import '../../ui/slider.ts'; // defines <hp-slider>
import type {SliderDetail} from '../../ui/slider.ts';
import {button, common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

/** How long the player waits for the slider to rest before it sends the levels: the volume control's 450 ms. */
const VOLUME_DEBOUNCE_MS = 450;

/** A menu's entry height and padding, for the controller to say whether it fits under its button. */
const ROW_PX = 44;
const PAD_PX = 12 + 32;

export class Player extends LitElement {
  static override properties = {
    view: {attribute: false},
    expanded: {state: true},
  };
  /** The player as the pane's model says it, held values included. */
  declare view: PlayerView | undefined;
  /** Each speaker's volume is shown under the group's. */
  declare private expanded: boolean;

  // The element's own rules, its `:host` and what only its tree has, are in player.element.css.
  static override styles = [common, button, unsafeCSS(forShadow(toneCss)), unsafeCSS(forShadow(playerOwn))];

  // the catalog for the runner's toasts, and no entity: `ids` is empty, so no state change reaches the player
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly menus = new PopoverMenuController(this, {
    anchorOf: menu => this.renderRoot.querySelector<HTMLElement>(`button[popovertarget="${menu.id}"]`),
    rowPx: ROW_PX,
    padPx: PAD_PX,
  });
  /** The levels that wait to be sent, by speaker. */
  private readonly pending = new Map<string, number>();
  private readonly sendLevels = debounce(() => {
    const levels = [...this.pending];
    this.pending.clear();
    for (const [id, level] of levels) void this.commands.run(speakerVolume({id}, level));
  }, VOLUME_DEBOUNCE_MS);

  constructor() {
    super();
    this.expanded = false;
    // `glass` comes from the shell as a host attribute the player's rules test
    new AppearanceConsumer(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sendLevels.cancel();
    for (const id of this.pending.keys()) this.optimistic.release(K.volume(id));
    this.pending.clear();
  }

  protected override render() {
    const view = this.view;
    if (!view) return nothing;
    const {speaker} = view;
    return html`<div class=${classMap({player: true, on: speaker.playing})}>
      <div class="art">
        ${speaker.picture ? html`<img src=${speaker.picture} alt="" />` : html`<span class="ph">${ico(speaker.icon, 72)}</span>`}
      </div>
      <div class="ctl">
        ${this.top(view)}
        <div class="track">
          <div class="tx">
            ${
              speaker.loaded
                ? html`<b class="tt" translate="no">${speaker.title}</b
                    >${speaker.artist ? html`<span class="ar" translate="no">${speaker.artist}</span>` : nothing}`
                : html`<b class="tt">${view.labels.nothing}</b><span class="ar">${speaker.subLine}</span>`
            }
          </div>
          ${this.groupMenu(view)} ${this.moreMenu(view)}
        </div>
        ${this.transport(view)} ${this.volume(view)}
        ${
          view.grouped
            ? html`<button type="button" class="ungroup btn-clear" @click=${this.onUngroup}>
                ${ico('unlink', 18)}<span>${view.labels.ungroup}</span>
              </button>`
            : nothing
        }
      </div>
    </div>`;
  }

  // the chip of the rooms it plays with, and the switch to another speaker
  private top(view: PlayerView) {
    if (!view.groupChip && !view.others.length) return nothing;
    return html`<div class="top">
      ${
        view.groupChip
          ? html`<span class="chip" title=${view.groupWith} aria-label=${view.groupWith}
              ><i aria-hidden="true"></i>${view.groupChip}</span
            >`
          : nothing
      }
      ${
        view.others.length
          ? html`<button
                type="button"
                class="switch btn-clear round"
                aria-label=${view.labels.switch}
                aria-haspopup="menu"
                popovertarget="switch"
                @click=${this.onMenuButton}
              >
                ${ico('chevd', 20)}
              </button>
              <div
                id="switch"
                class="pmenu"
                role="menu"
                popover="auto"
                aria-label=${view.labels.switch}
                @beforetoggle=${this.menus.onBeforeToggle}
                @toggle=${this.menus.onToggle}
                @keydown=${this.menus.onKeyDown}
              >
                ${repeat(
                  view.others,
                  other => other.id,
                  other =>
                    html`<button type="button" role="menuitem" tabindex="-1" @click=${() => this.switchTo(other.id)}>
                      <span class="mark">${ico(other.icon, 18)}</span><b>${other.room}</b>
                    </button>`,
                )}
              </div>`
          : nothing
      }
    </div>`;
  }

  // the group menu: every speaker that can join, checked while it plays here
  private groupMenu(view: PlayerView) {
    if (!view.joinable?.length) return nothing;
    return html`<button
        type="button"
        class=${classMap({link: true, 'btn-tint': true, round: true, 'media-tone': true, on: view.grouped})}
        aria-label=${view.labels.group}
        aria-haspopup="menu"
        popovertarget="group"
        @click=${this.onMenuButton}
      >
        ${ico('link', 22)}
      </button>
      <div
        id="group"
        class="pmenu"
        role="menu"
        popover="auto"
        aria-label=${view.labels.group}
        @beforetoggle=${this.menus.onBeforeToggle}
        @toggle=${this.menus.onToggle}
        @keydown=${this.menus.onKeyDown}
      >
        <div class="caption" aria-hidden="true">${view.labels.group}</div>
        ${repeat(
          view.joinable,
          peer => peer.id,
          peer =>
            html`<button
              type="button"
              role="menuitemcheckbox"
              aria-checked=${peer.checked ? 'true' : 'false'}
              tabindex="-1"
              @click=${() => this.toggleMember(peer.id, peer.room, !peer.checked)}
            >
              <span class="mark">${peer.checked ? ico('check', 18) : nothing}</span><b>${peer.room}</b>
            </button>`,
        )}
      </div>`;
  }

  // More: the sources it can play from, and Turn off
  private moreMenu(view: PlayerView) {
    const more = view.more;
    if (!more) return nothing;
    return html`<button
        type="button"
        class="more btn-clear round"
        aria-label=${view.labels.more}
        aria-haspopup="menu"
        popovertarget="more"
        @click=${this.onMenuButton}
      >
        ${ico('dots', 22)}
      </button>
      <div
        id="more"
        class="pmenu"
        role="menu"
        popover="auto"
        aria-label=${view.labels.more}
        @beforetoggle=${this.menus.onBeforeToggle}
        @toggle=${this.menus.onToggle}
        @keydown=${this.menus.onKeyDown}
      >
        ${more.sources.length ? html`<div class="caption" aria-hidden="true">${view.labels.sources}</div>` : nothing}
        ${repeat(
          more.sources,
          source => source.name,
          source =>
            html`<button
              type="button"
              role="menuitemradio"
              aria-checked=${source.chosen ? 'true' : 'false'}
              tabindex="-1"
              @click=${() => this.chooseSource(source.name)}
            >
              <span class="mark">${source.chosen ? ico('check', 18) : nothing}</span
              ><b translate="no">${source.name}</b>
            </button>`,
        )}
        ${
          more.turnOff
            ? html`<button type="button" role="menuitem" tabindex="-1" @click=${this.onTurnOff}>
                <span class="mark">${ico('lpow', 18)}</span><b>${view.labels.turnOff}</b>
              </button>`
            : nothing
        }
      </div>`;
  }

  // shuffle, previous, play or pause, next, repeat: each only when the player can
  private transport(view: PlayerView) {
    const {speaker, shuffle, repeat: rep} = view;
    const {playPause, skip} = speaker;
    return html`<div class="transport" role="group">
      ${
        shuffle
          ? html`<button
              type="button"
              class=${classMap({mode: true, 'btn-clear': true, round: true, on: shuffle.on})}
              aria-label=${shuffle.label}
              aria-pressed=${shuffle.on ? 'true' : 'false'}
              @click=${this.onShuffle}
            >
              ${ico('shuffle', 22)}
            </button>`
          : html`<span class="gap"></span>`
      }
      <button
        type="button"
        class="skip btn-clear round"
        aria-label=${skip.previousLabel}
        ?disabled=${!skip.previous}
        @click=${this.onPrevious}
      >
        ${ico('prev', 26)}
      </button>
      <button
        type="button"
        class=${classMap({play: true, 'btn-tint': true, round: true, 'media-tone': true, on: speaker.playing})}
        aria-label=${playPause.label}
        ?disabled=${!playPause.enabled}
        @click=${this.onPlay}
      >
        ${ico(playPause.icon, 34)}
      </button>
      <button
        type="button"
        class="skip btn-clear round"
        aria-label=${skip.nextLabel}
        ?disabled=${!skip.next}
        @click=${this.onNext}
      >
        ${ico('next', 26)}
      </button>
      ${
        rep
          ? html`<button
              type="button"
              class=${classMap({mode: true, 'btn-clear': true, round: true, on: rep.mode !== 'off'})}
              aria-label=${rep.label}
              aria-pressed=${rep.mode !== 'off' ? 'true' : 'false'}
              @click=${this.onRepeat}
            >
              ${ico(rep.mode === 'one' ? 'repeat1' : 'repeat', 22)}
            </button>`
          : html`<span class="gap"></span>`
      }
    </div>`;
  }

  // the group's or the speaker's volume, and each speaker's under it when expanded
  private volume(view: PlayerView) {
    const {volume} = view;
    if (!volume) return nothing;
    return html`<div class="vol">
        <hp-slider
          .value=${Math.round(volume.level * 100)}
          .valueText=${volume.text}
          .detents=${10}
          .tone=${'var(--c-home)'}
          .label=${volume.label}
          @slider-input=${this.onGroupLevel}
          @slider-change=${this.onGroupLevel}
        ></hp-slider>
        <b class="vt num">${volume.text}</b>
        ${
          view.grouped
            ? html`<button
                type="button"
                class="expand btn-clear round"
                aria-label=${view.labels.eachVolume}
                aria-expanded=${this.expanded ? 'true' : 'false'}
                @click=${this.onExpand}
              >
                ${ico(this.expanded ? 'chevu' : 'chevd', 20)}
              </button>`
            : nothing
        }
      </div>
      ${
        view.grouped && this.expanded
          ? html`<ul class="members">
              ${repeat(
                view.members,
                member => member.id,
                member =>
                  html`<li>
                    <span class="room">${member.room}</span>
                    <hp-slider
                      .value=${Math.round((member.level ?? 0) * 100)}
                      .detents=${10}
                      .tone=${'var(--c-home)'}
                      .label=${member.label}
                      .valueText=${`${Math.round((member.level ?? 0) * 100)}%`}
                      @slider-input=${(e: CustomEvent<SliderDetail>) => this.onMemberLevel(member.id, e)}
                      @slider-change=${(e: CustomEvent<SliderDetail>) => this.onMemberLevel(member.id, e)}
                    ></hp-slider>
                  </li>`,
              )}
            </ul>`
          : nothing
      }`;
  }

  private hold(id: string, level: number): void {
    this.optimistic.hold(K.volume(id), level);
    this.pending.set(id, level);
    this.sendLevels();
  }

  private readonly onGroupLevel = (e: CustomEvent<SliderDetail>): void => {
    const view = this.view;
    const value = e.detail.value;
    if (!view || typeof value !== 'number') return;
    const target = value / 100;
    if (!view.grouped) {
      this.hold(view.speaker.id, target);
      return;
    }
    for (const {id, level} of shiftGroup(view.members, target)) this.hold(id, level);
  };

  private onMemberLevel(id: string, e: CustomEvent<SliderDetail>): void {
    const value = e.detail.value;
    if (typeof value === 'number') this.hold(id, value / 100);
  }

  private readonly onExpand = (): void => {
    this.expanded = !this.expanded;
  };

  // a menu's button: the popover opens by its `popovertarget`; the controller places it and moves the focus in
  private readonly onMenuButton = (e: Event): void => {
    e.preventDefault();
    const id = (e.currentTarget as HTMLElement).getAttribute('popovertarget') ?? '';
    const menu = this.renderRoot.querySelector<HTMLElement>(`#${id}`);
    if (menu?.matches(':popover-open')) menu.hidePopover();
    else this.menus.show(menu);
  };

  private closeMenus(): void {
    for (const menu of this.renderRoot.querySelectorAll<HTMLElement>('.pmenu')) {
      if (menu.matches(':popover-open')) menu.hidePopover();
    }
  }

  private switchTo(id: string): void {
    haptic('selection');
    this.closeMenus();
    this.dispatchEvent(new SheetRequestEvent(CONTROLS_SHEET, {key: id}));
  }

  private toggleMember(id: string, room: string, join: boolean): void {
    const view = this.view;
    if (!view) return;
    haptic('selection');
    const group = view.members.map(member => member.id);
    const next = join ? [...group, id] : group.filter(member => member !== id);
    this.optimistic.hold(K.group(view.speaker.id), next);
    void this.commands.run({
      ...(join ? speakerJoin(view.speaker, [id]) : speakerUnjoin(view.speaker, [id])),
      done: {key: join ? 'media.player.joined' : 'media.player.left', values: {name: room}},
    });
  }

  private chooseSource(source: string): void {
    if (!this.view) return;
    haptic('selection');
    this.closeMenus();
    void this.commands.run(speakerSource(this.view.speaker, source));
  }

  private readonly onTurnOff = (): void => {
    if (!this.view) return;
    this.closeMenus();
    this.optimistic.hold(K.state(this.view.speaker.id), 'off');
    void this.commands.run(speakerOff(this.view.speaker));
  };

  private readonly onUngroup = (): void => {
    const view = this.view;
    if (!view) return;
    const others = view.members.slice(1).map(member => member.id);
    this.optimistic.hold(K.group(view.speaker.id), [view.speaker.id]);
    void this.commands.run({...speakerUnjoin(view.speaker, others), done: {key: 'media.player.ungrouped'}});
  };

  private readonly onPlay = (): void => {
    const speaker = this.view?.speaker;
    if (!speaker) return;
    const play = !speaker.playing;
    this.optimistic.hold(K.state(speaker.id), play ? 'playing' : 'paused');
    void this.commands.run(speakerPlayPause(speaker, play));
  };

  private readonly onPrevious = (): void => {
    if (this.view) void this.commands.run(speakerSkip(this.view.speaker, 'previous'));
  };

  private readonly onNext = (): void => {
    if (this.view) void this.commands.run(speakerSkip(this.view.speaker, 'next'));
  };

  private readonly onShuffle = (): void => {
    const view = this.view;
    if (!view?.shuffle) return;
    const on = !view.shuffle.on;
    this.optimistic.hold(K.shuffle(view.speaker.id), on);
    void this.commands.run(speakerShuffle(view.speaker, on));
  };

  private readonly onRepeat = (): void => {
    const view = this.view;
    if (!view?.repeat) return;
    this.optimistic.hold(K.repeat(view.speaker.id), view.repeat.next);
    void this.commands.run(speakerRepeat(view.speaker, view.repeat.next));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-player': Player;
  }
}

if (!customElements.get('hp-player')) customElements.define('hp-player', Player);
