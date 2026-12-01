// A small physical answer to a touch: a tick when a switch flips, a segment changes or a slider crosses a detent, a bump when a confirmation's action fires.
// Pattern: Home Assistant's frontend `forwardHaptic` contract. The frontend fires a `haptic` event on `window` and the companion apps (iOS and Android) play it, so the
// panel asks the same way and gets real haptics on the household's iPad and iPhone with no permission; a plain Android browser falls back to `navigator.vibrate`
// (8 ms for a light tick, 20 ms otherwise), as GlassHome's open widget SDK does (MIT, Copyright (c) 2026 GlassHome Labs, `framework/gestures/haptics.ts`).
// Home Assistant's own frontend listens for the same event and calls `navigator.vibrate` itself when the person's profile has Vibrate on, so the fallback is only for a
// standalone page (the kit's test page): in the panel it would cancel the frontend's pattern and buzz for a person who turned Vibrate off.
// Must not: throw (a browser that refuses a vibration, a page with no `window`, a missing `navigator`), vibrate inside the companion app (it plays its own) or inside Home
// Assistant's frontend (it vibrates by the person's setting), stop for `prefers-reduced-motion` (a haptic is not motion), or decide when a control feels something (the element does; `hapticOnDetent` only keeps a slider to one tick per step boundary, by ./detent.ts).

import {detent, type DetentRange} from './detent.ts';

/** What was felt: a change of selection, a light or medium or heavy impact, or the outcome of something asked. They are the values Home Assistant's frontend sends. */
export type HapticKind = 'selection' | 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'failure';

/** The two short vibrations of a browser without the companion app, in ms. */
const TICK_MS = 8;
const BUMP_MS = 20;

interface Host {
  externalApp?: unknown;
  webkit?: {messageHandlers?: {externalBus?: unknown}};
  dispatchEvent?: (event: Event) => boolean;
}

/** Whether the panel runs inside Home Assistant's companion app, which plays the `haptic` event itself. */
function inCompanionApp(host: Host): boolean {
  return Boolean(host.externalApp) || Boolean(host.webkit?.messageHandlers?.externalBus);
}

/** Whether the page is Home Assistant's frontend (it has the `home-assistant` element), which handles the `haptic` event and vibrates by the person's own setting. */
function inHomeAssistant(): boolean {
  const doc = (globalThis as {document?: {querySelector?: (selector: string) => unknown}}).document;
  return Boolean(doc?.querySelector?.('home-assistant'));
}

/** Asks for a haptic: fires Home Assistant's `haptic` event on `window`, and on a standalone page (not the companion app, not Home Assistant's frontend) vibrates a phone's browser. Never throws. */
export function haptic(kind: HapticKind): void {
  try {
    const host = (globalThis as {window?: Host}).window;
    host?.dispatchEvent?.(new CustomEvent('haptic', {detail: kind, bubbles: true, composed: true}));
    if (host && !inCompanionApp(host) && !inHomeAssistant()) {
      const nav = (globalThis as {navigator?: {vibrate?: (pattern: number) => boolean}}).navigator;
      nav?.vibrate?.(kind === 'selection' || kind === 'light' ? TICK_MS : BUMP_MS);
    }
  } catch {
    // a haptic is a nicety: a browser that refuses (a vibration needs a user gesture) or a page with no window is left silent
  }
}

/** What a slider does on each pointer move: asks for a haptic only when the move from `from` to `to` crossed a step boundary or reached an end. Says whether it did. */
export function hapticOnDetent(from: number, to: number, range: DetentRange, kind: HapticKind = 'selection'): boolean {
  const crossed = detent(from, to, range);
  if (crossed) haptic(kind);
  return crossed;
}
