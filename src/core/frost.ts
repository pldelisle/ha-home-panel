// The pixel work behind the frosted fallback: what part of a picture the blurred copy holds and how large it is, a Gaussian blur and a
// saturation over raw pixels, and the `url()` a custom property carries. The shell draws the picture to a canvas and calls these.
// Pattern: functional core (Bernhardt, Boundaries): typed arrays in, typed arrays out, no canvas; the Gaussian is three box blurs
// (Kovesi, Fast Almost-Gaussian Filtering; W3C Filter Effects, `feGaussianBlur`, which allows the same approximation) so that a
// blur of any width costs the same, and it runs where `CanvasRenderingContext2D.filter` does not (Safari).
// The same pixels say how strong the veil must be (`luminanceRange`, `veilAlpha`): the veil is the least that holds the text's contrast over this
// picture, so that the lightest and the darkest wallpaper both pass, in either theme.
// The same pixels also suggest an accent (`accentFrom`, spec 41, D8): the most saturated of the dominant hues.
// Must not: touch a canvas, an image, the DOM or a global, or know a colour of the theme (the veil is a layer of the stylesheet).

/** A rectangle of the picture, in its own pixels. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrostInput {
  imageW: number;
  imageH: number;
  /** The wallpaper's scale (`--wall-scale`): the screen shows the middle `1 / scale` of the picture. */
  scale: number;
  /** The copy's long side, in pixels. */
  longSide: number;
  viewW: number;
  viewH: number;
  /** The blur to bake in, in screen pixels. */
  sigma: number;
}

export interface FrostPlan {
  /** The part of the picture to draw: the middle of it, as the scaled wallpaper shows it. */
  crop: Crop;
  /** The canvas: the crop's shape, at most `longSide` on its long side and never larger than the crop itself. */
  width: number;
  height: number;
  /** The blur in canvas pixels: what `sigma` screen pixels are when the copy is shown to cover the viewport. */
  sigma: number;
}

/**
 * Where the blurred copy is cut from and how it is drawn. The wallpaper shows the picture covering the viewport and scaled
 * about its middle; the copy is that middle part cut out, so that `background-size: cover` on the same viewport lays it where
 * the wallpaper is, which is what lets a surface's frosted copy match the blur behind it.
 */
export function frostPlan({imageW, imageH, scale, longSide, viewW, viewH, sigma}: FrostInput): FrostPlan {
  if (!(imageW > 0 && imageH > 0)) throw new Error('frostPlan: the picture has no size');
  const s = Math.max(1, scale);
  const width = Math.round(imageW / s);
  const height = Math.round(imageH / s);
  const crop = {x: Math.round((imageW - width) / 2), y: Math.round((imageH - height) / 2), width, height};
  const shrink = Math.min(1, longSide / Math.max(width, height));
  const canvasW = Math.max(1, Math.round(width * shrink));
  const canvasH = Math.max(1, Math.round(height * shrink));
  // on screen the copy covers the viewport, so it is as wide as the larger of the viewport's width and the width its height asks for
  const shownWidth = Math.max(viewW, (viewH * width) / height);
  return {crop, width: canvasW, height: canvasH, sigma: (sigma * canvasW) / shownWidth};
}

// the radii of three boxes whose blur approaches a Gaussian of this sigma (Kovesi)
function boxRadii(sigma: number): number[] {
  const passes = 3;
  const ideal = Math.sqrt((12 * sigma * sigma) / passes + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower--;
  const upper = lower + 2;
  const first = Math.round(
    (12 * sigma * sigma - passes * lower * lower - 4 * passes * lower - 3 * passes) / (-4 * lower - 4),
  );
  return Array.from({length: passes}, (_, i) => ((i < first ? lower : upper) - 1) / 2);
}

// one box blur along one axis of one channel, edges held at their own value; `from` is read, `to` written, a line at a time
function boxLine(
  from: Float32Array,
  to: Float32Array,
  start: number,
  step: number,
  length: number,
  radius: number,
): void {
  const at = (i: number) => from[start + Math.min(length - 1, Math.max(0, i)) * step];
  const size = 2 * radius + 1;
  let sum = 0;
  for (let i = -radius; i <= radius; i++) sum += at(i);
  for (let i = 0; i < length; i++) {
    to[start + i * step] = sum / size;
    sum += at(i + radius + 1) - at(i - radius);
  }
}

/**
 * Blurs RGBA pixels in place with a Gaussian of `sigma` pixels (three box passes, each way, edges held). The alpha channel is left as it is.
 * The work is done in floating point and written once, so a wide blur does not lose light to rounding.
 */
export function boxBlur(data: Uint8ClampedArray, width: number, height: number, sigma: number): void {
  if (!(sigma > 0.5)) return;
  const radii = boxRadii(sigma).filter(r => r >= 1);
  if (!radii.length) return;
  const count = width * height;
  const a = new Float32Array(count);
  const b = new Float32Array(count);
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < count; i++) a[i] = data[i * 4 + channel];
    for (const radius of radii) {
      for (let y = 0; y < height; y++) boxLine(a, b, y * width, 1, width, radius);
      for (let x = 0; x < width; x++) boxLine(b, a, x, width, height, radius);
    }
    for (let i = 0; i < count; i++) data[i * 4 + channel] = a[i];
  }
}

/** Saturates RGBA pixels in place by `factor` (1 is no change, 0 is grey): each channel moves from the luminance, as CSS `saturate()` does. */
export function saturate(data: Uint8ClampedArray, factor: number): void {
  if (factor === 1) return;
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    for (let c = 0; c < 3; c++) data[i + c] = luma + (data[i + c] - luma) * factor;
  }
}

/** A `url()` with the address inside quotes, for a custom property: a quote, a backslash and a line break in the address are escaped. */
export function cssUrl(address: string): string {
  const escaped = address.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\a ');
  return `url("${escaped}")`;
}

/** How light the picture's darkest and lightest parts are, as relative luminance (0 black, 1 white), leaving out the 2% of pixels at each end. */
export interface LuminanceRange {
  darkest: number;
  lightest: number;
}

// sRGB's transfer function and its inverse, on 0..1 (WCAG's relative luminance is written in linear light)
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** WCAG's relative luminance of an sRGB colour given in 0..255. */
const luminance = (r: number, g: number, b: number): number =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);

/** The luminance range of RGBA pixels (the 2nd and the 98th percentile of their relative luminance). */
export function luminanceRange(data: Uint8ClampedArray): LuminanceRange {
  const count = data.length / 4;
  const all = new Float32Array(count);
  for (let i = 0; i < count; i++) all[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  all.sort();
  const at = (share: number) => all[Math.min(count - 1, Math.max(0, Math.floor(count * share)))];
  return {darkest: at(0.02), lightest: at(0.98)};
}

export interface VeilTarget {
  /** The theme is dark: the veil is dark, and the part of the picture in the way is its lightest. Light: a light veil, and its darkest part. */
  dark: boolean;
  /** The veil's least opacity, and the most it may take: past it the picture is no longer seen. */
  floor: number;
  ceiling: number;
  /** The luminance the ground must reach: at least this in light (text is dark), at most this in dark (text is light). */
  target: number;
}

/**
 * The opacity of the veil (a colour in 0..255) that puts the picture's worst part at the target luminance: the floor when the picture is
 * easy, more when it is in the way (a dark picture in the light theme, a bright one in dark), the ceiling at most. The picture is treated as
 * grey at its luminance and the veil as the grey of its own, and they are mixed as the browser mixes, in sRGB.
 */
export function veilAlpha(
  range: LuminanceRange,
  veil: readonly [number, number, number],
  {dark, floor, ceiling, target}: VeilTarget,
): number {
  const picture = gamma(dark ? range.lightest : range.darkest);
  const grey = gamma(luminance(...veil));
  const lum = (a: number) => linear(picture * (1 - a) + grey * a);
  const holds = (a: number) => (dark ? lum(a) <= target : lum(a) >= target);
  if (holds(floor)) return floor;
  if (!holds(ceiling)) return ceiling;
  // the mix moves one way as the veil thickens, so the least opacity that holds is found by halving
  let [low, high] = [floor, ceiling];
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (holds(mid)) high = mid;
    else low = mid;
  }
  return high;
}

/** Pixels with less than this spread between their strongest and weakest channel are grey: they have no hue to give. */
const GREY = 40;
/** The hue circle in this many slices; the dominant ones are those holding the most coloured pixels. */
const HUES = 12;
/** A picture whose coloured pixels are fewer than this share is grey, and gives no colour. */
const COLOURED = 0.05;

/**
 * The accent a picture suggests (spec 41, D8, "From the photo"): among the three hues that hold the most coloured pixels, the average colour of the
 * most saturated, as `#rrggbb`; null when the picture is grey. The caller makes it readable (core/accent.ts).
 */
export function accentFrom(data: Uint8ClampedArray): string | null {
  const count = data.length / 4;
  const bins = Array.from({length: HUES}, () => ({n: 0, r: 0, g: 0, b: 0, spread: 0}));
  let coloured = 0;
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    const max = Math.max(r, g, b);
    const spread = max - Math.min(r, g, b);
    if (spread < GREY) continue;
    coloured++;
    const hue = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    const bin = bins[Math.min(HUES - 1, Math.floor((hue / 6) * HUES))];
    bin.n++;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bin.spread += spread;
  }
  if (count === 0 || coloured / count < COLOURED) return null;
  const dominant = bins
    .filter(bin => bin.n > 0)
    .sort((x, y) => y.n - x.n)
    .slice(0, 3);
  const best = dominant.reduce((x, y) => (y.spread / y.n > x.spread / x.n ? y : x));
  const hex = (sum: number) =>
    Math.round(sum / best.n)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}
