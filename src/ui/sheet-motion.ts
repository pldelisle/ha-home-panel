// How a sheet and a dialog come and go under Liquid Glass: a tablet's sheet grows out of the tile that opened it and goes back into it, or rises as a modal when it has none;
// a phone's slides (its keyframe is the stylesheet's) and slides down on the way out; a dialog rises and shrinks away; the scrim fades. Under Reduce Motion nothing is played: a sheet or a dialog is there at once and gone at once,
// as before (spec 02: a glass surface captured right after a tap must not animate), so its owner hears that it closed without a wait.
// Pattern: the Web Animations API (MDN) over the keyframes of ./sheet-flip.ts, FLIP (Lewis, 2015) measured here at open and again at close. The durations and the easings are read from the tokens
// at the time they play (`getComputedStyle`), so tokens.css stays the one place a number is written.
// Must not: decide that a sheet is open or closed (its element does, and waits on `getAnimations()` through controllers/exit.ts), draw Material's (its stylesheet's keyframes do), or keep a timer.
import {cssMs} from './controllers/swipe-to-close.ts';
import {
  contentInKeyframes,
  contentOutKeyframes,
  flipFrom,
  growKeyframes,
  riseKeyframes,
  shrinkAwayKeyframes,
  shrinkIntoKeyframes,
  type SheetOrigin,
} from './sheet-flip.ts';

/** The pieces of a sheet this moves: its scrim (the `.sheet`, which holds the panel) and its panel. */
export interface SheetParts {
  sheet: HTMLElement;
  panel: HTMLElement;
}

export interface SheetMotionOptions {
  /** Where the sheet grew out of, when it did. */
  origin?: SheetOrigin | undefined;
  /** The phone's shape: the panel slides, and does not grow. */
  compact: boolean;
}

const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// the script's own animations of a sheet or a dialog, so that the next opening can end what the last one left held at its end
const mine = new WeakMap<Element, Animation[]>();

function clear(root: Element): void {
  for (const a of mine.get(root) ?? []) a.cancel();
  mine.delete(root);
}

function play(
  root: Element,
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  pseudo?: string,
): void {
  const animation = el.animate(keyframes, pseudo ? {...options, pseudoElement: pseudo} : options);
  mine.set(root, [...(mine.get(root) ?? []), animation]);
}

interface Tokens {
  micro: number;
  expand: number;
  morph: number;
  standard: string;
  exit: string;
  morphEase: string;
}

// what the tokens say now, on the element they are read from
function tokens(el: Element): Tokens {
  const css = getComputedStyle(el);
  const ms = (name: string, fallback: number): number => cssMs(css.getPropertyValue(name), fallback);
  const ease = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    micro: ms('--motion-micro-ms', 120),
    expand: ms('--motion-expand-ms', 200),
    morph: ms('--motion-morph-ms', 300),
    standard: ease('--motion-standard', 'ease-out'),
    exit: ease('--motion-exit', 'ease-in'),
    morphEase: ease('--motion-morph', 'ease-out'),
  };
}

const viewport = () => ({width: window.innerWidth, height: window.innerHeight});

// what is inside a panel, through its slots: the elements a fade can be played on (a slot has no box of its own)
function contents(panel: HTMLElement): Element[] {
  return [...panel.children].flatMap(child =>
    child instanceof HTMLSlotElement ? child.assignedElements({flatten: true}) : [child],
  );
}

const fade = (): Keyframe[] => [{opacity: 0}, {opacity: 1}];

// the scrim is the `.sheet`'s own background (the panel is inside it, so its opacity would take the panel with it): its colour comes in and goes, and its blur
// with it when it has one (a scrim with none, the Light blur's, is never given one, not even a blur of nothing while it fades)
function scrimKeyframes(sheet: HTMLElement, entering: boolean): Keyframe[] {
  const css = getComputedStyle(sheet);
  const blurred = (css.backdropFilter || 'none') !== 'none';
  const clear: Keyframe = blurred
    ? {backgroundColor: 'rgba(0, 0, 0, 0)', backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)'}
    : {backgroundColor: 'rgba(0, 0, 0, 0)'};
  const full = {backgroundColor: css.backgroundColor};
  return entering ? [clear, full] : [full, clear];
}

/** A sheet is open: the scrim fades in over `--motion-expand-ms`, and the panel grows out of its origin (a tablet), or rises (a tablet with none), or slides in the stylesheet's own keyframe (a phone). */
export function enterSheet({sheet, panel}: SheetParts, {origin, compact}: SheetMotionOptions): void {
  clear(sheet);
  if (reduced()) return;
  const t = tokens(panel);
  play(sheet, sheet, scrimKeyframes(sheet, true), {duration: t.expand, easing: t.standard});
  if (compact) return;
  const flip = origin && flipFrom(origin, panel.getBoundingClientRect(), viewport());
  if (!origin || !flip) {
    play(sheet, panel, riseKeyframes(), {duration: t.expand, easing: t.standard});
    return;
  }
  const radius = getComputedStyle(panel).borderTopLeftRadius;
  play(sheet, panel, growKeyframes(flip, `${origin.radius}px`, radius), {duration: t.morph, easing: t.morphEase});
  for (const el of contents(panel)) play(sheet, el, contentInKeyframes(), {duration: t.morph, easing: 'linear'});
}

/**
 * A sheet is closing: the scrim fades out over `--motion-micro-ms`; a tablet's panel goes back into its origin as it is now, in half the opening's time on `--motion-exit`, or, with none (or one that is gone or off
 * the screen), shrinks to 0.96 and fades over `--motion-micro-ms`; a phone's slides down; after a drag, which already took the panel, only the scrim fades. The animations hold their end until the element says it is closed (`enterSheet` ends them).
 */
export function leaveSheet(
  {sheet, panel}: SheetParts,
  {origin, compact, dragged}: SheetMotionOptions & {dragged: boolean},
): void {
  clear(sheet);
  if (reduced()) return;
  const t = tokens(panel);
  const hold = {fill: 'forwards'} as const;
  play(sheet, sheet, scrimKeyframes(sheet, false), {...hold, duration: t.micro, easing: t.exit});
  if (dragged) return; // the finger took the panel off (a phone's, or a tablet's that fills the screen): only the scrim fades
  if (compact) {
    play(sheet, panel, [{transform: 'none'}, {transform: 'translateY(100%)'}], {
      ...hold,
      duration: t.expand,
      easing: t.exit,
    });
    return;
  }
  const now = origin && (origin.remeasure ? origin.remeasure() : origin);
  const flip = now && flipFrom(now, panel.getBoundingClientRect(), viewport());
  if (!now || !flip) {
    play(sheet, panel, shrinkAwayKeyframes(), {...hold, duration: t.micro, easing: t.exit});
    return;
  }
  const half = t.morph / 2;
  const radius = getComputedStyle(panel).borderTopLeftRadius;
  play(sheet, panel, shrinkIntoKeyframes(flip, `${now.radius}px`, radius), {...hold, duration: half, easing: t.exit});
  for (const el of contents(panel)) play(sheet, el, contentOutKeyframes(), {...hold, duration: half, easing: 'linear'});
}

/** A dialog is open (Liquid Glass): it rises from 0.94 and 8 px down over `--motion-expand-ms` while its scrim fades in. */
export function enterDialog(dialog: HTMLDialogElement): void {
  clear(dialog);
  if (reduced()) return;
  const t = tokens(dialog);
  play(dialog, dialog, riseKeyframes(), {duration: t.expand, easing: t.standard});
  play(dialog, dialog, fade(), {duration: t.expand, easing: t.standard}, '::backdrop');
}

/** A dialog is closing: it shrinks to 0.96 and fades over `--motion-micro-ms`, and so does its scrim. It holds its end until it is closed. */
export function leaveDialog(dialog: HTMLDialogElement): void {
  clear(dialog);
  if (reduced()) return;
  const t = tokens(dialog);
  const hold = {fill: 'forwards'} as const;
  play(dialog, dialog, shrinkAwayKeyframes(), {...hold, duration: t.micro, easing: t.exit});
  play(dialog, dialog, [...fade()].reverse(), {...hold, duration: t.micro, easing: t.exit}, '::backdrop');
}

/**
 * Resolves once what a sheet holds has drawn: the elements in it update in the microtasks that follow its own, a few levels deep, and the box a sheet grows from is its box at the end.
 * Microtasks and no timer, so no frame is painted with the sheet at full size before it starts.
 */
export async function settled(): Promise<void> {
  for (let level = 0; level < 5; level++) await Promise.resolve();
}
