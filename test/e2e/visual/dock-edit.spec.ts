// The dock in edit mode (spec 40, ticket C13): the buttons with their dashed outline and remove badge, and the edit bar's "Hidden sections" row once a section is hidden, on a tablet and a phone.
// Baselines live in test/e2e/__screenshots__/visual/dock-edit.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40). The baselines of home-edit.spec.ts move with it: the dock there is now in edit mode too.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';

test.beforeEach(({house}) => fontsLoaded(house));

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(viewport, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        frozen: true,
        sysdata: {home_panel: {dock: {order: ['air', 'weather'], hidden: ['energy', 'media']}}},
      },
    });

    test('the dock in edit mode, with two sections hidden', async ({house}) => {
      await house.tab('home');
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await expect(house.root().getByRole('group', {name: 'Hidden sections'})).toBeVisible();
      await expect(house.page).toHaveScreenshot(`dock-edit-${viewport}-apple-light-en.png`);
    });
  });
}
