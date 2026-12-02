// Home on a wide screen (spec 40, ticket C15): 1600 x 900, six columns, light and dark. Baselines live in test/e2e/__screenshots__/visual/home-wide.spec.ts/ and are recorded only inside the
// Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';

for (const theme of ['light', 'dark'] as const) {
  test.describe(`wide, apple, ${theme}`, () => {
    test.use({
      viewport: VIEWPORTS.wide,
      houseOpts: {cfg: FULL_CFG, design: 'apple', theme, time: AFTERNOON, frozen: true},
    });

    test('Home on a wide screen', async ({house}) => {
      await house.tab('home');
      await expect(house.root().locator('#hhome [data-key="card:security"]')).toBeVisible();
      await fontsLoaded(house);
      await house.page.mouse.move(0, 0);
      await expect(house.page).toHaveScreenshot(`home-wide-${theme}-en.png`);
    });
  });
}
