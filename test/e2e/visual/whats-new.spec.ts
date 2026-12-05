// What's new (spec 42, Install 16): the sheet that shows after an update, on the Liquid Glass tablet and phone, light and dark, in English. The person's user data says they last saw the release before the running one;
// the clock is frozen, so the same afternoon is drawn on every run. The sheet shows by itself on Home. Baselines live in test/e2e/__screenshots__/visual/whats-new.spec.ts/ and are recorded by CI's visual job.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {BEHIND, seen, whatsNewDialog} from '../whats-new';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

for (const shape of ['tablet', 'phone'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${shape}, ${theme}, en`, () => {
      test.use({
        viewport: VIEWPORTS[shape],
        houseOpts: {cfg: FULL_CFG, theme, lang: 'en', time: AFTERNOON, frozen: true, userdata: seen(BEHIND)},
      });

      test('the What’s new sheet', async ({house}) => {
        await expect(whatsNewDialog(house)).toBeVisible();
        await expect(house.root().locator('hp-whats-new section.release')).toHaveCount(1);
        await settled(house);
        await expect(house.page).toHaveScreenshot(`whats-new-${shape}-${theme}-en.png`);
      });
    });
  }
}
