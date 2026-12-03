// The library over Home in edit mode (spec 40, ticket C9): the sheet of Cards, Rooms and Scenes with one item already on the page (its check mark) and the rest to add, on a tablet and a phone, light and dark, both
// designs; and once with the search narrowing it to nothing, where the sheet says so.
// Baselines live in test/e2e/__screenshots__/visual/home-library.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

/** edit mode by the Settings popup's "Edit this page", then the edit bar's Add */
async function library(house: House) {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
  await house.root().locator('.editadd').click();
  await expect(house.root().locator('hp-library-sheet').getByRole('dialog')).toBeVisible();
  // visible is not at rest: the sheet still fading in let the edit page show through it on a loaded run
  await settled(house);
}

for (const viewport of ['tablet', 'phone'] as const) {
  for (const design of ['apple', 'material'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test.describe(`${viewport}, ${design}, ${theme}`, () => {
        test.use({
          viewport: VIEWPORTS[viewport],
          houseOpts: {cfg: FULL_CFG, design, theme, time: AFTERNOON, frozen: true},
        });
        test('the library', async ({house}) => {
          await library(house);
          await expect(house.page).toHaveScreenshot(`home-library-${viewport}-${design}-${theme}-en.png`);
        });
      });
    }
  }
}

test.describe('a search with no match', () => {
  test.use({viewport: VIEWPORTS.tablet, houseOpts: {cfg: FULL_CFG, theme: 'light', time: AFTERNOON, frozen: true}});
  test('says so', async ({house}) => {
    await library(house);
    await house.root().locator('hp-library-sheet').getByRole('searchbox').fill('zzzz');
    await expect(house.root().locator('hp-library-sheet .none')).toBeVisible();
    await settled(house);
    await expect(house.page).toHaveScreenshot('home-library-none-tablet-apple-light-en.png');
  });
});
