import {describe, expect, it} from 'vitest';
import {accentFrom, boxBlur, cssUrl, frostPlan, luminanceRange, saturate, veilAlpha} from '../../../src/core/frost.ts';

/** a w by h image of one colour */
const flat = (w: number, h: number, [r, g, b]: [number, number, number]) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([r, g, b, 255], i * 4);
  return data;
};
const red = (data: Uint8ClampedArray, w: number, x: number, y: number) => data[(y * w + x) * 4];

describe('frostPlan', () => {
  it('crops the middle of the picture by the wallpaper scale and shrinks it to the long side', () => {
    const plan = frostPlan({imageW: 3000, imageH: 2000, scale: 1.5, longSide: 200, viewW: 1200, viewH: 800, sigma: 30});
    expect(plan.crop).toEqual({x: 500, y: 334, width: 2000, height: 1333});
    expect(plan.width).toBe(200);
    expect(plan.height).toBe(133);
  });

  it('never makes a canvas larger than the picture', () => {
    const plan = frostPlan({imageW: 100, imageH: 50, scale: 1, longSide: 200, viewW: 1000, viewH: 500, sigma: 10});
    expect([plan.width, plan.height]).toEqual([100, 50]);
  });

  it('keeps a portrait picture within the long side too', () => {
    const plan = frostPlan({imageW: 1000, imageH: 2000, scale: 1, longSide: 100, viewW: 800, viewH: 1280, sigma: 10});
    expect([plan.width, plan.height]).toEqual([50, 100]);
  });

  it('turns a blur in screen pixels into canvas pixels: the picture covers the viewport', () => {
    // 200 canvas px stand for the 1200 px the cover-fitted picture is wide on screen: one canvas pixel is six screen pixels
    const plan = frostPlan({imageW: 3000, imageH: 2000, scale: 1, longSide: 200, viewW: 1200, viewH: 800, sigma: 30});
    expect(plan.sigma).toBeCloseTo(5, 5);
    // on a tall viewport the height decides how wide the picture is shown: 800 px high is 1200 px wide, 1.5 × the viewport's 800 wide
    const tall = frostPlan({imageW: 3000, imageH: 2000, scale: 1, longSide: 200, viewW: 600, viewH: 1200, sigma: 30});
    expect(tall.sigma).toBeCloseTo(30 * (200 / 1800), 5);
  });

  it('refuses a picture with no size', () => {
    expect(() => frostPlan({imageW: 0, imageH: 10, scale: 1, longSide: 100, viewW: 10, viewH: 10, sigma: 1})).toThrow();
  });
});

describe('boxBlur', () => {
  it('leaves a flat picture as it is', () => {
    const data = flat(9, 7, [10, 120, 250]);
    boxBlur(data, 9, 7, 3);
    expect([...data.slice(0, 4)]).toEqual([10, 120, 250, 255]);
    expect([...data.slice(-4)]).toEqual([10, 120, 250, 255]);
  });

  it('changes nothing with no radius', () => {
    const data = flat(5, 5, [0, 0, 0]);
    data[(2 * 5 + 2) * 4] = 200;
    const before = [...data];
    boxBlur(data, 5, 5, 0);
    expect([...data]).toEqual(before);
  });

  it('changes nothing with a blur too narrow for a box of one pixel each side (a sigma of 0.55)', () => {
    const data = flat(5, 5, [0, 0, 0]);
    data[(2 * 5 + 2) * 4] = 200;
    const before = [...data];
    boxBlur(data, 5, 5, 0.55);
    expect([...data]).toEqual(before);
  });

  it('spreads a bright pixel into its neighbours and lowers its peak, the wider the radius the more', () => {
    const make = () => {
      const data = flat(31, 31, [0, 0, 0]);
      data[(15 * 31 + 15) * 4] = 255;
      return data;
    };
    const small = make();
    boxBlur(small, 31, 31, 1.5);
    const wide = make();
    boxBlur(wide, 31, 31, 4);
    expect(red(small, 31, 15, 15)).toBeLessThan(255);
    expect(red(small, 31, 16, 15)).toBeGreaterThan(0);
    expect(red(wide, 31, 15, 15)).toBeLessThan(red(small, 31, 15, 15));
    expect(red(wide, 31, 19, 15)).toBeGreaterThan(red(small, 31, 19, 15));
  });

  it('is symmetric and keeps what light there was in the middle of the picture', () => {
    const data = flat(41, 41, [0, 0, 0]);
    data[(20 * 41 + 20) * 4] = 255;
    boxBlur(data, 41, 41, 3);
    expect(red(data, 41, 17, 20)).toBe(red(data, 41, 23, 20));
    expect(red(data, 41, 20, 17)).toBe(red(data, 41, 20, 23));
    let sum = 0;
    for (let i = 0; i < 41 * 41; i++) sum += data[i * 4];
    expect(sum).toBeGreaterThan(225); // 255 less what rounds to 0 in the tails
    expect(sum).toBeLessThan(270);
  });

  it('does not touch the alpha channel', () => {
    const data = flat(6, 6, [0, 0, 0]);
    data[3] = 40;
    boxBlur(data, 6, 6, 2);
    expect(data[3]).toBe(40);
    expect(data[7]).toBe(255);
  });
});

describe('saturate', () => {
  const px = (r: number, g: number, b: number) => new Uint8ClampedArray([r, g, b, 255]);
  it('is the identity at 1', () => {
    const data = px(200, 100, 50);
    saturate(data, 1);
    expect([...data]).toEqual([200, 100, 50, 255]);
  });
  it('goes to grey at 0, by the luminance', () => {
    const data = px(255, 0, 0);
    saturate(data, 0);
    expect(data[0]).toBe(data[1]);
    expect(data[1]).toBe(data[2]);
    expect(data[0]).toBe(54); // 0.2126 × 255
  });
  it('pushes the channels apart above 1 and stops at the ends', () => {
    const data = px(200, 100, 50);
    saturate(data, 1.5);
    expect(data[0]).toBeGreaterThan(200);
    expect(data[2]).toBeLessThan(50);
    const bright = px(250, 10, 10);
    saturate(bright, 3);
    expect(bright[0]).toBe(255);
    expect(bright[1]).toBe(0);
  });
  it('leaves a grey as it is', () => {
    const data = px(128, 128, 128);
    saturate(data, 2.5);
    expect([...data]).toEqual([128, 128, 128, 255]);
  });
});

describe('cssUrl', () => {
  it('writes a url() a custom property can hold', () => {
    expect(cssUrl('/local/home-panel/house-day.webp')).toBe('url("/local/home-panel/house-day.webp")');
  });
  it('escapes what would end the string or the declaration', () => {
    expect(cssUrl('/a"b.png')).toBe('url("/a\\"b.png")');
    expect(cssUrl('/a\\b.png')).toBe('url("/a\\\\b.png")');
    expect(cssUrl('/a\nb.png')).toBe('url("/a\\a b.png")');
  });
});

describe('luminanceRange', () => {
  it('is the luminance of a flat picture at both ends', () => {
    const white = luminanceRange(flat(8, 8, [255, 255, 255]));
    expect(white.darkest).toBeCloseTo(1, 3);
    expect(white.lightest).toBeCloseTo(1, 3);
    const black = luminanceRange(flat(8, 8, [0, 0, 0]));
    expect(black.lightest).toBe(0);
    // the sRGB middle grey, 119, is 18% light
    expect(luminanceRange(flat(8, 8, [119, 119, 119])).darkest).toBeCloseTo(0.184, 2);
  });

  it('leaves out a few stray pixels at each end (2%), and finds the rest', () => {
    const data = flat(20, 20, [100, 100, 100]); // 400 pixels
    data.set([255, 255, 255, 255], 0); // one bright pixel (0.25%)
    data.set([0, 0, 0, 255], 4); // one dark pixel
    const range = luminanceRange(data);
    expect(range.lightest).toBeCloseTo(0.127, 2);
    expect(range.darkest).toBeCloseTo(0.127, 2);
    // half the picture white and half black reaches both ends
    const halves = flat(10, 10, [0, 0, 0]);
    for (let i = 0; i < 50; i++) halves.set([255, 255, 255, 255], i * 4);
    expect(luminanceRange(halves)).toEqual({darkest: 0, lightest: 1});
  });
});

describe('veilAlpha', () => {
  const cream = [244, 240, 234] as const;
  const night = [10, 12, 20] as const;
  const light = {dark: false, floor: 0.55, ceiling: 0.92, target: 0.6};
  const dark = {dark: true, floor: 0.55, ceiling: 0.92, target: 0.05};

  it('is the floor when the picture needs no more: a light picture in light, a dark one in dark', () => {
    expect(veilAlpha({darkest: 0.8, lightest: 0.95}, cream, light)).toBe(0.55);
    expect(veilAlpha({darkest: 0.002, lightest: 0.01}, night, dark)).toBe(0.55);
  });

  it('rises for black under the cream veil until the ground is as light as the target says: 0.85', () => {
    // worked by hand: a luminance of 0.6 is the sRGB grey 0.7975, the cream is the grey 0.9427, and 0.7975 / 0.9427 is 0.846
    expect(veilAlpha({darkest: 0, lightest: 0}, cream, light)).toBeCloseTo(0.846, 2);
  });

  it('rises for white under the night veil until the ground is as dark as the target says: 0.79', () => {
    // worked by hand: a luminance of 0.05 is the sRGB grey 0.2478, the night is the grey 0.0479, and (1 - 0.2478) / (1 - 0.0479) is 0.790
    expect(veilAlpha({darkest: 1, lightest: 1}, night, dark)).toBeCloseTo(0.79, 2);
  });

  it('asks for more of the veil the more the picture is in the way, never less than the floor or more than the ceiling', () => {
    const at = (darkest: number) => veilAlpha({darkest, lightest: 1}, cream, light);
    expect(at(0.4)).toBeLessThanOrEqual(at(0.1));
    expect(at(0.1)).toBeLessThanOrEqual(at(0));
    expect(veilAlpha({darkest: 0, lightest: 1}, cream, {...light, target: 0.99})).toBe(0.92);
    expect(veilAlpha({darkest: 1, lightest: 1}, cream, light)).toBe(0.55);
  });
});

describe('accentFrom', () => {
  const picture = (...parts: [number, [number, number, number]][]) => {
    const pixels: number[] = [];
    for (const [n, [r, g, b]] of parts) for (let i = 0; i < n; i++) pixels.push(r, g, b, 255);
    return new Uint8ClampedArray(pixels);
  };

  it('gives nothing for a grey picture', () => {
    expect(accentFrom(picture([100, [128, 128, 128]], [100, [240, 240, 240]]))).toBeNull();
    expect(accentFrom(picture([98, [128, 128, 128]], [2, [255, 0, 0]]))).toBeNull();
  });

  it('gives the colour of the one hue a picture has', () => {
    expect(accentFrom(picture([50, [200, 200, 200]], [50, [40, 90, 200]]))).toBe('#285ac8');
  });

  it('among the dominant hues, takes the most saturated', () => {
    // much dull green, some vivid orange, some muted cyan; a few vivid blue pixels are not among the three largest hues
    const pixels = picture([60, [110, 150, 100]], [30, [240, 120, 20]], [20, [100, 160, 190]], [5, [0, 0, 255]]);
    expect(accentFrom(pixels)).toBe('#f07814');
  });
});
