// Home's status view in French at the narrow tablet (spec 30 ticket A6, #646): no string of the new surfaces (the tiles, the room cards, the header) is cut
// with an ellipsis, and axe finds nothing serious. The English layout is test/e2e/home-status-view.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, fontsLoaded} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({viewport: {width: 1024, height: 768}, houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});
test.beforeEach(({house}) => fontsLoaded(house));
test.beforeEach(() => tabletOnly());

test('no name, figure or capsule of the tiles, the room cards and the header is cut', async ({house}) => {
  await house.tab('home');
  await expect(house.root().locator('#pane-home #hroomcards hp-room-card')).toHaveCount(5);
  const cut = await house.page.evaluate(() => {
    const found: string[] = [];
    const visit = (root: ParentNode) => {
      for (const el of root.querySelectorAll<HTMLElement>('.name, .state, .line, .hcap, .hhouse, .cap, .hello h1')) {
        if (el.offsetParent === null) continue;
        const ellipsis = getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
        // a line that is clamped to two lines has more text than its box shows
        const clamped = getComputedStyle(el).webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1;
        if (ellipsis || clamped) found.push(el.textContent?.trim() ?? '');
      }
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) visit(el.shadowRoot);
    };
    visit(document.querySelector('home-panel')!.shadowRoot!);
    return found;
  });
  expect(cut).toEqual([]);
});

test('has no serious or critical accessibility finding', async ({house}) => {
  await house.tab('home');
  await expect(house.root().locator('#pane-home #hroomcards hp-room-card')).toHaveCount(5);
  const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
  expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
});
