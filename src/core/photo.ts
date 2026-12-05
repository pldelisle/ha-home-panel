// A person's own photo as the wallpaper (spec 41, D9): the size a chosen picture is brought down to before it is uploaded, and where Home Assistant serves an upload.
// Pattern: pure functions over plain data (Bernhardt, functional core); the canvas that resizes is the shell's (`src/shell/photo-upload.ts`), the upload the API client's.
// Home Assistant's `image_upload` (2025.8): `POST /api/image/upload` with the form field `file`, any signed-in user, at most 10 MB, JPEG, PNG or GIF only; it serves
// `/api/image/serve/<id>/original` to anyone, and square thumbnails of 256 or 512 px (`256x256`) made on first ask.
// Must not: touch the DOM, a canvas or a global, upload anything, or name a host (the paths are the panel's own origin's, as Home Assistant's frontend uses them).

/** The long side a photo is brought down to before it is uploaded: a 12-megapixel photo is not stored whole, and a wall tablet's screen is not wider. */
export const PHOTO_LONG_SIDE = 2560;

/** What the browser re-encodes a photo as: Home Assistant takes JPEG, PNG or GIF only (no WebP), and a photo is smallest as JPEG. */
export const PHOTO_TYPE = 'image/jpeg';
export const PHOTO_QUALITY = 0.85;

/**
 * The size a picture of `width` by `height` is drawn at: the same when its long side is `max` or less, else brought down to `max` on its long side with its shape kept
 * (each side rounded, never under one pixel). Null for a size that is not a picture's (zero, negative or not a number).
 */
export function photoSize(
  width: number,
  height: number,
  max: number = PHOTO_LONG_SIDE,
): {width: number; height: number} | null {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) return null;
  const scale = Math.min(1, max / Math.max(width, height));
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

const IMAGE = /^image:([\w-]+)$/;

/** The upload's id a wallpaper choice names (`image:<id>`), or null for any other choice. */
export function photoId(choice: string | null | undefined): string | null {
  return IMAGE.exec(choice ?? '')?.[1] ?? null;
}

/** Where Home Assistant serves an upload: the picture as it was sent, or its square thumbnail of 256 or 512 px. */
export function photoUrl(id: string, size: 'original' | 256 | 512 = 'original'): string {
  return `/api/image/serve/${encodeURIComponent(id)}/${size === 'original' ? 'original' : `${size}x${size}`}`;
}
