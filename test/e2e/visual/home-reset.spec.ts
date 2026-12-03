// The question "Reset Home to the panel's layout?" over Home in edit mode (spec 40, ticket C8), once: on a tablet, the Apple design, light.
// Baselines live in test/e2e/__screenshots__/visual/home-reset.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';

test.beforeEach(({house}) => fontsLoaded(house));

test.use({
  viewport: VIEWPORTS.tablet,
  houseOpts: {cfg: FULL_CFG, design: 'apple', theme: 'light', time: AFTERNOON, frozen: true},
});

test('the reset question', async ({house}) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
  await house
    .root()
    .getByRole('toolbar', {name: 'Edit this page'})
    .getByRole('button', {name: 'Reset this page'})
    .click();
  // Home's other cards keep their own closed dialogs (Climate's Set all and All off, the locks'), so the one asked is the open one
  await expect(house.root().locator('hp-dialog dialog[open]')).toBeVisible();
  await expect(house.page).toHaveScreenshot('home-reset-tablet-apple-light-en.png');
});
