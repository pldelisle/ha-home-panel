// WallpaperController: the house picture, or the person's own photo (spec 41, D9), as the wallpaper, the blurred copy of it that the Light blur paints under a surface's fill, and the
// veil over it that holds the text's contrast on this picture.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) over the pure rules of appearance-rules.ts (`wallPicture`) and
// core/frost.ts; it writes three custom properties on `.app`, `--hp-wall` (the picture), `--hp-frost-img` (its copy) and `--wall-veil-alpha`
// (how thick the veil is), which the stylesheets read (frame/wallpaper.css), as the AppearanceController writes `--g-m`. The copy is drawn
// once per picture and kept as an object URL until the panel leaves the page (spec 30, "The frosted fallback"); the veil is the token's least
// until the picture has been read, and as thick as the picture needs after (a dark one in the light theme, a bright one in dark).
// Must not: read a setting, draw anything but those properties, or hold a rule (the rules do): `data-house` is the frame's.
import type {LitElement, ReactiveController} from 'lit';
import {cssUrl, veilAlpha} from '../core/frost.ts';
import type {PanelStore} from '../core/store.ts';
import type {Appearance} from '../ui/contexts.ts';
import {wallPicture} from './appearance-rules.ts';
import {frostedCopy, type Frosted, type FrostLook} from './frost-canvas.ts';

export interface WallpaperOptions {
  store: PanelStore;
  /** How the panel looks now (the AppearanceController's value). */
  appearance: () => Appearance;
  /** Makes the copy of a picture; the browser's canvas by default, a test's by choice. */
  draw?: (src: string, look: FrostLook) => Promise<Frosted | null>;
}

// the copy's long side: enough for a blur this wide, small enough to cost nothing to draw or to keep
const LONG_SIDE = 192;

// a picture's copy is made for a shape of screen (its blur is worked in canvas pixels from the screen's): a phone or not, upright or on its side
const shape = (): string =>
  `${window.innerWidth >= window.innerHeight ? 'wide' : 'tall'}${window.innerWidth < 600 ? '-compact' : ''}`;
const RESIZE_MS = 200;

// a custom property's value as a number, or the fallback when it is empty or not one (`34px` and `1.25` both read)
const numberOf = (value: string, fallback: number): number => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
};

type Held = '--hp-wall' | '--hp-frost-img' | '--wall-veil-alpha';

export class WallpaperController implements ReactiveController {
  private readonly draw: NonNullable<WallpaperOptions['draw']>;
  // each picture's copy and range, by picture and shape of screen; null when it could not be made (kept, so a picture that fails is not tried at every draw)
  private readonly copies = new Map<string, Frosted | null>();
  private readonly drawing = new Set<string>();
  private readonly held = new Map<Held, string>();
  // the veil worked out for a picture in a theme, so that a redraw does not ask the stylesheet again
  private readonly veils = new Map<string, string>();

  constructor(
    private readonly host: LitElement,
    private readonly options: WallpaperOptions,
  ) {
    this.draw = options.draw ?? frostedCopy;
    host.addController(this);
  }

  /** The picture that is the wallpaper now, as the config wrote it, or null: the glass wallpaper of the setting shows then. */
  get picture(): string | null {
    const {config} = this.options.store;
    const a = this.options.appearance();
    return wallPicture(config.house, config.wallpaper, a.glass.chosen, a.glass.on, a.theme === 'dark');
  }

  hostConnected(): void {
    // what was written is gone with the old frame
    this.held.clear();
    window.addEventListener('resize', this.onResize);
  }

  // a turn of the screen or a window of another size has the copy made again for its shape, once the resizing has stopped
  private resizing: ReturnType<typeof setTimeout> | undefined;
  private readonly onResize = (): void => {
    clearTimeout(this.resizing);
    this.resizing = setTimeout(() => this.paint(), RESIZE_MS);
  };

  hostDisconnected(): void {
    window.removeEventListener('resize', this.onResize);
    clearTimeout(this.resizing);
    for (const copy of this.copies.values()) if (copy) URL.revokeObjectURL(copy.url);
    this.copies.clear();
    this.veils.clear();
    this.drawing.clear();
  }

  hostUpdated(): void {
    this.paint();
  }

  private app(): HTMLElement | null {
    return (this.host.renderRoot as ShadowRoot | undefined)?.getElementById('app') ?? null;
  }

  // The properties for the picture in force: set when they change, taken away when there is none. The picture is read as soon as it is in force.
  private paint(): void {
    const app = this.app();
    if (!app) return;
    const picture = this.picture;
    const src = picture === null ? null : new URL(picture, document.baseURI).href;
    const key = src === null ? null : `${src}|${shape()}`;
    const copy = key === null ? undefined : this.copyFor(key);
    this.set(app, '--hp-wall', src === null ? undefined : cssUrl(src));
    this.set(app, '--hp-frost-img', copy ? cssUrl(copy.url) : undefined);
    this.set(app, '--wall-veil-alpha', this.alpha(app, src, key, copy));
    if (src !== null && key !== null && !this.copies.has(key) && !this.drawing.has(key)) void this.make(app, src, key);
  }

  // this shape's copy; until it is made, the one made for another shape of the same picture (soft enough to stand in), so that a turn of the screen does not flash
  private copyFor(key: string): Frosted | null | undefined {
    if (this.copies.has(key)) return this.copies.get(key);
    const picture = key.slice(0, key.lastIndexOf('|') + 1);
    for (const [other, copy] of this.copies) if (copy && other.startsWith(picture)) return copy;
    return undefined;
  }

  // the veil's thickness: the picture's own when it has been read; the thickest the token allows when it could not be (a picture from another
  // origin cannot be read, and may be anything); the token's least until the copy is being drawn
  private alpha(
    app: HTMLElement,
    src: string | null,
    key: string | null,
    copy: Frosted | null | undefined,
  ): string | undefined {
    if (src === null || key === null) return undefined;
    if (copy) return this.veil(app, src, copy);
    if (copy === null) return String(numberOf(getComputedStyle(app).getPropertyValue('--wall-veil-max'), 0.92));
    return undefined;
  }

  // how thick the veil is for this picture in this theme: the token's range and target, the picture's own range of light
  private veil(app: HTMLElement, src: string, copy: Frosted): string {
    const key = `${src}|${this.options.appearance().theme}`;
    const known = this.veils.get(key);
    if (known !== undefined) return known;
    const style = getComputedStyle(app);
    const rgb = style
      .getPropertyValue('--wall-veil-rgb')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    const veil: [number, number, number] =
      rgb.length === 3 && rgb.every(Number.isFinite) ? [rgb[0], rgb[1], rgb[2]] : [128, 128, 128];
    const alpha = veilAlpha(copy.range, veil, {
      dark: this.options.appearance().theme === 'dark',
      floor: numberOf(style.getPropertyValue('--wall-veil-min'), 0.55),
      ceiling: numberOf(style.getPropertyValue('--wall-veil-max'), 0.92),
      target: numberOf(style.getPropertyValue('--wall-veil-lum'), 0.5),
    });
    this.veils.set(key, alpha.toFixed(3));
    return alpha.toFixed(3);
  }

  private set(app: HTMLElement, name: Held, value: string | undefined): void {
    if (this.held.get(name) === value) return;
    if (value === undefined) {
      this.held.delete(name);
      app.style.removeProperty(name);
    } else {
      this.held.set(name, value);
      app.style.setProperty(name, value);
    }
  }

  private async make(app: HTMLElement, src: string, key: string): Promise<void> {
    this.drawing.add(key);
    const style = getComputedStyle(app);
    const token = (name: string, fallback: number) => numberOf(style.getPropertyValue(name), fallback);
    const look: FrostLook = {
      scale: token('--wall-scale', 1),
      // two blurs one after the other are one blur of the root of the sum of their squares
      blur: Math.hypot(token('--wall-blur', 0), token('--frost-blur', 0)),
      saturation: token('--wall-sat', 1) * token('--frost-sat', 1),
      longSide: LONG_SIDE,
      viewW: window.innerWidth,
      viewH: window.innerHeight,
    };
    const made = await this.draw(src, look);
    this.drawing.delete(key);
    // the panel left the page while the picture was being drawn: nobody will revoke what it makes now
    if (!this.host.isConnected) {
      if (made) URL.revokeObjectURL(made.url);
      return;
    }
    // a draw that began before the panel was taken out and put back finds the copy its twin made: one URL stays, so that none is left unrevoked
    const earlier = this.copies.get(key);
    if (earlier) URL.revokeObjectURL(earlier.url);
    this.copies.set(key, made);
    this.paint();
  }
}
