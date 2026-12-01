// The page grid's kit page (spec 40 ticket C4): the same twelve boxes at 2, 4 and 6 columns, light only, one baseline each. The page is
// test/e2e/kit.mjs (`harness.html?kit=grid`); the rules it shows are page-grid.spec.ts's. Baselines live in
// test/e2e/__screenshots__/visual/page-grid.spec.ts/ and are recorded only inside the Playwright image (npm run test:visual:update); the owner's rule keeps
// the agent from recording them, so the first run in the image does.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';
import {openGridKit, grid} from '../page-grid';

test.describe('apple, light', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {house: 'bare', theme: 'light', design: 'apple', time: AFTERNOON, frozen: true},
  });

  for (const columns of [2, 4, 6] as const)
    test(`the page grid at ${columns} columns`, async ({house}) => {
      const kit = await openGridKit(house);
      await fontsLoaded(house);
      await house.page.mouse.move(0, 0);
      await expect(grid(kit, columns)).toHaveScreenshot(`page-grid-${columns}-apple-light.png`);
    });
});
