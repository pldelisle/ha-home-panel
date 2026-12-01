import {describe, expect, it} from 'vitest';
import {BLURS, isWebKit, parseBlur, resolveBlur} from '../../../src/core/blur.ts';

describe('parseBlur', () => {
  it('keeps the three choices and gives Live for anything else', () => {
    expect(BLURS).toEqual(['live', 'light', 'off']);
    for (const blur of BLURS) expect(parseBlur(blur)).toBe(blur);
    expect(parseBlur(null)).toBe('live');
    expect(parseBlur('')).toBe('live');
    expect(parseBlur('heavy')).toBe('live');
  });
});

describe('resolveBlur', () => {
  const calm = {reducedTransparency: false, webkit: false, section: 'lights'};
  it('is the setting when nothing else asks', () => {
    for (const blur of BLURS) expect(resolveBlur(blur, calm)).toBe(blur);
  });
  it('is Off under Reduce Transparency, whatever the setting says', () => {
    for (const blur of BLURS) expect(resolveBlur(blur, {...calm, reducedTransparency: true})).toBe('off');
  });
  it('moves Live to Light on WebKit inside the Automations pane, and nowhere else', () => {
    expect(resolveBlur('live', {...calm, webkit: true, section: 'auto'})).toBe('light');
    expect(resolveBlur('live', {...calm, webkit: true, section: 'lights'})).toBe('live');
    expect(resolveBlur('live', {...calm, webkit: false, section: 'auto'})).toBe('live');
    expect(resolveBlur('live', {...calm, webkit: true, section: null})).toBe('live');
  });
  it('leaves a person who chose Off on Off in the Automations pane', () => {
    expect(resolveBlur('off', {...calm, webkit: true, section: 'auto'})).toBe('off');
    expect(resolveBlur('light', {...calm, webkit: true, section: 'auto'})).toBe('light');
  });
});

describe('isWebKit', () => {
  const SAFARI_MAC =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
  const IPAD =
    'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
  const CHROME_IOS =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1';
  const CHROME =
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  const ANDROID =
    'Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  const EDGE =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';
  // a headless Chrome (a kiosk, or a test) writes the name as one word: Blink all the same
  const HEADLESS_CHROME =
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.8127.36 Safari/537.36';
  const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
  it('is true for Safari and for every browser on iOS, false for Blink and Gecko', () => {
    expect(isWebKit(SAFARI_MAC)).toBe(true);
    expect(isWebKit(IPAD)).toBe(true);
    expect(isWebKit(CHROME_IOS)).toBe(true);
    expect(isWebKit(CHROME)).toBe(false);
    expect(isWebKit(ANDROID)).toBe(false);
    expect(isWebKit(EDGE)).toBe(false);
    expect(isWebKit(HEADLESS_CHROME)).toBe(false);
    expect(isWebKit(FIREFOX)).toBe(false);
    expect(isWebKit('')).toBe(false);
  });
});
