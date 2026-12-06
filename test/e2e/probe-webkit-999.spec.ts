// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

const VARIANTS: Record<string, string> = {
  baseline: '',
  'no animation, no transition': `const st=document.createElement('style');st.textContent='*{animation:none!important;transition:none!important}';document.head.append(st);document.querySelector('home-panel').shadowRoot.append(st.cloneNode(true));`,
  'inert attribute ignored': `const t=Element.prototype.toggleAttribute;Element.prototype.toggleAttribute=function(n,...r){return n==='inert'?false:t.call(this,n,...r)};const s=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,...r){return n==='inert'?undefined:s.call(this,n,...r)};`,
  'tabindex ignored': `const t=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,...r){return n==='tabindex'?undefined:t.call(this,n,...r)};`,
  'item-controls never connected': `const d=customElements.get('hp-item-controls'); if(d){const c=d.prototype.connectedCallback;d.prototype.connectedCallback=function(){this.style.display='none'}};`,
  'popup open then close, no edit': 'POPUP',
  'edit-page event with no popup': 'EVENT',
};
for (const [variant, patch] of Object.entries(VARIANTS)) {
  test(`probe 999: ${variant}`, async ({house}) => {
    await expect(pane(house)).toBeVisible();
    await house.page.evaluate(() => {
      (window as any).__log = [];
      let last = scrollY;
      const loop = () => {
        if (scrollY !== last) (window as any).__log.push(`scrollY ${last}->${scrollY} at ${Math.round(performance.now())}`);
        last = scrollY;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    if (patch && patch !== 'POPUP' && patch !== 'EVENT') await house.page.evaluate(patch);
    await house.page.evaluate(() => window.scrollTo(0, 120));
    if (patch === 'POPUP') {
      await house.root().locator('#gear').dispatchEvent('click');
      await house.page.waitForTimeout(300);
      await house.root().locator('#gear').dispatchEvent('click');
    } else if (patch === 'EVENT') {
      await house.root().locator('#gear').dispatchEvent('click');
      await house.page.waitForTimeout(300);
      await house.page.evaluate(() => {
        const p = document.querySelector('home-panel')!.shadowRoot!.querySelector('hp-settings-popup, #setpop')!;
        p.dispatchEvent(new CustomEvent('edit-page', {bubbles: true, composed: true}));
      });
    } else {
      await house.root().locator('#gear').dispatchEvent('click');
      await house.root().locator('[data-edit]').dispatchEvent('click');
    }
    await house.page.waitForTimeout(800);
    log(`VARIANT ${variant}: end y=`, await house.page.evaluate(() => scrollY), await house.page.evaluate(() => (window as any).__log));
  });
}

test('probe 999: bisect the attributes of edit mode', async ({house}) => {
  await expect(pane(house)).toBeVisible();
  await house.page.evaluate(() => {
    const w = window as any;
    w.__rec = [];
    const hp = document.querySelector('home-panel')!.shadowRoot!;
    new MutationObserver(ms => {
      for (const m of ms)
        if (m.type === 'attributes')
          w.__rec.push({el: m.target, name: m.attributeName, old: m.oldValue, nw: (m.target as Element).getAttribute(m.attributeName!)});
    }).observe(hp, {subtree: true, attributes: true, attributeOldValue: true});
  });
  await house.page.evaluate(() => window.scrollTo(0, 120));
  await house.root().locator('#gear').dispatchEvent('click');
  await house.root().locator('[data-edit]').dispatchEvent('click');
  await expect(pane(house)).toHaveAttribute('editing');
  await house.page.waitForTimeout(500);
  log('real entry ends at y=', await house.page.evaluate(() => scrollY));
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(pane(house)).not.toHaveAttribute('editing');
  await house.page.waitForTimeout(500);
  const names = await house.page.evaluate(() => [...new Set((window as any).__rec.map((r: any) => r.name))] as string[]);
  log('attribute names seen', names);
  const trial = async (label: string, filter: string) => {
    const r = await house.page.evaluate(async f => {
      const w = window as any;
      const recs = (w.__rec as any[]).filter(new Function('r', 'return ' + f) as any);
      window.scrollTo(0, 120);
      await new Promise(r => setTimeout(r, 100));
      const y0 = scrollY;
      for (const r of recs) r.nw === null ? r.el.removeAttribute(r.name) : r.el.setAttribute(r.name, r.nw);
      await new Promise(r => setTimeout(r, 400));
      const y1 = scrollY;
      for (const r of [...recs].reverse()) r.old === null ? r.el.removeAttribute(r.name) : r.el.setAttribute(r.name, r.old);
      await new Promise(r => setTimeout(r, 200));
      return {n: recs.length, y0, y1};
    }, filter);
    log(`trial ${label}`, r);
  };
  for (const n of names) await trial(`attr ${n}`, `r.name === ${JSON.stringify(n)}`);
  await trial('all', 'true');
  await trial('all but class and style', "r.name !== 'class' && r.name !== 'style'");
});

test('probe 1000: the menu key', async ({house}) => {
  await expect(pane(house)).toBeVisible();
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
  const tab = house.root().locator('.rtab[data-tab]').nth(1);
  await tab.focus();
  await house.page.evaluate(() => {
    (window as any).__keys = [];
    for (const t of ['keydown', 'contextmenu']) addEventListener(t, e => (window as any).__keys.push(t), true);
  });
  await house.page.keyboard.press('ContextMenu');
  await house.page.waitForTimeout(150);
  log('ContextMenu', await house.page.evaluate(() => (window as any).__keys));
});
