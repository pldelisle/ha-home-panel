import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openKit, tile} from './device-tile';
import {openOfficeSheet} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

test.skip('PROBE wheel', async ({house}) => {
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

test.skip('PROBE slide', async ({house}) => {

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
  const rect0 = await el.evaluate(e => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, h: innerHeight, sy: scrollY, vh: document.documentElement.clientHeight}; });
  console.log('PROBE-RECT', test.info().project.name, JSON.stringify(rect0));
  for (const scroll of [false, true]) for (const [from, to] of [[0.4, 0.9], [0.9, 0.2]]) {
    if (scroll) await el.scrollIntoViewIfNeeded();
    const out = await el.evaluate(async (e: any, [from, to]: number[]) => {
      const wash = () => e.shadowRoot.querySelector('.wash.fill') as HTMLElement;
      e.level = from;
      await e.updateComplete;
      await new Promise(r => setTimeout(r, 700));
      const w0 = wash().getBoundingClientRect().width;
      const t0 = performance.now();
      e.level = to;
      await e.updateComplete;
      await new Promise(requestAnimationFrame);
      const first = {w: wash().getBoundingClientRect().width, dt: Math.round(performance.now() - t0)};
      const frames: any[] = [];
      for (let i = 0; i < 40; i++) {
        await new Promise(requestAnimationFrame);
        const a = wash().getAnimations().find((x: any) => x.transitionProperty === 'width') as any;
        frames.push([Math.round(performance.now() - t0), Math.round(wash().getBoundingClientRect().width), a ? Math.round((a.effect.getComputedTiming().progress ?? -1) * 100) : null, a ? a.startTime : null, a ? a.pending : null]);
        if (frames.length > 3 && frames.at(-1)[1] === Math.round(w0 / from * to)) break;
      }
      return {w0, first, frames: frames.map(f => f.join('/')).join(' ')};
    }, [from, to]);
    console.log('PROBE-FILL', test.info().project.name, scroll, from, to, JSON.stringify(out));
  }
});
