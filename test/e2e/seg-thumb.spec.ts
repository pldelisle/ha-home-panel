// The sliding thumb of <hp-seg> and <hp-range-tabs> (spec 43, Controls 3): the track is a well, the chosen option is one raised thumb that sits over it on the first paint and
// slides to a new choice, with one `selection` haptic for a change the person makes. The Air page has both controls: the purifier's mode group on the room's card (Automagic, Manual)
// and the Day, Week and Month tabs in the sheet the outside card opens.
import type {Locator} from '@playwright/test';
import {test, expect, chromiumOnly, phoneOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});

const pane = (house: House) => house.root().locator('#pane-air hp-air-pane');
const modes = (house: House) => house.root().locator('#pane-air hp-air-item hp-air-controls hp-seg').first();
// the range tabs are the outside sheet's: a tap on the outside card opens it
const tabs = async (house: House) => {
  await house.root().locator('#pane-air hp-air-item[data-key="air:outside"] button.tap').click();
  const range = pane(house).locator('hp-air-outside hp-range-tabs');
  await expect(range.locator('[role="tab"]').first()).toBeVisible();
  return range;
};

const openTab = async (house: House) => {
  if (house.page.viewportSize()!.width < 700) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="air"] button').click();
  } else await house.tab('air');
  await expect(modes(house)).toBeVisible();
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
    await sits(await tabs(house), 'button[aria-selected="true"]');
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

  test('a new choice slides the thumb all the way, in the group and in the range tabs, even when the group reflows', async ({
    house,
  }) => {
    // a slide that runs to its end says so (`transitionend` on `translate`); a placement in the middle of it would cancel it, and the thumb would jump
    const watch = async (group: Locator, chosen: string) => {
      await sits(group, chosen);
      await group.evaluate(host => {
        const thumb = host.shadowRoot!.querySelector<HTMLElement>('.thumb')!;
        const w = window as unknown as {__ended: number};
        w.__ended = 0;
        thumb.addEventListener('transitionend', e => {
          if (e.propertyName === 'translate') w.__ended += 1;
        });
      });
    };
    const ended = () => house.page.evaluate(() => (window as unknown as {__ended: number}).__ended);
    // Air's Manual brings the speed beside the modes, so the group narrows while the thumb slides
    const group = modes(house);
    await watch(group, 'button[aria-checked="true"]');
    await group.getByRole('radio', {name: 'Manual'}).click();
    await sits(group, 'button[aria-checked="true"]');
    await expect.poll(ended).toBeGreaterThan(0);
    const range = await tabs(house);
    await watch(range, 'button[aria-selected="true"]');
    await range.locator('[role="tab"]', {hasText: 'Month'}).click();
    await sits(range, 'button[aria-selected="true"]');
    await expect.poll(ended).toBeGreaterThan(0);
  });

  test('a group taken out of the page and put back keeps its thumb over the chosen option, with no error', async ({
    house,
  }) => {
    const group = modes(house);
    await sits(group, 'button[aria-checked="true"]');
    // out of the tree, the owner's value changes (the host still renders): nothing is measured or observed, and nothing throws
    const before = await group.evaluate(async host => {
      const thumb = host.shadowRoot!.querySelector<HTMLElement>('.thumb')!;
      const place = thumb.style.translate;
      const parent = host.parentNode!;
      const next = host.nextSibling;
      host.remove();
      const seg = host as HTMLElement & {value: string; options: {value: string}[]};
      seg.value = seg.options.find(o => o.value !== seg.value)!.value;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const untouched = thumb.style.translate === place;
      parent.insertBefore(host, next);
      return untouched;
    });
    expect(before).toBe(true);
    await expect(group.getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    await sits(group, 'button[aria-checked="true"]');
    expect(house.errors).toEqual([]);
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
    const group = await tabs(house);
    await group.locator('[role="tab"]', {hasText: 'Week'}).click();
    await expect(group.locator('[aria-selected="true"]')).toHaveText('Week');
    await sits(group, 'button[aria-selected="true"]');
    expect(await felt(house)).toEqual(['selection']);
    const well = await group.evaluate(h => getComputedStyle(h.shadowRoot!.querySelector('.tabs')!).paddingTop);
    expect(well).toBe('4px');
  });

  test('Reduce Transparency makes the thumb and the track opaque', async ({house}) => {
    // Playwright's emulateMedia has no reducedTransparency: ask Chromium directly (as car.spec.ts does)
    chromiumOnly('Playwright has no reduced transparency in any engine, so the test asks Chromium through CDP');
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
  await sits(await tabs(house), 'button[aria-selected="true"]');
});

// The chosen words over a toned thumb keep 4.5:1 against the wash's strongest end (the tone at 55% over the thumb), in both themes and for the panel's tones: the car's
// `--c-ev`, `--c-heat`, and the heat pump's heat and cool hues (the tile washes' colours read opaque, a harder case than the washes themselves)
const TONES = ['--c-ev', '--c-heat', '--tile-wash-heat', '--tile-wash-cool'];
for (const theme of ['light', 'dark'] as const) {
  test.describe(`a toned thumb in the ${theme} theme`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, theme}});

    for (const token of TONES) {
      test(`${token} tints the thumb with the wash and the chosen words keep 4.5:1 over it`, async ({house}) => {
        await openTab(house);
        const group = modes(house);
        await group.evaluate((host, t) => {
          (host as HTMLElement & {tone: string}).tone = `var(${t})`;
        }, token);
        const result = await group.evaluate((host, t) => {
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
          const tone = rgb(style.getPropertyValue(t));
          // the colour under the wash: the thumb's background colour (its last layer)
          const base = rgb(getComputedStyle(thumb).backgroundColor);
          const fg = rgb(getComputedStyle(root.querySelector('button[aria-checked="true"] b')!).color);
          const mix = base.map((c, i) => c * 0.45 + tone[i] * 0.55);
          const lum = (c: number[]) => {
            const [r, g, b] = c.map(v => {
              const x = v / 255;
              return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const [hi, lo] = [lum(mix), lum(fg)].sort((a, b) => b - a);
          return {
            theme: host.getAttribute('data-theme'),
            tone: thumb.style.getPropertyValue('--hp-tone'),
            wash: thumb.style.getPropertyValue('--hp-wash'),
            ratio: (hi + 0.05) / (lo + 0.05),
          };
        }, token);
        expect(result.theme).toBe(theme);
        expect(result.tone).toBe(`var(${token})`);
        expect(result.wash).toBe('55%');
        expect(result.ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
}
