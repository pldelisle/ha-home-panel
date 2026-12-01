// The sliding thumb of <hp-seg> and <hp-range-tabs> (spec 43, Controls 3): the track is a well, the chosen option is one raised thumb that sits over it on the first paint and
// slides to a new choice, with one `selection` haptic for a change the person makes. The Air tab has both controls: the purifier's mode group in the room's card (Automagic, Manual)
// and the Day, Week and Month tabs in its header.
import type {Locator} from '@playwright/test';
import {test, expect, phoneOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});

const pane = (house: House) => house.root().locator('#pane-air hp-air-pane');
const modes = (house: House) => pane(house).locator('hp-air-detail hp-air-room hp-seg').first();
// on a phone the pane's header holds the tabs; on a tablet the detail's own does (the pane's is not shown)
const tabs = (house: House) =>
  pane(house)
    .locator('hp-range-tabs')
    .filter({has: house.page.locator('[role="tab"]:visible')})
    .first();

const openTab = async (house: House) => {
  if (house.page.viewportSize()!.width < 700) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="air"] button').click();
  } else await house.tab('air');
  await expect(pane(house).locator('hp-air-detail')).toBeVisible();
};

// where the thumb of a group is, and where its chosen option is, both in the page's pixels
const boxes = (group: Locator, chosen: string) =>
  group.evaluate((host, selector) => {
    const root = host.shadowRoot!;
    const rect = (el: Element) => {
      const {x, y, width, height} = el.getBoundingClientRect();
      return {x, y, width, height};
    };
    return {thumb: rect(root.querySelector('.thumb')!), option: rect(root.querySelector(selector)!)};
  }, chosen);

const sits = async (group: Locator, chosen: string) => {
  await expect
    .poll(async () => {
      const {thumb, option} = await boxes(group, chosen);
      return [thumb.x - option.x, thumb.y - option.y, thumb.width - option.width, thumb.height - option.height].map(
        n => (Math.abs(n) <= 1 ? 0 : Math.round(n)), // the offsets are whole pixels, the options may not be
      );
    })
    .toEqual([0, 0, 0, 0]);
};

const haptics = (house: House) =>
  house.page.evaluate(() => {
    const w = window as unknown as {__haptics?: string[]};
    w.__haptics = [];
    window.addEventListener('haptic', e => w.__haptics!.push(String((e as CustomEvent).detail)));
  });
const felt = (house: House) => house.page.evaluate(() => (window as unknown as {__haptics: string[]}).__haptics);

test.describe('under Liquid Glass', () => {
  test.beforeEach(async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await openTab(house);
  });

  test('the thumb is placed over the chosen option on the first paint, with no transition', async ({house}) => {
    await sits(modes(house), 'button[aria-checked="true"]');
    await sits(tabs(house), 'button[aria-selected="true"]');
    const running = await modes(house).evaluate(h => h.shadowRoot!.querySelector('.thumb')!.getAnimations().length);
    expect(running).toBe(0);
  });

  test('the track is the well and the thumb a raised element of its own, not a background on the button', async ({
    house,
  }) => {
    const look = await modes(house).evaluate(host => {
      const root = host.shadowRoot!;
      const track = getComputedStyle(root.querySelector('.seg')!);
      const thumb = getComputedStyle(root.querySelector('.thumb')!);
      const chosen = getComputedStyle(root.querySelector('button[aria-checked="true"]')!);
      const other = getComputedStyle(root.querySelector('button[aria-checked="false"] b')!);
      return {
        padding: track.paddingTop,
        trackShadow: track.boxShadow,
        thumbShadow: thumb.boxShadow,
        thumbPosition: thumb.position,
        chosenBackground: chosen.backgroundColor,
        chosenWeight: getComputedStyle(root.querySelector('button[aria-checked="true"] b')!).fontWeight,
        otherWeight: other.fontWeight,
      };
    });
    expect(look.padding).toBe('4px');
    expect(look.trackShadow).not.toBe('none');
    expect(look.thumbShadow).not.toBe('none');
    expect(look.thumbPosition).toBe('absolute');
    expect(look.chosenBackground).toBe('rgba(0, 0, 0, 0)');
    expect(Number(look.chosenWeight)).toBeGreaterThan(Number(look.otherWeight));
  });

  test('a click slides the thumb to the option, over 200 ms, and asks for one selection haptic', async ({house}) => {
    await haptics(house);
    const group = modes(house);
    await group.getByRole('radio', {name: 'Manual'}).click();
    await expect(group.getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    await sits(group, 'button[aria-checked="true"]');
    expect(await felt(house)).toEqual(['selection']);
    // a tap on the option already chosen is not a change: no second haptic
    await group.getByRole('radio', {name: 'Manual'}).click();
    expect(await felt(house)).toEqual(['selection']);
  });

  test('the thumb transitions its translate and width over 200 ms', async ({house}) => {
    const group = modes(house);
    const timing = await group.evaluate(host => {
      const thumb = host.shadowRoot!.querySelector<HTMLElement>('.thumb')!;
      const css = getComputedStyle(thumb);
      return {property: css.transitionProperty, duration: css.transitionDuration};
    });
    expect(timing.property).toContain('translate');
    expect(timing.property).toContain('width');
    expect(timing.duration.split(',')[0].trim()).toBe('0.2s');
  });

  test('the arrow keys move the choice and the thumb with it', async ({house}) => {
    await haptics(house);
    const group = modes(house);
    await group.getByRole('radio', {name: 'Automagic'}).focus();
    await house.page.keyboard.press('ArrowRight');
    await expect(group.getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    await sits(group, 'button[aria-checked="true"]');
    await house.page.keyboard.press('ArrowLeft');
    await expect(group.getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
    await sits(group, 'button[aria-checked="true"]');
    expect(await felt(house)).toEqual(['selection', 'selection']);
  });

  test('the range tabs have the same well and thumb: a tap on Week slides it there with one haptic', async ({
    house,
  }) => {
    await haptics(house);
    const group = tabs(house);
    await group.locator('[role="tab"]', {hasText: 'Week'}).click();
    await expect(group.locator('[aria-selected="true"]')).toHaveText('Week');
    await sits(group, 'button[aria-selected="true"]');
    expect(await felt(house)).toEqual(['selection']);
    const well = await group.evaluate(h => getComputedStyle(h.shadowRoot!.querySelector('.tabs')!).paddingTop);
    expect(well).toBe('4px');
  });

  test('a tone tints the thumb with the wash and the chosen words keep 4.5:1 over it', async ({house}) => {
    const group = modes(house);
    await group.evaluate(host => {
      (host as HTMLElement & {tone: string}).tone = 'var(--c-ev)';
    });
    const result = await group.evaluate(host => {
      const root = host.shadowRoot!;
      const thumb = root.querySelector<HTMLElement>('.thumb')!;
      const probe = document.createElement('canvas').getContext('2d', {willReadFrequently: true})!;
      const rgb = (css: string) => {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = '#000';
        probe.fillStyle = css;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
      };
      const style = getComputedStyle(host);
      const tone = rgb(style.getPropertyValue('--c-ev'));
      const base = rgb(style.getPropertyValue('--seg-thumb'));
      const fg = rgb(getComputedStyle(root.querySelector('button[aria-checked="true"] b')!).color);
      // the wash's strongest end: the tone at 55% over the thumb
      const mix = base.map((c, i) => c * 0.45 + tone[i] * 0.55);
      const lum = (c: number[]) => {
        const [r, g, b] = c.map(v => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [hi, lo] = [lum(mix), lum(fg)].sort((a, b) => b - a);
      return {
        tone: thumb.style.getPropertyValue('--hp-tone'),
        wash: thumb.style.getPropertyValue('--hp-wash'),
        ratio: (hi + 0.05) / (lo + 0.05),
      };
    });
    expect(result.tone).toBe('var(--c-ev)');
    expect(result.wash).toBe('55%');
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
  });

  test('Reduce Transparency makes the thumb and the track opaque', async ({house}) => {
    // Playwright's emulateMedia has no reducedTransparency: ask Chromium directly (as car.spec.ts does)
    const cdp = await house.page.context().newCDPSession(house.page);
    await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
    const alpha = await modes(house).evaluate(host => {
      const root = host.shadowRoot!;
      const solid = (el: Element) => {
        const bg = getComputedStyle(el).backgroundColor;
        const a = bg.match(/rgba?\(([^)]+)\)/)![1].split(/[ ,/]+/);
        return a.length > 3 ? Number(a[3]) : 1;
      };
      return {track: solid(root.querySelector('.seg')!), thumb: solid(root.querySelector('.thumb')!)};
    });
    expect(alpha).toEqual({track: 1, thumb: 1});
  });
});

test.describe('with Reduce Motion', () => {
  test('the thumb jumps: it has no transition and runs no animation', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    await openTab(house);
    const group = modes(house);
    await group.getByRole('radio', {name: 'Manual'}).click();
    await expect(group.getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    const state = await group.evaluate(host => {
      const thumb = host.shadowRoot!.querySelector('.thumb')!;
      return {running: thumb.getAnimations().length, duration: getComputedStyle(thumb).transitionDuration};
    });
    expect(state.running).toBe(0);
    expect(state.duration).toBe('0s');
    await sits(group, 'button[aria-checked="true"]');
  });
});

test.describe('under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

  test('the connected group is unchanged: no thumb, the chosen button is drawn on primary', async ({house}) => {
    await openTab(house);
    const look = await modes(house).evaluate(host => {
      const root = host.shadowRoot!;
      const thumb = root.querySelector('.thumb');
      const chosen = root.querySelector('button[aria-checked="true"]')!;
      return {
        thumb: thumb ? getComputedStyle(thumb).display : 'none',
        well: root.querySelector('.seg')!.classList.contains('sink'),
        background: getComputedStyle(chosen).backgroundColor,
      };
    });
    expect(look.thumb).toBe('none');
    expect(look.well).toBe(false);
    expect(look.background).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('a change still asks for the haptic', async ({house}) => {
    await openTab(house);
    await haptics(house);
    await modes(house).getByRole('radio', {name: 'Manual'}).click();
    expect(await felt(house)).toEqual(['selection']);
  });
});

test('the phone keeps the thumb over the chosen tab when the pill takes the header width', async ({house}) => {
  phoneOnly();
  await house.page.emulateMedia({reducedMotion: 'no-preference'});
  await openTab(house);
  await sits(tabs(house), 'button[aria-selected="true"]');
});
