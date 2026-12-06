// TEMPORARY PROBE for #1001: removed before the pull request lands.
import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

const stops = (house: House) =>
  house.page.evaluate(() => {
    const list: string[] = [];
    const visit = (root: ParentNode) => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) visit(el.shadowRoot);
        const e = el as HTMLElement;
        if (!e.matches('button, a[href], input, select, textarea, [tabindex]')) continue;
        if (e.getAttribute('tabindex') === '-1' || (e as HTMLButtonElement).disabled) continue;
        if (!e.checkVisibility({checkVisibilityCSS: true})) continue;
        list.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''));
      }
    };
    const hp = document.querySelector('home-panel');
    if (hp?.shadowRoot) visit(hp.shadowRoot);
    return list.length;
  });

for (const design of ['material', 'apple'] as const) {
  test.describe(`order ${design}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, design}});
    test('settled', async ({house}) => {
      tabletOnly();
      const t0 = Date.now();
      await house.page.waitForLoadState('networkidle');
      const idle = Date.now() - t0;
      const a = await stops(house);
      await house.page.waitForTimeout(2500);
      const b = await stops(house);
      console.log(
        `PROBE ${design} networkidle after ${idle}ms: stops then=${a} later=${b} ${a === b ? 'SAME' : 'EARLY'}`,
      );
      expect(1).toBe(1);
    });
  });
}
