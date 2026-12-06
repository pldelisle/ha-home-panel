// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

const proto = `const P=customElements.get('hp-home-pane').prototype;`;
const off = (names: string[]) => proto + names.map(n => (n === 'markUnits' || n === 'slide' ? `P.${n}=function(){};` : `P.${n}=function(){return ''};`)).join('');
const ALL = ['markUnits', 'renderControls', 'slide', 'renderItemHint'];
const without = (n: string) => off(ALL.filter(x => x !== n));
const spy = proto + `for (const n of ['markUnits','renderControls','slide','renderItemHint','updated']) { const o=P[n]; P[n]=function(...a){ const y0=scrollY; const r=o.apply(this,a); if(scrollY!==y0) window.__log.push('STEP '+n+' '+y0+'->'+scrollY); return r; }; }`;
const VARIANTS: Record<string, string> = {
  'spy steps': spy,
  'only markUnits live': without('markUnits'),
  'only renderControls live': without('renderControls'),
  'only slide live': without('slide'),
  'only renderItemHint live': without('renderItemHint'),
  'markUnits + renderControls off': off(['markUnits', 'renderControls']),
  'markUnits + renderItemHint off': off(['markUnits', 'renderItemHint']),
  'renderControls + renderItemHint off': off(['renderControls', 'renderItemHint']),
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
    if (patch && patch !== 'POPUP' && patch !== 'EVENT') await house.page.evaluate(patch.replace('DIRECT', ''));
    await house.page.evaluate(() => window.scrollTo(0, 120));
    if (patch === 'POPUP') {
      await house.root().locator('#gear').dispatchEvent('click');
      await house.page.waitForTimeout(300);
      await house.root().locator('#gear').dispatchEvent('click');
    } else if (patch.endsWith('DIRECT')) {
      await house.page.evaluate(() => {
        (document.querySelector('home-panel')!.shadowRoot!.querySelector('hp-home-pane') as any).editing = true;
      });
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
