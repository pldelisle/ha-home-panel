// The welcome sheet (spec 42, Install 14) on the made-up bare and full houses with no config, on the tablet and the phone, light and dark: one screenshot each. What the sheet does is welcome.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/welcome.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this ticket.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';
import {settled} from './settle';

for (const viewport of ['tablet', 'phone'] as const)
  for (const theme of ['light', 'dark'] as const)
    for (const house of ['bare', 'full'] as const)
      test.describe(`${viewport}, ${theme}, ${house} house`, () => {
        test.use({
          viewport: VIEWPORTS[viewport],
          houseOpts: {house, cfg: null, welcome: true, theme, time: AFTERNOON, frozen: true},
        });

        test(`the welcome sheet, ${house} house`, async ({house: h}) => {
          await fontsLoaded(h);
          await expect(h.root().locator('hp-welcome-sheet hp-sheet .sheet')).toBeVisible();
          await settled(h);
          await expect(h.page).toHaveScreenshot(`welcome-${house}-${viewport}-${theme}.png`);
        });
      });
