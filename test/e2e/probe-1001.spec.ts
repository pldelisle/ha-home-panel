// TEMPORARY PROBE for #1001 and #1005: removed before the pull request lands.
import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {NIGHT} from './idle';

const where = (house: House) =>
  house.page.evaluate(() => {
    const out: string[] = [];
    let el: Element | null = document.activeElement;
    while (el) {
      out.push(
        el.tagName.toLowerCase() +
          (el.id ? '#' + el.id : '') +
          (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').join('.') : ''),
      );
      el = el.shadowRoot ? el.shadowRoot.activeElement : null;
    }
    return out.join(' > ') + ' | hasFocus=' + document.hasFocus();
  });

for (const design of ['material', 'apple'] as const) {
  test.describe(`rail ${design}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, design}});
    test('walk', async ({house}) => {
      tabletOnly();
      const stop = house.root().locator('#rail .rtab[tabindex="0"]');
      await stop.focus();
      console.log(`PROBE ${design} after focus(): ${await where(house)}`);
      for (const key of ['Tab', 'Shift+Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await house.page.keyboard.press(key);
        console.log(`PROBE ${design} immediately after ${key}: ${await where(house)}`);
        await house.page.waitForTimeout(300);
        console.log(`PROBE ${design} 300ms after ${key}: ${await where(house)}`);
      }
      expect(1).toBe(1);
    });
  });
}

test.describe('stack', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});
  test('mutations', async ({house}) => {
    tabletOnly();
    await expect(house.root().locator('#hstk .sc')).toBeVisible();
    await house.page.evaluate(() => {
      const w = window as unknown as {recs: string[]; obs: MutationObserver[]};
      w.recs = [];
      w.obs = [];
      const sel = 'hp-smart-stack, hp-stack-card, hp-who-avatars';
      const visit = (root: ParentNode) => {
        for (const el of root.querySelectorAll('*')) {
          if (el.matches(sel) && el.shadowRoot) {
            const o = new MutationObserver(records => {
              for (const r of records) {
                const t = r.target as Element;
                w.recs.push(
                  `${el.tagName.toLowerCase()}: ${r.type} on <${t.nodeName.toLowerCase()} id=${(t as Element).id ?? ''} class=${(t as Element).className ?? ''}> attr=${r.attributeName} old=${JSON.stringify(r.oldValue)} new=${r.attributeName ? JSON.stringify((t as Element).getAttribute(r.attributeName)) : ''} added=${r.addedNodes.length} removed=${r.removedNodes.length}`,
                );
              }
            });
            o.observe(el.shadowRoot, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeOldValue: true,
              characterData: true,
              characterDataOldValue: true,
            });
            w.obs.push(o);
          }
          if (el.shadowRoot) visit(el.shadowRoot);
        }
      };
      visit(document);
      const hp = document.querySelector('home-panel');
      if (hp?.shadowRoot) visit(hp.shadowRoot);
      w.recs.push(`observing ${w.obs.length} roots`);
    });
    await house.mutations.reset();
    await house.setState('climate.living_room', {attributes: {temperature: 23}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const n = await house.mutations.count('hp-smart-stack, hp-stack-card, hp-who-avatars');
    const recs = await house.page.evaluate(() => {
      const w = window as unknown as {recs: string[]; obs: MutationObserver[]};
      for (const o of w.obs) o.takeRecords();
      return w.recs;
    });
    console.log(`PROBE stack count=${n}`);
    for (const r of recs) console.log(`PROBE stack rec: ${r}`);
    expect(1).toBe(1);
  });
});
