// TEMPORARY probe for #1011, removed after
import type {Locator} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}, reducedMotion: 'no-preference'});

const sample = (target: Locator) =>
  target.evaluate(el => {
    const chain: string[] = [];
    const r = el.getBoundingClientRect();
    let root: Document | ShadowRoot = document;
    for (let i = 0; i < 6; i++) {
      const list = (root as Document).elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      chain.push(
        list
          .slice(0, 3)
          .map(e => e.localName + (e.className ? '.' + e.className : ''))
          .join('>'),
      );
      const top = list[0];
      if (top?.shadowRoot) root = top.shadowRoot;
      else break;
    }
    return {
      active: el.matches(':active'),
      hover: el.matches(':hover'),
      focus: el.matches(':focus'),
      transform: getComputedStyle(el).transform,
      transition: getComputedStyle(el).transitionProperty + ' ' + getComputedStyle(el).transitionDuration,
      chain,
    };
  });

for (const paused of [true, false]) {
  test(`scene pill press, clock ${paused ? 'paused' : 'running'}`, async ({house}: {house: House}) => {
    await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile').first()).toBeVisible();
    if (paused)
      await expect(async () => house.clock.pauseAt(await house.page.evaluate(() => Date.now() + 500))).toPass();
    const pill = house.root().locator('#hscenes hp-scene-tiles .scenetile').first();
    await pill.scrollIntoViewIfNeeded();
    const box = (await pill.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const log: unknown[] = [];
    log.push(['before', await sample(pill)]);
    await house.page.mouse.move(x, y);
    log.push(['hover', await sample(pill)]);
    await house.page.mouse.down();
    for (let i = 0; i < 6; i++) {
      log.push([`down+${i}`, await sample(pill)]);
      await house.page.waitForTimeout(100).catch(() => undefined);
    }
    await house.page.mouse.up();
    console.log(`PROBE paused=${paused} ${JSON.stringify(log)}`);
    // a pointerdown listener on the pill: does :active then hold?
    await pill.evaluate(el => el.addEventListener('touchstart', () => undefined, {passive: true}));
    await house.page.mouse.move(2, 2);
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.page.waitForTimeout(200).catch(() => undefined);
    console.log(`PROBE2 paused=${paused} ${JSON.stringify(await sample(pill))}`);
    await house.page.mouse.up();
    expect(true).toBe(true);
  });
}
