// TEMPORARY probe for #1011, removed after
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}, reducedMotion: 'no-preference'});

const VARIANTS: Record<string, string> = {
  base: '',
  childrenPE: '.scenetile *{pointer-events:none !important}',
  tinyScale: '.scenetile:active{transform:scale(0.999) !important}',
  translate: '.scenetile:active{transform:translateY(1px) !important}',
  noGlass:
    '.app.gl .scenetile{background:#888 !important;box-shadow:none !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important}',
};

for (const [name, css] of Object.entries(VARIANTS)) {
  test(`:active on the pill, ${name}`, async ({house}: {house: House}) => {
    await expect(house.root().locator('#hhome hp-glance-tile hp-device-tile').first()).toBeVisible();
    const pill = house.root().locator('#hscenes hp-scene-tiles .scenetile').first();
    await pill.scrollIntoViewIfNeeded();
    await pill.evaluate(
      (el, [css, name]) => {
        const sr = el.getRootNode() as ShadowRoot;
        if (css) {
          const st = document.createElement('style');
          st.textContent = css;
          sr.append(st);
        }
        const w = window as unknown as {ev: string[]; t0: number; pp: HTMLElement};
        w.pp = el as HTMLElement;
        w.ev = [];
        w.t0 = performance.now();
        const log = (s: string) => w.ev.push(`${Math.round(performance.now() - w.t0)}:${s}`);
        for (const t of [
          'transitionrun',
          'transitionstart',
          'transitionend',
          'transitioncancel',
          'mouseover',
          'mouseout',
          'mouseenter',
          'mouseleave',
          'pointerover',
          'pointerout',
          'pointerenter',
          'pointerleave',
          'mousemove',
          'pointermove',
        ])
          el.addEventListener(t, e =>
            log(`${t}:${(e as TransitionEvent).propertyName ?? (e.target as HTMLElement).localName}`),
          );
        new MutationObserver(ms => ms.forEach(m => log(`mut:${m.type}:${m.attributeName ?? ''}`))).observe(sr, {
          subtree: true,
          attributes: true,
          childList: true,
          characterData: true,
        });
        if (name === 'noFreeze') (sr.host as unknown as {requestUpdate: () => void}).requestUpdate = () => undefined;
      },
      [css, name] as const,
    );
    const box = (await pill.boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.evaluate(() => {
      const w = window as unknown as {t0: number};
      w.t0 = performance.now();
    });
    await house.page.mouse.down();
    const samples: string[] = [];
    for (let i = 0; i < 24; i++) {
      samples.push(
        await house.page.evaluate(() => {
          const w = window as unknown as {pp: HTMLElement; t0: number};
          return `${Math.round(performance.now() - w.t0)}:${w.pp.matches(':active') ? 'A' : '-'}`;
        }),
      );
      await house.page.waitForTimeout(25);
    }
    const ev = await house.page.evaluate(() => (window as unknown as {ev: string[]}).ev);
    await house.page.mouse.move(2, 2);
    await house.page.mouse.up();
    console.log(`PROBE ${name} ${samples.join(' ')} EV ${ev.join(' ')}`);
  });
}
