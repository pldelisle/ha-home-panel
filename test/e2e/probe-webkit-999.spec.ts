// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

const SETUP = `
(() => {
  const w = window;
  w.__log = [];
  const t0 = () => Math.round(performance.now());
  const st = () => 'y=' + scrollY + ' h=' + document.documentElement.scrollHeight;
  const wrap = (proto, name) => {
    const orig = proto[name];
    proto[name] = function (...args) {
      const before = st();
      const r = orig.apply(this, args);
      w.__log.push(name + ' on ' + (this.tagName || 'window') + (this.id ? '#' + this.id : '') + ' ' + JSON.stringify(args[0] ?? null) + ' before ' + before + ' after ' + st() + ' stack ' + new Error().stack.split('\\n').slice(2, 4).join('|').replace(/https?:[^ )]*\\//g, ''));
      return r;
    };
  };
  wrap(HTMLElement.prototype, 'focus');
  wrap(Element.prototype, 'scrollIntoView');
  wrap(window, 'scrollTo');
  wrap(window, 'scroll');
  wrap(window, 'scrollBy');
  let last = scrollY;
  const loop = () => { if (scrollY !== last) { w.__log.push('RAF scrollY ' + last + '->' + scrollY + ' h=' + document.documentElement.scrollHeight + ' at ' + t0()); last = scrollY; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  addEventListener('scroll', () => w.__log.push('scroll event ' + st() + ' at ' + t0()), true);
  const watch = root => new MutationObserver(ms => w.__log.push('mut ' + ms.length + ' in ' + (root.host?.tagName ?? 'doc') + ' first=' + ms[0].type + ':' + (ms[0].attributeName ?? (ms[0].target.tagName || '')) + ' ' + st() + ' at ' + t0())).observe(root, {subtree: true, childList: true, attributes: true});
  const hp = document.querySelector('home-panel').shadowRoot;
  watch(hp);
  const hhome = hp.querySelector('hp-home-pane'); if (hhome?.shadowRoot) watch(hhome.shadowRoot);
  w.__st = st;
})()
`;

for (const variant of ['normal', 'focus stubbed']) {
  test(`probe 999: ${variant}`, async ({house}) => {
    await expect(pane(house)).toBeVisible();
    await house.page.evaluate(() => window.scrollTo(0, 120));
    await house.page.evaluate(SETUP);
    if (variant === 'focus stubbed')
      await house.page.evaluate(() => {
        HTMLElement.prototype.focus = function () {
          (window as any).__log.push('focus stubbed on ' + this.tagName + (this.id ? '#' + this.id : ''));
        };
      });
    await house.root().locator('#gear').dispatchEvent('click');
    await house.page.evaluate(() => ((window as any).__log = [(window as any).__log.join(' ## ').slice(0, 0) + 'after gear ' + (window as any).__st()]));
    await house.root().locator('[data-edit]').dispatchEvent('click');
    await expect(pane(house)).toHaveAttribute('editing');
    await house.page.waitForTimeout(800);
    const out = (await house.page.evaluate(() => (window as any).__log)) as string[];
    log(`${variant} END y=`, await house.page.evaluate(() => scrollY));
    for (const l of out) log(`${variant} |`, l);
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
