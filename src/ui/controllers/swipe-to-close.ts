// A controller that lets a phone's sheet, or a tablet's that fills the screen, be dragged down by its grabber or its header to close, as iOS sheets are.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) that keeps the drag outside the render, so a drag
// redraws nothing and moves the panel with a transform; the element binds its four handlers in its template. What a release does is
// three pure functions of the distance, the height and the speed (`onRelease`), tested without a DOM; the panel's own transition (sheet.css) is the settle and the slide off.
// Must not: render, decide whether the screen is a phone (the host says; `canDrag` is the rule it applies), close the sheet itself (it asks), or hold a duration or an easing (the stylesheet's transition does).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {haptic} from '../haptics.ts';

export interface SwipeToCloseOptions {
  /** Whether a drag may start now: the phone's shape, or a tablet's sheet that fills the screen (`canDrag`). */
  enabled: () => boolean;
  /** Called after the panel has slid off, when the drag was far or fast enough. */
  close: () => void;
  /** Where a drag may start, as a selector inside the panel. */
  handle: string;
}

/** What decides whether a sheet may be dragged down to close it. */
export interface DragFacts {
  /** The phone's shape. */
  compact: boolean;
  /** The sheet asked to fill the screen on a tablet too (`<hp-sheet full-screen>`). */
  fullScreen: boolean;
  /** Material keeps its own sheet, which a tablet's is never dragged. */
  material: boolean;
  /** Placed in its pane, not over the page. */
  inline: boolean;
}

/** A phone's sheet is dragged; so is a tablet's that asks to fill the screen, outside Material; a sheet in its pane never is. */
export const canDrag = ({compact, fullScreen, material, inline}: DragFacts): boolean =>
  !inline && (compact || (fullScreen && !material));

/** Where the finger was and when, one sample for each pointer move. */
export interface Sample {
  y: number;
  t: number;
}

interface Drag {
  panel: HTMLElement;
  y: number;
  id: number;
  /** Past the dead zone: the panel follows the finger. */
  moving: boolean;
  /** The pointer's last moves, for the speed it lets go at. */
  samples: Sample[];
  /** The panel is past the point where letting go would close it: a light tick when that changes. */
  past: boolean;
}

// A drag under this many pixels is a tap; past it the panel follows the finger.
export const DEAD_ZONE_PX = 6;
// It closes when dragged past this share of its height, or when the speed it is let go at carries it there (pixels per millisecond, projected this long).
export const CLOSE_SHARE = 0.4;
export const CLOSE_SPEED = 0.5;
export const PROJECT_MS = 200;
// The speed is read from the samples of this long before the release.
export const SPEED_WINDOW_MS = 100;
// How long the slide off lasts before the sheet is asked to close, when the panel names no transition of its own.
const SLIDE_MS = 180;

/** A custom property's time (`347ms`, `0.2s`) in milliseconds; `fallback` when it is empty or not a time. */
export function cssMs(value: string, fallback: number): number {
  const time = /^\s*(-?\d*\.?\d+)(ms|s)\s*$/.exec(value);
  return time ? Number(time[1]) * (time[2] === 's' ? 1000 : 1) : fallback;
}

/**
 * How fast the finger was going down when it let go, in pixels per millisecond: the speed of each stretch between the samples of the last `SPEED_WINDOW_MS`,
 * the later ones counting for more (weighted by how recent they are). Zero when the finger had been still for that long, or there are too few samples.
 */
export function releaseSpeed(samples: readonly Sample[], now: number): number {
  const last = samples.at(-1);
  if (!last || now - last.t >= SPEED_WINDOW_MS) return 0;
  const from = last.t - SPEED_WINDOW_MS;
  const recent = samples.filter(s => s.t >= from);
  let sum = 0;
  let weights = 0;
  for (let i = 1; i < recent.length; i++) {
    const a = recent[i - 1];
    const b = recent[i];
    if (b.t <= a.t) continue;
    const weight = b.t - from;
    sum += ((b.y - a.y) / (b.t - a.t)) * weight;
    weights += weight;
  }
  return weights > 0 ? sum / weights : 0;
}

/** Whether the panel, dragged down `dy` pixels, is past the point where letting go would close it (its position alone). */
export function pastClosePoint(dy: number, height: number): boolean {
  return height > 0 && dy > height * CLOSE_SHARE;
}

/** What a release does: closes when the speed is above `CLOSE_SPEED`, or the position the speed carries it to in `PROJECT_MS` is past the close point; else settles back. */
export function onRelease(dy: number, height: number, speed: number): 'close' | 'settle' {
  if (dy <= 0 || height <= 0) return 'settle';
  if (speed > CLOSE_SPEED) return 'close';
  return pastClosePoint(dy + Math.max(0, speed) * PROJECT_MS, height) ? 'close' : 'settle';
}

// A press on a control is the control's: capturing the pointer for a drag would send its click to the panel.
const CONTROL = 'button, a[href], input, select, textarea, [role="tab"]';

export class SwipeToClose implements ReactiveController {
  private drag: Drag | null = null;
  private slide: ReturnType<typeof setTimeout> | undefined;

  constructor(
    host: ReactiveControllerHost,
    private readonly options: SwipeToCloseOptions,
  ) {
    host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.slide);
    this.drag = null;
  }

  readonly onPointerDown = (e: PointerEvent): void => {
    const panel = e.currentTarget as HTMLElement;
    if (!this.options.enabled() || e.button || !this.startsOnHandle(e, panel)) return;
    this.drag = {
      panel,
      y: e.clientY,
      id: e.pointerId,
      moving: false,
      samples: [{y: e.clientY, t: performance.now()}],
      past: false,
    };
    try {
      panel.setPointerCapture(e.pointerId);
    } catch {
      // a pointer that is gone cannot be captured; the drag simply never moves
    }
  };

  // The path, not `closest`: this listener is on the panel, a shadow root above what an owner slots into the header, so
  // the event's target is that slotted node and walking up its parents never reaches the header's own element.
  private startsOnHandle(e: PointerEvent, panel: HTMLElement): boolean {
    const path = e.composedPath();
    const inside = path.slice(0, path.indexOf(panel)).filter((n): n is Element => n instanceof Element);
    return inside.some(n => n.matches(this.options.handle)) && !inside.some(n => n.matches(CONTROL));
  }

  readonly onPointerMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    d.samples.push({y: e.clientY, t: performance.now()});
    if (!d.moving) {
      if (dy <= DEAD_ZONE_PX) return;
      d.moving = true;
      d.panel.classList.add('dragging');
    }
    d.panel.style.transform = `translateY(${Math.max(0, dy)}px)`;
    const past = pastClosePoint(dy, d.panel.offsetHeight);
    if (past !== d.past) {
      d.past = past;
      haptic('light');
    }
  };

  readonly onPointerEnd = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    this.drag = null;
    d.panel.classList.remove('dragging');
    const height = d.panel.offsetHeight;
    if (!d.moving || onRelease(dy, height, releaseSpeed(d.samples, performance.now())) === 'settle') {
      d.panel.style.transform = ''; // the panel's own transition takes it back
      return;
    }
    d.panel.style.transform = `translateY(${height}px)`;
    const slide = cssMs(getComputedStyle(d.panel).transitionDuration.split(',')[0] ?? '', SLIDE_MS);
    this.slide = setTimeout(() => {
      d.panel.style.transform = '';
      this.options.close();
    }, slide);
  };
}
