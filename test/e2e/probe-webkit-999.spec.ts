// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

const proto = `const P=customElements.get('hp-home-pane').prototype;`;
const VARIANTS: Record<string, string> = {
  baseline: '',
  'markUnits no-op': proto + `P.markUnits=function(){};`,
  'renderControls empty': proto + `P.renderControls=function(){return ''};`,
  'slide no-op': proto + `P.slide=function(){};`,
  'renderItemHint empty': proto + `P.renderItemHint=function(){return ''};`,
  'all four no-ops': proto + `P.markUnits=function(){};P.renderControls=function(){return ''};P.slide=function(){};P.renderItemHint=function(){return ''};`,
  'trace lit updates': `
    let R=customElements.get('hp-home-pane').prototype; while(R && !Object.prototype.hasOwnProperty.call(R,'performUpdate')) R=Object.getPrototypeOf(R);
    const orig=R.performUpdate; let depth=0;
    R.performUpdate=function(){ const y0=scrollY,h0=document.documentElement.scrollHeight; depth++; const r=orig.call(this); depth--; const y1=scrollY; if(y0!==y1) window.__log.push('LIT '+this.tagName+(this.id?'#'+this.id:'')+' update '+y0+'->'+y1+' depth '+depth+' h '+h0+'->'+document.documentElement.scrollHeight); return r; };
    const chk=(n)=>{const y=scrollY; if(window.__last!==undefined&&window.__last!==y) window.__log.push('between: '+n+' '+window.__last+'->'+y); window.__last=y;};
    for (const n of ['click','pointerdown','focusin','focusout','transitionstart','animationstart']) addEventListener(n,()=>chk(n),true);
    const tick=()=>{chk('timer');setTimeout(tick,0)}; tick();
  `,
  'class only on app': `document.querySelector('home-panel').shadowRoot.querySelector('.app').classList.add('editing');`,
  'direct editing=true': 'DIRECT',
  'direct editing=true, all no-ops': proto + `P.markUnits=function(){};P.renderControls=function(){return ''};P.slide=function(){};P.renderItemHint=function(){return ''};DIRECT`,
  'popup open then close, no edit': 'POPUP',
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
