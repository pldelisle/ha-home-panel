// Home in edit mode (spec 40, ticket C6): the items with their dashed outline (the project runs with Reduce Motion), the edit bar above the dock, on a tablet and a phone, light and dark, both designs; and one
// without Reduce Motion, where the items wobble and the screenshot holds them at the start of the animation.
// Baselines live in test/e2e/__screenshots__/visual/home-edit.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';

test.beforeEach(({house}) => fontsLoaded(house));

/** the way in that needs no hold: the Settings popup's "Edit this page" */
async function edit(house: House) {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
}

for (const viewport of ['tablet', 'phone'] as const) {
  for (const design of ['apple', 'material'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test.describe(`${viewport}, ${design}, ${theme}`, () => {
        test.use({
          viewport: VIEWPORTS[viewport],
          houseOpts: {cfg: FULL_CFG, design, theme, time: AFTERNOON, frozen: true},
        });
        test('Home in edit mode', async ({house}) => {
          await edit(house);
          await expect(house.page).toHaveScreenshot(`home-edit-${viewport}-${design}-${theme}-en.png`);
        });
      });
    }
  }
}

test.describe('without Reduce Motion', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    reducedMotion: 'no-preference',
    houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true},
  });
  test('the items wobble', async ({house}) => {
    await edit(house);
    await expect(house.page).toHaveScreenshot('home-edit-tablet-apple-light-motion-en.png');
  });
});
