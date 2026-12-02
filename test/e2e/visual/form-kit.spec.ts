// The settings form's kit page (spec 42, Install 8): the form with every field kind empty, filled, with a problem and read-only, the entity picker closed and open, and the reorderable list, in light and
// dark, under both designs, one baseline per section. The page is test/e2e/kit.mjs over the made-up house (`harness.html?kit=form`); the rules it shows are form-kit.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/form-kit.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded at the 3.0.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';

const SECTIONS = ['forms', 'pickers', 'list'] as const;

async function openFormKit(house: House) {
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', 'form');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit).toBeVisible();
  await expect(kit.locator('#picker-open').getByRole('option').first()).toBeVisible();
  return kit;
}

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${design}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS.tablet,
        houseOpts: {house: 'bare', theme, design, time: AFTERNOON, frozen: true},
      });

      for (const section of SECTIONS)
        test(`the form kit's ${section}`, async ({house}) => {
          const kit = await openFormKit(house);
          await fontsLoaded(house);
          // the pointer leaves for the corner, so no hover layer is in the shot
          await house.page.mouse.move(0, 0);
          await expect(kit.locator(`.row[data-kit="${section}"]`)).toHaveScreenshot(
            `form-kit-${section}-${design}-${theme}.png`,
          );
        });
    });
