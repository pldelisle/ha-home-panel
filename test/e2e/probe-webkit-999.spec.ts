// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

const css = (sel: string, rule: string) =>
  `const sr=document.querySelector('home-panel').shadowRoot.querySelector('hp-page-grid').shadowRoot;const sh=new CSSStyleSheet();sh.replaceSync(${JSON.stringify(sel + '{' + rule + '}')});sr.adoptedStyleSheets=[...sr.adoptedStyleSheets,sh];`;
const NOFIX = `const real=window.scrollTo.bind(window);window.scrollTo=function(...a){ if (a[0] && a[0].behavior==='instant') { window.__log.push('fix suppressed: scrollTo '+JSON.stringify(a[0])+' at y='+scrollY); return; } return real(...a); };`;
const VARIANTS: Record<string, string> = {
  'with the fix': '',
  'fix suppressed': NOFIX,
  'fix suppressed, grid container-type normal': NOFIX + css('.grid', 'container-type:normal !important'),
  'fix suppressed, html overflow-anchor none': NOFIX + `document.documentElement.style.overflowAnchor='none';`,
  'fix suppressed, slotted children contain none': NOFIX + css('::slotted(*)', 'height:auto !important'),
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
