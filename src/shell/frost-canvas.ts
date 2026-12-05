// The blurred copy of a wallpaper picture: loads the picture, draws it once to an offscreen canvas, blurs and saturates the pixels,
// and returns the copy as an object URL a surface paints under its fill (the Light blur, spec 30 "The frosted fallback").
// Pattern: adapter over the canvas and image APIs (Gamma et al., Design Patterns); the plan and the pixel work are core/frost.ts's.
// It also reads how light and dark the picture is from the same pixels, for the veil, and the colour a picture suggests (`photoAccent`, spec 41, D8; core/frost.ts).
// Must not: decide when a copy is wanted or hold one (WallpaperController does), read a setting, or throw: a picture that cannot be
// read (another origin without CORS, a file that is not a picture, a canvas the browser refuses) answers null.
import {accentFrom, boxBlur, frostPlan, luminanceRange, saturate, type LuminanceRange} from '../core/frost.ts';

/** What the copy is made to match, read from the frame's tokens by the caller. */
export interface FrostLook {
  /** The wallpaper's scale (`--wall-scale`). */
  scale: number;
  /** The blur to bake in, in screen pixels: the wallpaper's (`--wall-blur`) and the glass's (`--glass-blur`) one after the other, which is one blur of the root of the sum of their squares. */
  blur: number;
  /** The saturation to bake in: the wallpaper's (`--wall-sat`) times the glass's (`--glass-sat`). */
  saturation: number;
  /** The copy's long side in pixels. */
  longSide: number;
  viewW: number;
  viewH: number;
}

// the picture, decoded: an HTMLImageElement is the one thing every engine draws to a canvas
function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // a picture from another origin is only readable back when its server allows it; without the flag it would not be readable at all
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('the wallpaper did not load'));
    image.src = src;
  });
}

/** The blurred copy of a picture as an object URL (revoke it when done), and how light and dark the picture is, which sets its veil. */
export interface Frosted {
  url: string;
  range: LuminanceRange;
}

/** The copy of the picture at `src`, or null when it cannot be made. */
export async function frostedCopy(src: string, look: FrostLook): Promise<Frosted | null> {
  try {
    const image = await load(src);
    const plan = frostPlan({
      imageW: image.naturalWidth,
      imageH: image.naturalHeight,
      scale: look.scale,
      longSide: look.longSide,
      viewW: look.viewW,
      viewH: look.viewH,
      sigma: look.blur,
    });
    const canvas = document.createElement('canvas');
    canvas.width = plan.width;
    canvas.height = plan.height;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    const {crop} = plan;
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, plan.width, plan.height);
    const pixels = context.getImageData(0, 0, plan.width, plan.height); // throws on a picture the page may not read
    boxBlur(pixels.data, plan.width, plan.height, plan.sigma);
    // read from the blurred pixels: they are what the screen shows behind the text, and saturating moves the luminance little
    const range = luminanceRange(pixels.data);
    saturate(pixels.data, look.saturation);
    context.putImageData(pixels, 0, 0);
    // a WebP is a few kilobytes at this size; the blob is the browser's, and nothing is sent anywhere
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.8));
    return blob ? {url: URL.createObjectURL(blob), range} : null;
  } catch {
    return null;
  }
}

/** The accent the picture at `src` suggests (core/frost.ts `accentFrom`), read from a small copy; null for a grey picture or one that cannot be read. */
export async function photoAccent(src: string): Promise<string | null> {
  try {
    const image = await load(src);
    const side = 96;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return null;
    context.drawImage(image, 0, 0, side, side);
    return accentFrom(context.getImageData(0, 0, side, side).data);
  } catch {
    return null;
  }
}
