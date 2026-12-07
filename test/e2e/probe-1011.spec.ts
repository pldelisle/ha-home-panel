// TEMPORARY probe for #1011, removed after
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}, reducedMotion: 'no-preference'});

// holds the mouse on a target for ~600 ms, records :active every 20 ms and the events it and the document hear
const hold = (house: House, mode: 'pill' | 'plain' | 'shadow-plain') =>
  house.page.evaluate(async mode => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const find = (root: any, sel: string): HTMLElement | null => {
      const direct = root.querySelector(sel);
      if (direct) return direct;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const f = find(el.shadowRoot, sel);
          if (f) return f;
        }
      }
      return null;
    };
    let el: HTMLElement;
    if (mode === 'pill') el = find(document, '#hscenes hp-scene-tiles .scenetile')!;
    else {
      el = document.createElement('button');
      el.textContent = 'plain';
      el.style.cssText =
        'position:fixed;left:20px;top:200px;width:200px;height:80px;z-index:99999;transition:transform .12s';
      const st = document.createElement('style');
      st.textContent = '.pp:active{transform:scale(.97)}';
      el.className = 'pp';
      if (mode === 'plain') {
        document.body.append(st, el);
      } else {
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:20px;top:200px;z-index:99999';
        const sr = host.attachShadow({mode: 'open'});
        sr.append(st, el);
        document.body.append(host);
      }
    }
    (window as unknown as {pp: HTMLElement}).pp = el;
    return {}; // positions are read by the caller
  }, mode);

const probe = (house: House, mode: 'pill' | 'plain' | 'shadow-plain') =>
  test(`hold ${mode}`, async () => undefined) && mode;
void probe;

for (const mode of ['pill', 'plain', 'shadow-plain'] as const) {
  test(`:active held on ${mode}`, async ({house}) => {
    await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile').first()).toBeVisible();
    await hold(house, mode);
    const pp = house.page.locator('body'); // placeholder so the page is used
    void pp;
    const r = await house.page.evaluate(() => {
      const el = (window as unknown as {pp: HTMLElement}).pp;
      el.scrollIntoView({block: 'center'});
      const b = el.getBoundingClientRect();
      return {x: b.x + b.width / 2, y: b.y + b.height / 2};
    });
    await house.page.evaluate(() => {
      const w = window as unknown as {pp: HTMLElement; ev: string[]; t0: number};
      w.ev = [];
      w.t0 = performance.now();
      const log = (e: Event) =>
        w.ev.push(`${Math.round(performance.now() - w.t0)}:${e.type}@${(e.target as HTMLElement)?.localName}`);
      for (const t of [
        'pointerdown',
        'pointerup',
        'pointercancel',
        'mousedown',
        'mouseup',
        'contextmenu',
        'dragstart',
        'selectstart',
        'focusin',
        'focusout',
        'blur',
        'click',
        'lostpointercapture',
        'gotpointercapture',
        'touchstart',
        'touchcancel',
      ])
        window.addEventListener(t, log, true);
    });
    await house.page.mouse.move(r.x, r.y);
    await house.page.mouse.down();
    const samples: string[] = [];
    for (let i = 0; i < 30; i++) {
      samples.push(
        await house.page.evaluate(() => {
          const w = window as unknown as {pp: HTMLElement; t0: number};
          return `${Math.round(performance.now() - w.t0)}:${w.pp.matches(':active') ? 'A' : '-'}${w.pp.matches(':hover') ? 'H' : '-'}${w.pp.matches(':focus') ? 'F' : '-'}`;
        }),
      );
      await house.page.waitForTimeout(20);
    }
    const ev = await house.page.evaluate(() => (window as unknown as {ev: string[]}).ev);
    await house.page.mouse.move(2, 2);
    await house.page.mouse.up();
    console.log(`PROBE ${mode} samples=${samples.join(' ')} events=${ev.join(' ')}`);
    expect(true).toBe(true);
  });
}
