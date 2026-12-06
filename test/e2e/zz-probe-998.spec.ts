import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openKit, tile} from './device-tile';
import {openOfficeSheet} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

test('PROBE wheel', async ({house}) => {
  await house.setState('switch.adaptive_lighting_office_adapt_color', {state: 'off'});
  await house.setState('light.office_1', {attributes: {color_mode: 'hs', hs_color: [240, 100], rgb_color: [0, 0, 255]}});
  await openOfficeSheet(house);
  const w = house.root().locator('#lsheet hp-colour-row [data-l="wheel"]');
  const box = (await w.boundingBox())!;
  await w.evaluate(el => {
    (window as any).__ev = [];
    for (const t of ['pointerdown', 'pointermove', 'pointerup'])
      el.addEventListener(t, e => {
        const p = e as PointerEvent;
        const r = el.getBoundingClientRect();
        (window as any).__ev.push({t, cx: p.clientX, cy: p.clientY, rx: r.left, ry: r.top, rw: r.width, rh: r.height});
      });
  });
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await house.page.mouse.move(x + box.width / 4, y);
  await house.page.mouse.down();
  await house.page.mouse.move(x + box.width / 4, y + 1);
  await house.page.mouse.move(x + box.width / 4, y);
  await house.page.mouse.up();
  const ev = await house.page.evaluate(() => (window as any).__ev);
  console.log('PROBE-WHEEL', test.info().project.name, JSON.stringify({box, x, y, ev}));
});

test('PROBE slide', async ({house}) => {
  test.skip(!test.info().project.name.startsWith('phone'));
  await house.tab('climate');
  await house.setState('climate.bedroom', {attributes: {temperature: 20}});
  const tl = house.root().locator('#pane-climate hp-dashboard-pane hp-device-tile[data-key="bedroom"]');
  await expect(tl.locator('.state')).toHaveText('20°');
  await tl.scrollIntoViewIfNeeded();
  const box = (await tl.boundingBox())!;
  await tl.evaluate(el => {
    (window as any).__ev = [];
    for (const t of ['pointerdown', 'pointermove', 'pointerup'])
      el.shadowRoot!.querySelector('.dt')!.addEventListener(t, e => {
        const p = e as PointerEvent;
        (window as any).__ev.push({t, cx: p.clientX, cy: p.clientY});
      });
  });
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.5;
  await house.page.mouse.move(x, y);
  await house.page.mouse.down();
  await house.page.mouse.move(x + 14, y, {steps: 3});
  await house.page.mouse.move(x + 14 + box.width * 0.08, y, {steps: 8});
  await house.page.mouse.up();
  await house.page.waitForTimeout(300);
  const ev = await house.page.evaluate(() => (window as any).__ev);
  console.log('PROBE-SLIDE', test.info().project.name, JSON.stringify({box, x, y, ev, text: await tl.locator('.state').textContent()}));
});

test('PROBE fill', async ({house}) => {
  await house.page.emulateMedia({reducedMotion: 'no-preference'});
  const kit = await openKit(house);
  const el = tile(kit, '#slide-tile');
  const out = await el.evaluate(async (e: any) => {
    const log: any[] = [];
    const wash = () => e.shadowRoot.querySelector('.wash.fill') as HTMLElement;
    const cs = getComputedStyle(wash());
    log.push({start: wash().getBoundingClientRect().width, level: e.level, td: cs.transitionDuration, tp: cs.transitionProperty, cw: cs.width, pm: matchMedia('(prefers-reduced-motion: reduce)').matches});
    e.level = 0.9;
    await e.updateComplete;
    log.push({afterUpdate: true, anims: wash().getAnimations().map(a => `${a.constructor.name}:${(a as any).transitionProperty}:${a.playState}:${a.currentTime}`), inline: wash().getAttribute('style')});
    await new Promise(requestAnimationFrame);
    log.push({raf1w: wash().getBoundingClientRect().width, anims: wash().getAnimations().map(a => `${(a as any).transitionProperty}:${a.playState}:${a.currentTime}`), tl: document.timeline.currentTime, now: performance.now()});
    for (let i = 0; i < 25; i++) {
      await new Promise(requestAnimationFrame);
      log.push({i, w: Math.round(wash().getBoundingClientRect().width * 10) / 10, tl: document.timeline.currentTime, now: Math.round(performance.now())});
    }
    return log;
  });
  console.log('PROBE-FILL', test.info().project.name, JSON.stringify(out));
  // variant 2: force a style flush with a different level first, then change
  const out2 = await el.evaluate(async (e: any) => {
    const wash = () => e.shadowRoot.querySelector('.wash.fill') as HTMLElement;
    e.level = 0.2;
    await e.updateComplete;
    await new Promise(r => setTimeout(r, 800));
    const before = wash().getBoundingClientRect().width;
    e.level = 0.9;
    await e.updateComplete;
    const sync = wash().getBoundingClientRect().width;
    await new Promise(requestAnimationFrame);
    const raf = wash().getBoundingClientRect().width;
    await new Promise(r => setTimeout(r, 60));
    const t60 = wash().getBoundingClientRect().width;
    return {before, sync, raf, t60, anims: wash().getAnimations().length};
  });
  console.log('PROBE-FILL2', test.info().project.name, JSON.stringify(out2));
});
