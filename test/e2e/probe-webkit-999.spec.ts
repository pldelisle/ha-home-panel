// TEMPORARY probe for #999 and #1000: logs what WebKit does. Removed before the PR.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
const P = 'PROBE';
const log = (...a: unknown[]) => console.log(P, ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const pane = (house: any) => house.root().locator('hp-home-pane');

test('probe 999: where the scroll goes', async ({house}) => {
  await expect(pane(house)).toBeVisible();
  const snap = (label: string) =>
    house.page.evaluate(
      l => {
        const d = document.documentElement;
        const ae = (() => {
          let a: Element | null = document.activeElement;
          let last = '';
          while (a) {
            last = `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}`;
            a = (a as any).shadowRoot?.activeElement ?? null;
          }
          return last;
        })();
        return `${l}: scrollY=${window.scrollY} scrollHeight=${d.scrollHeight} innerH=${innerHeight} bodyOverflow=${getComputedStyle(document.body).overflow} active=${ae}`;
      },
      label,
    );
  await house.page.evaluate(() => {
    (window as any).__log = [];
    addEventListener('scroll', () => (window as any).__log.push(`scroll ${Math.round(performance.now())} y=${scrollY} h=${document.documentElement.scrollHeight}`));
  });
  await house.page.evaluate(() => window.scrollTo(0, 120));
  log(await snap('start'));
  await house.root().locator('#gear').dispatchEvent('click');
  log(await snap('after gear'));
  await house.root().locator('[data-edit]').dispatchEvent('click');
  log(await snap('right after edit click'));
  await expect(pane(house)).toHaveAttribute('editing');
  log(await snap('editing attr'));
  await expect(house.root().locator('#pane-home')).toBeFocused();
  log(await snap('pane focused'));
  await house.page.waitForTimeout(500);
  log(await snap('+500ms'));
  log('events', await house.page.evaluate(() => (window as any).__log));

  // experiments in edit mode: does focus({preventScroll}) scroll, does a plain focus
  const exp = async (label: string, fn: string) => {
    await house.page.evaluate(() => window.scrollTo(0, 120));
    await house.page.evaluate(fn);
    await house.page.waitForTimeout(100);
    log(await snap(label));
  };
  const hp = `document.querySelector('home-panel').shadowRoot`;
  await exp('blur then focus(preventScroll:true) on pane', `${hp}.querySelector('#pane-home').blur(); ${hp}.querySelector('#pane-home').focus({preventScroll:true})`);
  await exp('plain focus on pane', `${hp}.querySelector('#pane-home').blur(); ${hp}.querySelector('#pane-home').focus()`);
  await exp('focus() on gear preventScroll', `${hp}.querySelector('#gear').focus({preventScroll:true})`);
  await exp('focus() on gear plain', `${hp}.querySelector('#gear').blur(); ${hp}.querySelector('#gear').focus()`);

  // leave edit mode, and enter again without any focus move: does the layout alone scroll?
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(pane(house)).not.toHaveAttribute('editing');
  log(await snap('after Done (no re-scroll)'));
  await house.page.evaluate(() => window.scrollTo(0, 120));
  await house.root().locator('#gear').dispatchEvent('click');
  log(await snap('2nd: after gear'));
  await house.root().locator('[data-edit]').dispatchEvent('click');
  for (const ms of [0, 16, 50, 100, 300]) {
    await house.page.waitForTimeout(ms);
    log(await snap(`2nd: edit click +${ms}`));
  }
  log('events2', await house.page.evaluate(() => (window as any).__log));
});

test('probe 1000: the menu key', async ({house}) => {
  await expect(pane(house)).toBeVisible();
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
  await house.page.evaluate(() => {
    (window as any).__keys = [];
    for (const t of ['keydown', 'keyup', 'contextmenu', 'mousedown', 'mouseup', 'pointerdown'])
      addEventListener(t, e => (window as any).__keys.push(`${t} key=${(e as KeyboardEvent).key ?? ''} code=${(e as KeyboardEvent).code ?? ''} target=${(e.composedPath()[0] as Element)?.tagName}`), true);
  });
  const tab = house.root().locator('.rtab[data-tab]').nth(1);
  await tab.focus();
  for (const k of ['ContextMenu', 'Shift+F10', 'F10']) {
    await house.page.evaluate(() => ((window as any).__keys = []));
    await house.page.keyboard.press(k);
    await house.page.waitForTimeout(150);
    log(`press ${k}`, await house.page.evaluate(() => (window as any).__keys));
  }
  await house.page.evaluate(() => ((window as any).__keys = []));
  await tab.click({button: 'right'});
  await house.page.waitForTimeout(150);
  log('right click', await house.page.evaluate(() => (window as any).__keys));
  log('ua', await house.page.evaluate(() => navigator.userAgent));
});
