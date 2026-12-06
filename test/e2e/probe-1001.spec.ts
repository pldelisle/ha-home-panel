// TEMPORARY PROBE for #1001: removed before the pull request lands.
import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

const where = (house: House) =>
  house.page.evaluate(() => {
    const out: string[] = [];
    let el: Element | null = document.activeElement;
    let last: Element | null = null;
    while (el) {
      last = el;
      out.push(
        el.tagName.toLowerCase() +
          (el.id ? '#' + el.id : '') +
          (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').join('.') : ''),
      );
      el = el.shadowRoot ? el.shadowRoot.activeElement : null;
    }
    const r = last?.getBoundingClientRect();
    return (
      out.join(' > ') +
      (r ? ` @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` : '') +
      ' | hasFocus=' +
      document.hasFocus()
    );
  });

// every element the page's tab order could reach, in tree order across the shadow roots, with what makes it unreachable
const candidates = (house: House) =>
  house.page.evaluate(() => {
    const out: string[] = [];
    const visit = (root: ParentNode, depth: number) => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) visit(el.shadowRoot, depth + 1);
        const e = el as HTMLElement;
        if (!e.matches('button, a[href], input, select, textarea, [tabindex]')) continue;
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        out.push(
          `${'  '.repeat(depth)}${e.tagName.toLowerCase()}#${e.id}.${typeof e.className === 'string' ? e.className.split(' ').join('.') : ''} tabindex=${e.getAttribute('tabindex')} disabled=${(e as HTMLButtonElement).disabled} hidden=${e.hidden} vis=${cs.visibility} disp=${cs.display} inert=${e.closest('[inert]') !== null} @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`,
        );
      }
    };
    const hp = document.querySelector('home-panel');
    if (hp?.shadowRoot) visit(hp.shadowRoot, 0);
    return out;
  });

for (const design of ['material', 'apple'] as const) {
  test.describe(`rail ${design}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, design}});
    test('walk', async ({house}) => {
      tabletOnly();
      await house.page.waitForTimeout(1500);
      const cs = await candidates(house);
      const from = cs.findIndex(c => c.includes('tab-home'));
      for (const c of cs.slice(from, from + 12 + 34)) console.log(`PROBE ${design} cand ${c}`);
      const stop = house.root().locator('#rail .rtab[tabindex="0"]');
      await stop.focus();
      console.log(`PROBE ${design} start: ${await where(house)}`);
      for (let i = 0; i < 14; i++) {
        await house.page.keyboard.press('Tab');
        console.log(`PROBE ${design} Tab ${i}: ${await where(house)}`);
      }
      for (let i = 0; i < 14; i++) {
        await house.page.keyboard.press('Shift+Tab');
        console.log(`PROBE ${design} Shift+Tab ${i}: ${await where(house)}`);
      }
      expect(1).toBe(1);
    });
  });
}
