// The panel draws once, with its config, whatever order the properties were set in: the first draw waits for the saved config's read
// (ADR 0054), and by then the YAML block has been given too, so the harness's order (`hass` first, the config after) no longer draws a
// frame without it. The shell replays the properties in the order they were set. A draw is a new `.wrap` in the shadow root:
// the shell draws the frame once, and each draw of the guest after its first asks it for a fresh one (`resetFrame`). The idle
// clock's box, `#iss`, counted the draws until #276 made it the shell's.
import {test, expect} from './fixtures';
import {FULL_CFG} from './houses';

type Property = 'panel' | 'hass' | 'narrow';

test.use({houseOpts: {cfg: FULL_CFG}});

/** a second panel on the page, given its properties in this order, and the number of times the guest drew */
async function draws(page: import('@playwright/test').Page, order: Property[]) {
  return page.evaluate(async order => {
    const el = document.createElement('home-panel');
    let n = 0;
    const attach = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow')!.value as Element['attachShadow'];
    Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) {
      const root = attach.call(this, init);
      if (this === el)
        new MutationObserver(ms =>
          ms.forEach(m =>
            m.addedNodes.forEach(node => {
              if (node instanceof Element && (node.matches('.wrap') || node.querySelector('.wrap'))) n++;
            }),
          ),
        ).observe(root, {childList: true, subtree: true});
      return root;
    };
    const values = {
      panel: window.PANEL_CFG ? {config: window.PANEL_CFG} : {},
      hass: (window as unknown as {hass: object}).hass,
      narrow: false,
    };
    for (const k of order) (el as unknown as Record<string, unknown>)[k] = values[k];
    document.body.appendChild(el);
    await new Promise(done => setTimeout(done, 300));
    Element.prototype.attachShadow = attach;
    return n;
  }, order);
}

test('Home Assistant sets panel first: one draw, with the config', async ({house}) => {
  expect(await draws(house.page, ['panel', 'hass', 'narrow'])).toBe(1);
});

test('the harness sets hass first and panel last: one draw as well, since the first draw waits for the saved config', async ({
  house,
}) => {
  expect(await draws(house.page, ['hass', 'narrow', 'panel'])).toBe(1);
});
