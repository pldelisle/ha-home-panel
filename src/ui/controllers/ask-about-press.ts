// Ask about's long press (spec 36, "How a feature asks"; ADR 0057): a finger or a mouse button held half a second on a tile, a right click, or the menu key or Shift+F10 on it, asks the shell
// to open the Ask sheet on what the tile shows, as the Ask about button in the head of its sheet does. The tile says what it shows (`target`, read from the event that began the press, since a
// card may hold several tiles); the rule (`canAskAbout`, over the shell's `askContext`) says whether it may.
// Pattern: composition over spec 40's `PressHold` (its pure `nextHold` at a 500 ms length) inside a Lit reactive controller (Lit docs, Reactive Controllers) that binds the handlers on its host and
// sets `ask-press` there while Ask is on, which the element's CSS reads to keep the browser's callout and text selection away. The events it answers stop at the host, so the shell's edit-mode hold
// on an ancestor does not also answer them; a pointer hold reaches the shell too, but its 800 ms find a sheet open, and edit mode is not entered then.
// Must not: open a sheet itself (the shell does), read the config or an entity, draw, or prevent any event while the house has no Ask, the entity is excluded or the page is being arranged.
import {ContextConsumer} from '@lit/context';
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {canAskAbout} from '../ask-about-view.ts';
import {askContext} from '../contexts.ts';
import {AskAboutEvent, type AskAboutDetail} from '../events.ts';
import {PressHold} from './press-hold.ts';

/** How long a press lasts before it asks (spec 36): shorter than edit mode's 800 ms, so a hold on a tile asks before the page would be arranged. */
export const ASK_HOLD_MS = 500;
/** A `contextmenu` this soon after a menu key the press answered is that key's own menu, and opens nothing more. */
export const KEY_MENU_MS = 500;

/** What a tile shows, for the event that began a press on it (a card of several tiles reads the tile from the event's path); null for a tile with nothing to ask about. */
export type AskPressTarget = (e: Event) => AskAboutDetail | null;

/** The host: a Lit element, with the events and the attribute the controller uses. */
export type AskPressHost = ReactiveControllerHost & HTMLElement;

/** The menu key and Shift+F10: what `PressHold` answers on a keyboard. */
export const isMenuKey = (e: KeyboardEvent): boolean => e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey);

export class AskAboutPress implements ReactiveController {
  private readonly availability: ContextConsumer<typeof askContext, AskPressHost>;
  private readonly hold: PressHold;
  /** What the press that began is about, read when it began: the event's path is empty by the time the timer fires. */
  private asked: AskAboutDetail | null = null;
  private keyAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly host: AskPressHost,
    private readonly target: AskPressTarget,
  ) {
    this.availability = new ContextConsumer(host, {context: askContext, subscribe: true});
    this.hold = new PressHold(host, {
      ms: ASK_HOLD_MS,
      enabled: () => this.allowed(this.asked) !== null,
      onHold: () => this.ask(),
    });
    host.addController(this);
  }

  hostConnected(): void {
    const {host} = this;
    host.addEventListener('pointerdown', this.onPointerDown);
    host.addEventListener('pointermove', this.hold.onPointerMove);
    host.addEventListener('pointerup', this.hold.onPointerUp);
    host.addEventListener('pointercancel', this.hold.onPointerUp);
    host.addEventListener('contextmenu', this.onContextMenu);
    host.addEventListener('keydown', this.onKeyDown);
    host.addEventListener('click', this.hold.onClickCapture, {capture: true});
  }

  hostDisconnected(): void {
    const {host} = this;
    host.removeEventListener('pointerdown', this.onPointerDown);
    host.removeEventListener('pointermove', this.hold.onPointerMove);
    host.removeEventListener('pointerup', this.hold.onPointerUp);
    host.removeEventListener('pointercancel', this.hold.onPointerUp);
    host.removeEventListener('contextmenu', this.onContextMenu);
    host.removeEventListener('keydown', this.onKeyDown);
    host.removeEventListener('click', this.hold.onClickCapture, {capture: true});
    this.asked = null;
  }

  // the attribute follows the context and the tile: a house without Ask keeps the browser's own long press, callout and selection
  hostUpdated(): void {
    this.host.toggleAttribute('ask-press', Boolean(this.availability.value?.enabled));
  }

  /** The detail, when the rule lets the tile ask about it now. */
  private allowed(detail: AskAboutDetail | null): AskAboutDetail | null {
    return detail && canAskAbout(this.availability.value, detail.entity) ? detail : null;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.asked = this.allowed(this.target(e));
    this.hold.onPointerDown(e);
  };

  // a right click, or a touch's own long-press menu while the press runs: the press answers it only for a tile that may ask, and the shell's hold does not hear it then
  private readonly onContextMenu = (e: MouseEvent): void => {
    if (Date.now() - this.keyAt < KEY_MENU_MS) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const asked = this.allowed(this.target(e));
    if (!asked) return;
    this.asked = asked;
    e.stopPropagation();
    this.hold.onContextMenu(e);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!isMenuKey(e)) return;
    const asked = this.allowed(this.target(e));
    if (!asked) return;
    this.asked = asked;
    this.keyAt = Date.now();
    e.stopPropagation();
    this.hold.onKeyDown(e);
  };

  // the hold fires only when `enabled` found a detail the rule allows, so there is one
  private ask(): void {
    this.host.dispatchEvent(new AskAboutEvent(this.asked as AskAboutDetail));
  }
}
