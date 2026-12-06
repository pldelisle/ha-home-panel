// TEMPORARY probe for #1004. Removed before merge.
import {test} from './fixtures';

test.use({houseOpts: {design: 'material', theme: 'light'}});

test('transitions', async ({house}) => {
  test.setTimeout(60_000);
  await house.page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as {LOG: string[]}).LOG = log;
    const deep = (sel: string, root: Document | ShadowRoot = document): Element | null => {
      const hit = root.querySelector(sel);
      if (hit) return hit;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const r = deep(sel, el.shadowRoot);
          if (r) return r;
        }
      }
      return null;
    };
    let last = '';
    const tick = () => {
      const t = Math.round(performance.now());
      const hhome = deep('#hhome');
      const item = deep('#hsec');
      const slot = item?.assignedSlot ?? null;
      const sec = deep('.seccard');
      const v = (e: Element | null) => (e ? getComputedStyle(e).visibility[0] : '-');
      const now = `hhome=${hhome ? (hhome.hasAttribute('data-unsettled') ? 'U' : 'ok') : '-'} v:hhome=${v(hhome)} slot=${v(slot)} item=${v(item)} sec=${v(sec)} held=${deep('[data-config-held]') ? 'H' : '-'} pend=${deep('[data-pending]') ? 'P' : '-'}`;
      if (now !== last) {
        log.push(`${t}ms ${now}`);
        last = now;
      }
      if (t < 6000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await house.page.reload();
  await house.page.waitForTimeout(6500);
  console.log('PROBE6\n' + (await house.page.evaluate(() => (window as unknown as {LOG: string[]}).LOG.join('\n'))));
});
