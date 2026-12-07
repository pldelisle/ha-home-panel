import {test, tabletOnly, fontsLoaded} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side-labels'}});
test.beforeEach(({house}) => fontsLoaded(house));

test('DEBUG-a4f2 dock timeline', async ({house}) => {
  tabletOnly();
  await house.root().evaluate(host => {
    const w = window as unknown as {log: string[]};
    w.log = [];
    const root = host.shadowRoot!;
    let last = '';
    const t0 = performance.now();
    const f = () => {
      const rail = root.querySelector('#rail')!.getBoundingClientRect();
      const bar = root.querySelector('.editbar')!.getBoundingClientRect();
      const app = root.querySelector<HTMLElement>('#app')!;
      const s = `rail ${rail.left.toFixed(2)}-${rail.right.toFixed(2)} bar ${bar.left.toFixed(2)}-${bar.right.toFixed(2)} dockw=${app.style.getPropertyValue('--dock-w')} hidden=${root.querySelector('.editbar')!.hasAttribute('hidden')}`;
      if (s !== last) w.log.push(`${(performance.now() - t0).toFixed(0)}ms ${s}`);
      last = s;
      requestAnimationFrame(f);
    };
    f();
  });
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await house.page.waitForTimeout(1500);
  const log = await house.page.evaluate(() => (window as unknown as {log: string[]}).log);
  console.log('DEBUG-a4f2\n' + log.join('\n'));
});
