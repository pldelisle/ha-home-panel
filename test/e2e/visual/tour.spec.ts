// The tour (spec 42, Install 15): its first step, on the Liquid Glass tablet and phone, light and dark, in English. The person's user data has no `tour`; the clock is frozen, so the same afternoon is drawn on every run.
// What the tour does is tour.spec.ts's. Baselines live in test/e2e/__screenshots__/visual/tour.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this ticket.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {expectTour, stepTitle} from '../tour';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

for (const shape of ['tablet', 'phone'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${shape}, ${theme}, en`, () => {
      test.use({
        viewport: VIEWPORTS[shape],
        houseOpts: {cfg: FULL_CFG, theme, lang: 'en', time: AFTERNOON, frozen: true, tour: true},
      });

      test('the first step of the tour', async ({house}) => {
        await expectTour(house);
        await expect(stepTitle(house)).toHaveText('Sections live here');
        await settled(house);
        await expect(house.page).toHaveScreenshot(`tour-${shape}-${theme}-en.png`);
      });
    });
  }
}
