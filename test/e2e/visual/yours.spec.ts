// Make it yours (spec 41, D9, D10 and D16): Home over a photo a person uploaded, in light and dark; the edit bar with its For everyone or Just me, an admin's and someone else's;
// and Security for someone who is not an admin while the house hides locks, the alarm and cameras. On a tablet and a phone.
// The photo is made up (test/e2e/wallpapers/photo.svg, which the test server serves for an upload's id). Baselines live in test/e2e/__screenshots__/visual/yours.spec.ts/ and are
// recorded only inside the Playwright image, by the visual job.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

/** Edit this page, from the Settings popup */
async function edit(house: House) {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
}

for (const viewport of ['tablet', 'phone'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`${viewport}, ${theme}, over a photo of one's own`, () => {
      test.use({
        viewport: VIEWPORTS[viewport],
        houseOpts: {
          cfg: FULL_CFG,
          theme,
          time: AFTERNOON,
          frozen: true,
          userdata: {home_panel: {look: {theme, wallpaper: 'image:photo-1'}}},
        },
      });
      test('Home', async ({house}) => {
        await house.tab('home');
        await expect(house.root().locator('.app')).toHaveCSS('--hp-wall', /\/api\/image\/serve\/photo-1\/original/);
        await settled(house);
        await expect(house.page).toHaveScreenshot(`yours-photo-${viewport}-${theme}-en.png`);
      });
    });
  }

  for (const admin of [true, false]) {
    test.describe(`${viewport}, the edit bar, ${admin ? 'an admin' : 'someone who is not an admin'}`, () => {
      test.use({viewport: VIEWPORTS[viewport], houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, admin}});
      test('Home in edit mode', async ({house}) => {
        await edit(house);
        await expect(house.root().locator('.editbar .editowner')).toContainText('Just me');
        await settled(house);
        await expect(house.page).toHaveScreenshot(`yours-editbar-${viewport}-${admin ? 'admin' : 'person'}-en.png`);
      });
    });
  }

  test.describe(`${viewport}, Security with locks, the alarm and cameras hidden`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        frozen: true,
        admin: false,
        sysdata: {home_panel: {hide_sensitive: true}},
      },
    });
    test('the Security tab', async ({house}) => {
      await house.tab('cams');
      await expect(house.root().locator('#pane-cams hp-dashboard-pane [data-key]').first()).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`yours-hidden-${viewport}-en.png`);
    });
  });
}
