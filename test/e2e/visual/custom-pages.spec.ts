// Custom pages (spec 40, ticket C14): the editor a new page opens (a name field and the grid of icons), an empty page and a page with two items, on a tablet and a phone.
// Baselines live in test/e2e/__screenshots__/visual/custom-pages.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';

test.beforeEach(({house}) => fontsLoaded(house));

// the `tab` setting names the page, so it shows whichever of the dock's buttons or More's tiles holds it
const showPage = async (house: House, key: string) => {
  await house.page.evaluate(key => localStorage.setItem('home-panel-tab', key), key);
  await house.page.reload();
  await expect(house.root().locator('#pane-page')).toBeVisible();
  await fontsLoaded(house);
};

const KITCHEN = {id: 'ab12cd34', name: 'Kitchen wall', icon: 'desk'};

for (const viewport of ['tablet', 'phone'] as const) {
  const items = [
    {key: 'card:weather', size: 's'},
    {key: 'scene:scene.dinner', size: 's'},
  ];
  test.describe(viewport, () => {
    // a page is a tab of the dock on a tablet; a phone's bar holds four rows, so the page it is shown from is chosen by the `tab` setting
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        frozen: true,
        sysdata: {
          home_panel: {
            pages: [KITCHEN, {id: 'ef56ab78', name: 'Hall', icon: 'door'}],
            dock: {order: ['page:ab12cd34', 'page:ef56ab78'], hidden: []},
            layouts: {'page:ef56ab78': {[viewport]: {items, hidden: []}}},
          },
        },
      },
    });

    test('the editor of a new page, with the name field and the grid of icons', async ({house}) => {
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await house.root().locator('#addtab').click();
      await expect(house.root().locator('hp-page-editor').getByRole('dialog')).toBeVisible();
      await expect(house.page).toHaveScreenshot(`custom-pages-editor-${viewport}-apple-light-en.png`);
    });

    test('an empty page', async ({house}) => {
      await showPage(house, 'page:ab12cd34');
      await expect(house.root().locator('#pane-page hp-custom-page h2')).toHaveText('Kitchen wall');
      await expect(house.page).toHaveScreenshot(`custom-pages-empty-${viewport}-apple-light-en.png`);
    });

    test('a page with two items', async ({house}) => {
      await showPage(house, 'page:ef56ab78');
      await expect(house.root().locator('#pane-page hp-custom-page h2')).toHaveText('Hall');
      await expect(house.page).toHaveScreenshot(`custom-pages-filled-${viewport}-apple-light-en.png`);
    });
  });
}
