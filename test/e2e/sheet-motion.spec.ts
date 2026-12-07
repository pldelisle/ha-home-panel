// How a sheet and a dialog come and go under Liquid Glass (spec 43, Controls 8): a tablet's sheet grows out of the tile that opened it and goes back into it, or rises when it has none;
// a phone's slides up and follows a drag down (closes past 40% of its height, settles back under it); a dialog rises; under Reduce Motion nothing is played.
// The Web Animations API is read through a recorder on `Element.prototype.animate`, which keeps each animation's keyframes and timing when it starts (an animation that has ended is not in `getAnimations()`).
import {test, expect, tabletOnly, phoneOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {OFFICE_TILE, openOfficeSheet} from './lights';
import {ASK_CFG, askButton, askField, openAsk, withAsk} from './ask';

interface Recorded {
  tag: string;
  cls: string;
  pseudo: string | null;
  duration: number;
  easing: string;
  fill: string;
  keyframes: {transform?: string; opacity?: string; borderRadius?: string; transformOrigin?: string}[];
}

/** starts recording every animation a script starts, and returns what was recorded since */
const record = (house: House) =>
  house.page.evaluate(() => {
    const w = window as unknown as {__anims: unknown[]; __animate?: typeof Element.prototype.animate};
    w.__anims = [];
    // the browser's own, kept once, so a second recording does not wrap the first and `restore` can put it back
    w.__animate ??= Element.prototype.animate; // eslint-disable-line @typescript-eslint/unbound-method
    const original: (this: Element, keyframes: Keyframe[], options?: KeyframeAnimationOptions) => Animation =
      w.__animate;
    Element.prototype.animate = function (this: Element, keyframes, options) {
      const a = original.call(this, keyframes as Keyframe[], options as KeyframeAnimationOptions);
      const o = typeof options === 'number' ? {duration: options} : (options ?? {});
      w.__anims.push({
        tag: this.localName,
        cls: this.className,
        pseudo: o.pseudoElement ?? null,
        duration: Number(o.duration),
        easing: String(o.easing ?? 'linear').replace(/(?<![\d])\./g, '0.'), // the build writes .32 for 0.32
        fill: String(o.fill ?? 'none'),
        keyframes: (a.effect as KeyframeEffect).getKeyframes().map(k => ({...k})),
      });
      return a;
    };
  });
// each test has its own page, so the recorder dies with it; it is still taken off, so nothing after the test runs through it
test.afterEach(async ({page}) => {
  if (page.isClosed()) return;
  await page.evaluate(() => {
    const w = window as unknown as {__animate?: typeof Element.prototype.animate};
    if (w.__animate) Element.prototype.animate = w.__animate;
  });
});

const recorded = (house: House) => house.page.evaluate(() => (window as unknown as {__anims: Recorded[]}).__anims);

/** the numbers of `translate(Xpx, Ypx) scale(sx, sy)` */
const flip = (transform: string) => {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\((-?[\d.]+), (-?[\d.]+)\)/.exec(transform);
  if (!m) throw new Error(`not a flip: ${transform}`);
  const [tx, ty, sx, sy] = m.slice(1).map(Number) as [number, number, number, number];
  return {tx, ty, sx, sy};
};

/** where the sheet's box would be if the transform were on it (the panel's own box is where it ends) */
const mapped = (panel: {x: number; y: number; width: number; height: number}, transform: string) => {
  const f = flip(transform);
  return {x: panel.x + f.tx, y: panel.y + f.ty, width: panel.width * f.sx, height: panel.height * f.sy};
};

const near = (got: {x: number; y: number; width: number; height: number}, want: typeof got) => {
  for (const k of ['x', 'y', 'width', 'height'] as const)
    expect(Math.abs(got[k] - want[k]), `${k}`).toBeLessThanOrEqual(2);
};

const panelOf = (house: House, sheet: string) => house.root().locator(`${sheet} .panel`);

/** the office tile's box once the page has stopped moving (a tab that has just come in may still be sliding or settling), the box the host measures at the tap; the Lights page is a dashboard of larger tiles
 * (Dashboards 5), so the Office is scrolled to first, as the tap that opens its sheet scrolls to it */
const stillTile = async (house: House) => {
  const tile = house.root().locator(`${OFFICE_TILE}:visible hp-device-tile`);
  await tile.scrollIntoViewIfNeeded();
  await tile.evaluate(
    el =>
      new Promise<void>(done => {
        let last = '';
        let same = 0;
        const look = () => {
          const r = el.getBoundingClientRect();
          const now = `${r.x},${r.y},${r.width},${r.height}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 5) done();
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
  return (await tile.boundingBox())!;
};

test.describe('on a tablet', () => {
  test.beforeEach(() => tabletOnly());
  test.use({reducedMotion: 'no-preference', houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test("a room tile's sheet grows out of the tile: its first keyframe maps the sheet onto the tile, and it ends as itself", async ({
    house,
  }) => {
    await house.tab('lights');
    await record(house);
    const tile = await stillTile(house);
    await openOfficeSheet(house);
    const grow = (await recorded(house)).find(
      a => a.cls.includes('panel') && a.keyframes[0]?.transform?.includes('scale'),
    )!;
    expect(grow, 'the panel grows').toBeDefined();
    expect(grow.keyframes[0].transformOrigin?.split(' ').sort(), 'the sheet grows from the tile’s top left').toEqual([
      'left',
      'top',
    ]); // Chromium says `left top`, WebKit `top left`
    expect(grow.keyframes[1].transform).toBe('none');
    expect(grow.duration, 'over the morph token').toBe(300);
    expect(grow.easing).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
    const panel = panelOf(house, '#sh-light');
    await panel.evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    near(mapped((await panel.boundingBox())!, grow.keyframes[0].transform!), tile);
    expect(Number.parseFloat(grow.keyframes[0].borderRadius!), "the tile's corner").toBeGreaterThan(0);
  });

  test("a room tile's sheet goes back into the tile at Done, and is taken away once it has", async ({house}) => {
    await house.tab('lights');
    const tile = await stillTile(house);
    await openOfficeSheet(house);
    const panel = panelOf(house, '#sh-light');
    await panel.evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    const box = (await panel.boundingBox())!;
    await record(house);
    await house.root().locator('#sh-light .ldone').click();
    await expect(house.root().locator('hp-light-sheet')).toHaveCount(0);
    const back = (await recorded(house)).filter(a => a.cls.includes('panel')).at(-1)!;
    expect(back.duration, 'half of the grow').toBe(150);
    expect(back.keyframes[0].transform).toBe('none');
    near(mapped(box, back.keyframes[1].transform!), tile);
  });

  test('the scrim fades in over the expand token', async ({house}) => {
    await house.tab('lights');
    await record(house);
    await openOfficeSheet(house);
    // the scrim is the `.sheet` (the light sheet fills a tablet's screen under Liquid Glass, spec 44: `sheet full`), not its panel
    const scrim = (await recorded(house)).find(a => /^sheet\b/.test(a.cls))!;
    expect(scrim, 'the scrim fades').toBeDefined();
    expect(scrim.duration).toBe(200);
  });
});

test.describe('on a tablet, from the header', () => {
  test.beforeEach(() => tabletOnly());
  test.use({reducedMotion: 'no-preference', houseOpts: {cfg: ASK_CFG, time: AFTERNOON}});

  test('the Ask sheet grows out of the header button and goes back into it in half the time, then it is hidden', async ({
    house,
  }) => {
    await withAsk(house);
    await record(house);
    const button = (await askButton(house).boundingBox())!;
    await openAsk(house);
    const panel = panelOf(house, 'hp-ask-sheet');
    const opened = (await recorded(house)).find(
      a => a.cls.includes('panel') && a.keyframes[0]?.transform?.includes('scale'),
    )!;
    expect(opened, 'it grows').toBeDefined();
    await panel.evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    const box = (await panel.boundingBox())!;
    near(mapped(box, opened.keyframes[0].transform!), button);

    await house.root().locator('hp-ask-sheet .close').click();
    await expect(house.root().locator('hp-ask-sheet .sheet')).toBeHidden();
    const all = await recorded(house);
    const closed = all.filter(a => a.cls.includes('panel')).at(-1)!;
    expect(closed.duration, 'half of the grow').toBe(150);
    expect(closed.easing).toBe('cubic-bezier(0.4, 0, 1, 1)');
    expect(closed.fill).toBe('forwards');
    expect(closed.keyframes[0].transform).toBe('none');
    near(mapped(box, closed.keyframes[1].transform!), button);
    expect(all.filter(a => /^sheet\b/.test(a.cls)).at(-1)!.duration, 'the scrim leaves over the micro token').toBe(120);
  });

  test('when the tile it came from is off the screen, the sheet leaves by shrinking to 0.96 over the micro token', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    // the tile it came from is off the screen when it closes: the panel shrinks and fades instead
    await askButton(house).evaluate(b => (b.style.cssText += 'transition: none; transform: translateY(-500px)'));
    await record(house);
    await house.root().locator('hp-ask-sheet .close').click();
    await expect(house.root().locator('hp-ask-sheet .sheet')).toBeHidden();
    const closed = (await recorded(house)).filter(a => a.cls.includes('panel')).at(-1)!;
    expect(closed.keyframes[1].transform).toBe('scale(0.96)');
    expect(closed.duration).toBe(120);
    await expect(askField(house)).toBeHidden();
  });
});

test.describe('on a tablet, from nowhere', () => {
  test.beforeEach(() => tabletOnly());
  test.use({reducedMotion: 'no-preference', houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('a sheet opened from nowhere rises from 0.94 and 8 px, and leaves by shrinking to 0.96', async ({house}) => {
    await house.tab('lights');
    await house.page.waitForTimeout(1100); // a tap on the tab a moment ago is not what opened this
    await house.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await record(house);
    // asked by the page itself, with nothing tapped or focused: the Lights page is a dashboard, whose bar has no greeting, so the frame (`#app`, which hears the request) asks
    await house
      .root()
      .locator('#app')
      .evaluate(el =>
        el.dispatchEvent(
          new CustomEvent('sheet-request', {
            bubbles: true,
            composed: true,
            detail: {id: 'lights.room', detail: {key: 'office'}},
          }),
        ),
      );
    await expect(house.root().locator('#sh-light')).toBeVisible();
    const rise = (await recorded(house)).find(a => a.cls.includes('panel'))!;
    expect(rise.keyframes[0].transform).toBe('translateY(8px) scale(0.94)');
    expect(rise.keyframes[0].opacity).toBe('0');
    expect(rise.duration).toBe(200);
    expect(rise.easing).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
  });
});

test.describe('on a phone', () => {
  test.beforeEach(() => phoneOnly());
  test.use({reducedMotion: 'no-preference', houseOpts: {cfg: ASK_CFG}});

  // the phone's sheet here is the Ask sheet (More is a page, ADR 0069, and no sheet)
  const SHEET = 'hp-ask-sheet';
  // opens it and waits for its slide to end, so that the grabber is where it will stay
  const open = async (house: House) => {
    await withAsk(house);
    await openAsk(house);
    await expect(house.root().locator(SHEET).getByRole('dialog')).toBeVisible();
    await house
      .root()
      .locator(`${SHEET} .panel`)
      .evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
  };
  const sheetShown = (house: House) => house.root().locator(SHEET).getByRole('dialog');

  // drags the grabber down by a share of the panel's height in small, slow steps, and holds there a moment so that the release has no speed
  const dragBy = async (house: House, share: number, release = true) => {
    const panel = (await house.root().locator(`${SHEET} .panel`).boundingBox())!;
    const g = (await house.root().locator(`${SHEET} .grab`).boundingBox())!;
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await house.page.mouse.move(x, y + (panel.height * share * i) / 10);
      await house.page.waitForTimeout(30);
    }
    await house.page.waitForTimeout(150);
    if (release) await house.page.mouse.up();
  };

  test('it slides up over the slide token on the morph curve', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    const slide = await house
      .root()
      .locator(`${SHEET} .panel`)
      .evaluate(p => {
        const a = p.getAnimations()[0] as CSSAnimation;
        const frame = (a.effect as KeyframeEffect).getKeyframes()[0];
        return {name: a.animationName, duration: a.effect!.getTiming().duration, easing: frame.easing};
      });
    expect(slide).toEqual({name: 'sheet-slide', duration: 500, easing: 'cubic-bezier(0.32, 0.72, 0, 1)'});
  });

  test('a drag of 45% of its height closes it', async ({house}) => {
    await open(house);
    await dragBy(house, 0.45);
    await expect(sheetShown(house)).toBeHidden();
  });

  test('a drag of 20% settles back and it stays open', async ({house}) => {
    await open(house);
    await dragBy(house, 0.2);
    await house.page.waitForTimeout(500);
    await expect(sheetShown(house)).toBeVisible();
    await expect(house.root().locator(`${SHEET} .panel`)).toHaveCSS('transform', 'none');
  });

  // the pointer events of one stroke, sent together from the page: Playwright's mouse is too slow to be a flick (its moves are tens of milliseconds apart)
  test('a quick flick of a little way closes it, by the speed it is let go at', async ({house}) => {
    await open(house);
    await house
      .root()
      .locator(`${SHEET} .grab`)
      .evaluate(grab => {
        const send = (type: string, y: number) =>
          grab.dispatchEvent(
            new PointerEvent(type, {bubbles: true, composed: true, pointerId: 7, button: 0, clientX: 100, clientY: y}),
          );
        send('pointerdown', 400);
        for (const y of [410, 425, 440]) send('pointermove', y);
        send('pointerup', 440);
      });
    await expect(sheetShown(house)).toBeHidden();
  });

  test('it ticks once when the drag crosses the close point, and once again when it comes back', async ({house}) => {
    await open(house);
    await house.page.evaluate(() => {
      const w = window as unknown as {__haptics: string[]};
      w.__haptics = [];
      window.addEventListener('haptic', e => w.__haptics.push((e as CustomEvent<string>).detail));
    });
    await dragBy(house, 0.45, false);
    const ticks = () => house.page.evaluate(() => (window as unknown as {__haptics: string[]}).__haptics);
    expect(await ticks()).toEqual(['light']);
    const g = (await house.root().locator(`${SHEET} .grab`).boundingBox())!;
    await house.page.mouse.move(g.x + g.width / 2, g.y - 200, {steps: 10}); // back up, well above the close point
    await house.page.waitForTimeout(150);
    expect(await ticks()).toEqual(['light', 'light']);
    await house.page.mouse.up();
    await expect(sheetShown(house)).toBeVisible();
  });
});

test.describe('with Reduce Motion', () => {
  test.use({reducedMotion: 'reduce', houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('a sheet is there at once and gone at once: nothing is played, coming or going (spec 02)', async ({house}) => {
    await house.tab('lights');
    await record(house);
    await openOfficeSheet(house);
    expect(await recorded(house), 'nothing played as it opens').toEqual([]);
    const moving = await house
      .root()
      .locator('#sh-light')
      .evaluate(s =>
        s
          .getAnimations({subtree: true})
          .filter(a => {
            const frames = (a.effect as KeyframeEffect).getKeyframes();
            return (
              frames.some(k => k.transform !== undefined && k.transform !== 'none') ||
              (a as CSSAnimation).animationName === 'sheet-slide'
            );
          })
          .map(a => (a as CSSAnimation).animationName ?? 'script'),
      );
    expect(moving).toEqual([]);
    await house.root().locator('#sh-light .ldone').click();
    await expect(house.root().locator('hp-light-sheet')).toHaveCount(0);
    expect(await recorded(house), 'nothing played as it closes').toEqual([]);
  });
});
