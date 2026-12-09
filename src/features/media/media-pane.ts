// <hp-media-pane>: the sheet of the Media dashboard (spec 44), the only thing of the old pane that stays: the sheet a speaker's or the television's tile or card opens, which holds only its controls (spec 53): a speaker's player
// (`<hp-player>`) or the television's remote (`<hp-tv-remote>`). The page itself is the shell's: a header bar and the page grid of `<hp-media-item>`s; an item asks for its sheet (`CONTROLS_SHEET`) and this element, which the
// descriptor's `dashboard.sheets` draws after the grid, answers (ADR 0021). It stays in the page behind a room view's tile too, as the sheet's one owner (`overSheets`).
// Pattern: humble object (Meszaros, xUnit Test Patterns) over view models: `playerView` or `remoteView` runs in `willUpdate` with the panel's held values; a store controller on `mediaIds` (ADR 0012), paused while no sheet is open,
// and an optimistic controller (ADR 0023) so a tap in the player or the remote draws the sheet again at once.
// Must not: draw the page or a tile (the shell and `<hp-media-item>` do), read an entity itself (`mediaOf` does), hold a string the household reads, send a command (the player and the remote do), or open a sheet.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {SheetDismissEvent} from '../../ui/events.ts';
import {lens} from '../../ui/lens.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/sheet.ts'; // defines <hp-sheet>
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {mediaIds} from './ids.ts';
import {mediaOf} from './inputs.ts';
import paneOwn from './media-pane.element.css?inline';
import {playerView, remoteView, type PlayerView, type RemoteView} from './player-model.ts';
import {CONTROLS_SHEET} from './sheets.ts';
import './player.ts'; // defines <hp-player>
import './tv-remote.ts'; // defines <hp-tv-remote>

export class MediaPane extends LitElement {
  static override properties = {
    controlsKey: {},
  };
  /** Bound by the registry's template to the tile whose sheet the host has open (`tv`, or a speaker's id), or undefined. */
  declare controlsKey: string | undefined;

  // The element's own rules, its `:host` and the sheet's body, are in media-pane.element.css.
  static override styles = [common, unsafeCSS(forShadow(paneOwn))];

  private readonly storeController = new StoreController(this, {ids: store => mediaIds(store)});
  private readonly optimistic = new OptimisticController(this);
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private player: PlayerView | null = null;
  private remote: RemoteView | null = null;
  /** A sheet was opened once: from then on the sheet stays in the tree, closed, so it can leave with its motion. */
  private opened = false;

  constructor() {
    super();
    this.controlsKey = undefined;
  }

  // The pause and the resume sit in willUpdate: a resume asks for an update, and one asked for here is this one.
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('controlsKey')) {
      if (this.controlsKey) this.storeController.resume();
      else this.storeController.pause();
    }
    this.player = null;
    this.remote = null;
    if (!this.controlsKey) return;
    const {store} = this.storeController;
    const inputs = mediaOf(store);
    if (!inputs) return;
    const deps = {t: store.t, names: store.names, overlay: this.overlay};
    if (this.controlsKey === 'tv') this.remote = remoteView(inputs, deps);
    else this.player = playerView(inputs, this.controlsKey, deps);
  }

  // a player Home Assistant no longer lists has no controls to show: the host is asked to close the sheet
  protected override updated(): void {
    if (this.controlsKey && mediaOf(this.storeController.store) && !this.player && !this.remote) {
      this.dispatchEvent(new SheetDismissEvent(CONTROLS_SHEET));
    }
  }

  protected override render() {
    const {t} = this.storeController.store;
    const {player, remote} = this;
    const open = !!(player || remote);
    if (open) this.opened = true;
    if (!this.opened) return nothing;
    // a sheet exists only while it is open, so a closed one holds no player and no remote
    return html`<hp-sheet
        .open=${open}
        .icon=${remote ? 'tv' : (player?.speaker.icon ?? 'spk')}
        .color=${'var(--c-home)'}
        .heading=${remote ? remote.tv.name : (player?.room ?? '')}
        .closeLabel=${t('media.close')}
        @sheet-close=${this.dismiss}
      >
        ${
          remote
            ? html`<div class="controls"><hp-tv-remote .view=${remote}></hp-tv-remote></div>`
            : player
              ? html`<div class="controls"><hp-player .view=${player}></hp-player></div>`
              : nothing
        } </hp-sheet
      >${lens}`;
  }

  // the sheet's Close button, its backdrop and its swipe: the host closes it, the pane only says so
  private readonly dismiss = (e: Event): void => {
    e.stopPropagation();
    this.dispatchEvent(new SheetDismissEvent(CONTROLS_SHEET));
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-media-pane': MediaPane;
  }
}

if (!customElements.get('hp-media-pane')) customElements.define('hp-media-pane', MediaPane);
