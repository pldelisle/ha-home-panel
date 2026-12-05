import {describe, expect, test} from 'vitest';
import {PHOTO_LONG_SIDE, photoId, photoSize, photoUrl} from '../../../src/core/photo.ts';

describe('photoSize', () => {
  test.each([
    // a phone's photo, either way up, comes down to 2560 on its long side with its shape kept
    [4000, 3000, {width: 2560, height: 1920}],
    [3000, 4000, {width: 1920, height: 2560}],
    [4032, 3024, {width: 2560, height: 1920}],
    // a panorama keeps its shape, its short side never under a pixel
    [12000, 2, {width: 2560, height: 1}],
    // exactly the long side, or smaller, stays as it is
    [2560, 1440, {width: 2560, height: 1440}],
    [800, 600, {width: 800, height: 600}],
    [1, 1, {width: 1, height: 1}],
  ])('%i × %i is drawn at %o', (w, h, size) => {
    expect(photoSize(w, h)).toEqual(size);
  });

  test.each([
    [0, 100],
    [100, 0],
    [-1, 100],
    [Number.NaN, 100],
    [Number.POSITIVE_INFINITY, 100],
  ])('%s × %s is not a picture', (w, h) => {
    expect(photoSize(w, h)).toBeNull();
  });

  test('takes another long side', () => {
    expect(photoSize(1000, 500, 100)).toEqual({width: 100, height: 50});
    expect(PHOTO_LONG_SIDE).toBe(2560);
  });
});

describe('photoId and photoUrl', () => {
  test.each([
    ['image:abc123', 'abc123'],
    ['image:a-b_c', 'a-b_c'],
    ['image:', null],
    ['house', null],
    ['glass', null],
    ['', null],
    [null, null],
    ['image:../x', null],
  ])('%s names the upload %s', (choice, id) => {
    expect(photoId(choice)).toBe(id);
  });

  test("is where Home Assistant's image upload serves the picture, or its square thumbnail", () => {
    expect(photoUrl('abc')).toBe('/api/image/serve/abc/original');
    expect(photoUrl('abc', 256)).toBe('/api/image/serve/abc/256x256');
    expect(photoUrl('abc', 512)).toBe('/api/image/serve/abc/512x512');
  });
});
