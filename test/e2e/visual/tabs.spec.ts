// One screenshot per tab, per viewport, theme and language (spec 02, "The matrix": Tabs and Bare rows).
// Baselines live in test/e2e/__screenshots__/visual/tabs.spec.ts/ and are recorded only inside the Playwright image (Docker or
// `container`: npm run test:visual:update); a difference is either fixed or approved by updating them in the same pull request.
// The same spec runs a second time in WebKit (the `visual-webkit` project, ADR 0066), whose baselines are in test/e2e/__screenshots__/webkit/visual/tabs.spec.ts/
// (npm run test:visual:webkit:update:container). A WebKit shot that does not hold an exact match is left out in UNSTABLE_SHOTS (test/e2e/quarantine.ts), with its issue, never given a tolerance.
import {test, expect, eachShownTab, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, PHONE_TABS, TABLET_TABS, VIEWPORTS} from '../houses';
import {isUnstableShot, UNSTABLE_SHOTS} from '../quarantine';
import {heldUnseen, settled} from './settle';

const TABS = {tablet: TABLET_TABS, phone: PHONE_TABS};

// every screenshot shows the bundled Manrope, never the fallback it swaps from, and the charts and flows drawn after
// this measure their labels in it
test.beforeEach(({house}) => fontsLoaded(house));

/**
 * Gets the page ready for the screenshot called `name` and says whether to take it. Only WebKit's set is touched: the Chromium shots are taken as they always were, so no baseline moves.
 * In WebKit a shot that UNSTABLE_SHOTS lists is skipped (its own shot only, the test goes on, so `eachShownTab` still opens the tab), and the page is brought to rest first:
 * nothing held unseen (Home is `visibility: hidden` until its layout arrives, and WebKit, slower to load, holds it longer; two frames of the hidden page are equal, so the
 * screenshot's own wait for a stable frame would accept it), and the pointer, the animations and the last frames settled as in the other visual specs.
 */
async function readyToShoot(house: House, name: string): Promise<boolean> {
  if (test.info().project.use.browserName !== 'webkit') return true;
  if (isUnstableShot(UNSTABLE_SHOTS, 'webkit', name.replace(/\.png$/, ''))) return false;
  await expect.poll(() => heldUnseen(house), {message: 'the panel holds nothing unseen'}).toBe(false);
  await settled(house);
  return true;
}

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(viewport, () => {
    test.use({viewport: VIEWPORTS[viewport]});

    // opens every tab this screen shows in this house and compares it with its baseline; a mismatch on one tab
    // does not hide the others (soft), so one run lists every screen that changed
    async function captureTabs(house: House, name: (tab: string) => string, withFlows: boolean) {
      return eachShownTab(house, async t => {
        // the flows are drawn once Mermaid's chunk has loaded, and while it loads no frame changes, so two identical frames
        // can show the empty flow card: wait for every flow box to hold its drawing (the panel marks it data-drawn in the
        // task that inserts it). Not `#pane-auto svg`: the pane's title badge is an svg too, so that passed at once (#94)
        if (t === 'auto' && withFlows) {
          await expect(house.root().locator('#pane-auto .augraph svg').first()).toBeVisible({timeout: 10_000});
          await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0);
        }
        if (await readyToShoot(house, name(t))) await expect.soft(house.page).toHaveScreenshot(name(t));
      });
    }

    for (const theme of ['light', 'dark'] as const) {
      for (const lang of ['en', 'fr'] as const) {
        test.describe(`full house, ${theme}, ${lang}`, () => {
          test.use({
            houseOpts: {
              cfg: lang === 'fr' ? {...FULL_CFG, names: KEEP_ENGLISH_NAMES} : FULL_CFG,
              theme,
              lang,
              time: AFTERNOON,
              frozen: true,
            },
          });
          test('every tab', async ({house}) => {
            const captured = await captureTabs(house, t => `${t}-${viewport}-${theme}-${lang}.png`, true);
            // the full house shows every tab; one that went missing must fail here, not shrink the baseline set quietly
            expect(captured, 'tabs captured').toEqual(TABS[viewport]);
          });
          // the phone's bar holds four tabs, so the matrix above never opens the ones under More: the Network page is shot here, through the More page (Network 3, #282)
          if (viewport === 'phone')
            test('the Network page, from More', async ({house}) => {
              await house.tab('network');
              await expect(house.root().locator('#pane-network hp-network-item').first()).toBeVisible();
              const shot = `network-phone-${theme}-${lang}.png`;
              if (await readyToShoot(house, shot)) await expect(house.page).toHaveScreenshot(shot);
            });
        });
      }
    }

    // the bare house hides the tabs whose entities it lacks, so only here may a tab be skipped
    test.describe('bare house, light, en', () => {
      test.use({houseOpts: {house: 'bare', time: AFTERNOON, frozen: true}});
      test('every tab', async ({house}) => {
        await captureTabs(house, t => `bare-${t}-${viewport}-light-en.png`, false); // no automations, so no flow
      });
    });
  });
}
