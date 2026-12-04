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
    // the stack card's 16 px icon is drawn on a turning layer, so its antialiasing differs by a few pixels from one frame to the next on the
    // Mac runners: it is masked, the wobble of every item stays compared
    await expect(house.page).toHaveScreenshot('home-edit-tablet-apple-light-motion-en.png', {
      mask: [house.root().locator('hp-stack-card .si')],
    });
  });
});

// the controls (spec 40, C7): one item of each size, so the handle and the menu button show at the bottom right and the top right of a small, a wide, a large and a full-row item
const EACH_SIZE = {
  home_panel: {
    layouts: {
      home: {
        tablet: {
          items: [
            {key: 'card:weather', size: 'l'},
            {key: 'card:people', size: 'w'},
            {key: 'card:glance.lights', size: 's'},
            {key: 'card:glance.climate', size: 's'},
            {key: 'card:security', size: 'row'},
          ],
          hidden: [],
        },
      },
    },
  },
};

for (const theme of ['light', 'dark'] as const) {
  test.describe(`one item of each size, tablet, ${theme}`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true, sysdata: EACH_SIZE},
    });
    test('Home in edit mode with the size handle and the menu button on each', async ({house}) => {
      await edit(house);
      await expect(house.page).toHaveScreenshot(`home-edit-sizes-tablet-apple-${theme}-en.png`);
    });
  });
}
