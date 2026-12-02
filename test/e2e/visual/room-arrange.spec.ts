// A room view arranged (spec 40, ticket C12): the Office in edit mode, and with a layout saved for it (one grid, no subject headings), on a tablet and a phone, light, Liquid Glass.
// Baselines live in test/e2e/__screenshots__/visual/room-arrange.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {openRoom} from '../rooms-nav';

test.beforeEach(({house}) => fontsLoaded(house));

// the Office's blocks with the Security one first and Climate taken off, at the full row they have
const SAVED = (cls: 'tablet' | 'phone') => ({
  home_panel: {
    layouts: {
      'room:office': {
        [cls]: {
          items: [
            {key: 'card:part.cams', size: 'row'},
            {key: 'card:part.lights', size: 'row'},
          ],
          hidden: ['card:part.climate'],
        },
      },
    },
  },
});

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(`the Office in edit mode, ${viewport}`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {cfg: FULL_CFG, theme: 'light', time: AFTERNOON, frozen: true},
    });
    test('a room view in edit mode', async ({house}: {house: House}) => {
      await openRoom(house, 'office');
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await expect(house.root().locator('hp-room-page')).toHaveAttribute('editing');
      await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
      await house.page.mouse.move(0, 0);
      await expect(house.page).toHaveScreenshot(`room-arrange-edit-${viewport}-apple-light-en.png`, {
        maxDiffPixels: 40,
      });
    });
  });

  test.describe(`the Office with a saved layout, ${viewport}`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {cfg: FULL_CFG, theme: 'light', time: AFTERNOON, frozen: true, sysdata: SAVED(viewport)},
    });
    test('a room view with a saved layout', async ({house}: {house: House}) => {
      await openRoom(house, 'office');
      await expect(house.root().locator('#pane-room #hroom')).toBeVisible();
      await house.page.mouse.move(0, 0);
      await expect(house.page).toHaveScreenshot(`room-arrange-saved-${viewport}-apple-light-en.png`, {
        maxDiffPixels: 40,
      });
    });
  });
}
