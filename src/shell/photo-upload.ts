// The photo a person chose, made ready to upload (spec 41, D9): decoded by the browser (its orientation taken from the file), drawn on a canvas at most
// `PHOTO_LONG_SIDE` on its long side (`photoSize`, core/photo.ts) and re-encoded as a JPEG of about 0.85, which Home Assistant's image upload takes.
// Pattern: adapter over the canvas and image APIs (Gamma et al., Design Patterns), as frost-canvas.ts is; the size rule is the core's.
// Must not: upload (the API client does), write a setting, decide what a refusal says (the popup does), or throw: a file that is not a picture, or that the canvas
// refuses, answers null.
import {PHOTO_QUALITY, PHOTO_TYPE, photoSize} from '../core/photo.ts';

/** The picture in `file`, at most 2560 px on its long side, as a JPEG; null for a file the browser cannot read as a picture or a canvas it refuses. */
export async function downscalePhoto(file: Blob): Promise<Blob | null> {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
    const size = photoSize(bitmap.width, bitmap.height);
    if (!size) return null;
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    // a picture with transparent parts is drawn over white, as a JPEG has none
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, PHOTO_TYPE, PHOTO_QUALITY));
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
