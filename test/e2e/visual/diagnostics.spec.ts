// Copy diagnostics (spec 42, Install 17): the settings popup with the button beside the version, and the popup with the box to select the text in where the clipboard is refused, on the tablet and the phone, light and dark.
// The house is the made-up full house; what the button does is diagnostics.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/diagnostics.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded elsewhere, so the `visual` job reports them missing until then.
// The version (which every release changes) and the text itself (the version and the browser's own words) are masked; the button and the box are not.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

for (const viewport of ['tablet', 'phone'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${viewport}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS[viewport],
        houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true},
      });

      test('the settings popup with Copy diagnostics beside the version', async ({house}) => {
        await fontsLoaded(house);
        await house.root().locator('#gear').click();
        await expect(
          house.root().locator('hp-settings-popup').getByRole('button', {name: 'Copy diagnostics'}),
        ).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`diagnostics-button-${viewport}-${theme}.png`, {
          mask: [house.root().locator('#setpop .ccfoot .ccv')],
        });
      });

      test('the settings popup with the text in a box to select, the clipboard refused', async ({house}) => {
        await fontsLoaded(house);
        await house.page.evaluate(() =>
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {writeText: () => Promise.reject(new DOMException('blocked', 'NotAllowedError'))},
          }),
        );
        await house.root().locator('#gear').click();
        await house.root().locator('hp-settings-popup').getByRole('button', {name: 'Copy diagnostics'}).click();
        const box = house.root().locator('hp-settings-popup [data-diagnostics-text]');
        await expect(box).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`diagnostics-fallback-${viewport}-${theme}.png`, {
          mask: [house.root().locator('#setpop .ccfoot .ccv'), box],
        });
      });
    });
